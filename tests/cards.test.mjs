import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,today,dueDate,validate,total} from '../src/core.js';
import {upsertAccount,portfolio,upsertTransfer,removeTransfer,setArchived,transferCsv} from '../src/accounts.js';
import {assignCredit,groupOf,readTerms,saveTerms,saveBill,billOf,paymentChoices,statementView} from '../src/cards.js';
import {mergeLedgers} from '../src/drive-ledger.js';

const bank='玉山銀行', month='2024-02';
const terms={day:31,limit:100000,available:76000};
const automatic={...terms,available:null};
function card(d,id,opening=0,settings=terms,shared=true,issuer=bank){
  const row=upsertAccount(d,{id,name:id,type:'credit',opening});
  assignCredit(d,row,issuer,shared,settings);
  return row;
}
function record(d,accountId,amount,type='expense'){
  const row={id:'r'+d.records.length,type,accountId,amount,date:today(),method:'信用卡',category:type+'-0',name:'',note:''};
  d.records.push(row);
  return row;
}
function pay(d,id,to,amount,billMonth){
  return upsertTransfer(d,{id,from:'cash',to,amount,billMonth,date:today()});
}
const status=(d,id='A')=>statementView(validate(d),month).banks.flatMap(b=>b.groups)
  .find(g=>g.cards.some(c=>c.id===id));
const bankTotals=(d,m=month)=>statementView(validate(d),m).banks.find(b=>b.issuer===bank);

test('concurrent edits to shared credit membership cannot silently distort a manual balance',()=>{
  const base=initial();card(base,'A');
  const left=structuredClone(base),right=structuredClone(base);
  card(left,'B',-1000);card(right,'C',-1000);
  assert.equal(mergeLedgers(base,left,right),null);
  const other=structuredClone(base);saveBill(other,'A',month,500);
  const merged=mergeLedgers(base,left,other);
  assert.equal(status(merged).available,terms.available);
  assert.equal(billOf(merged,'A',month).amount,500);
});

test('same bank shares one limit and closing day without subtracting opening debt twice',()=>{
  const d=initial(),a=card(d,'A',-12000);
  record(d,'A',1000);
  const b=card(d,'B',-34000,{day:3,limit:1,available:null});
  assert.equal(d.version,6);
  assert.equal(d.cardGroups.length,1);
  assert.equal(groupOf(d,a),groupOf(d,b));
  const view=status(d);
  assert.deepEqual([view.cards.length,view.limit,view.used,view.available,view.day],[2,100000,25000,75000,31]);
  assert.equal(dueDate(month,view.day),'2024-02-29');
  assert.equal(dueDate('2025-02',view.day),'2025-02-28');
  saveTerms(d,groupOf(d,b),{day:20,limit:120000,available:80000});
  assert.equal(status(d,'A').available,80000);
  assert.equal(status(d,'B').day,20);
  assert.equal(portfolio(d).liabilities,47000);
});

test('automatic credit tracks the combined net balance, including edits, refunds and repayment reversals',()=>{
  const d=initial();
  card(d,'A',-12000,automatic);card(d,'B',-8000);
  assert.equal(status(d).available,80000);
  const purchase=record(d,'B',85000);
  assert.equal(status(d).available,0);
  assert.equal(status(d).over,5000);
  record(d,'A',2000,'income');
  assert.equal(status(d).over,3000);
  purchase.amount=65000;
  assert.equal(status(d).available,17000);
  pay(d,'t','B',6000);
  assert.equal(status(d).available,23000);
  pay(d,'t','B',90000);
  assert.equal(status(d).available,100000);
  removeTransfer(d,'t');
  assert.equal(status(d).available,17000);
  d.records.splice(0,1);
  assert.equal(status(d).available,82000);
});

test('manual availability changes from its last adjustment and retains hidden debt at the lower bound',()=>{
  const d=initial(),a=card(d,'A',-3000);card(d,'B');
  const spend=record(d,'A',1000);
  record(d,'B',200,'income');
  assert.equal(status(d).available,75200);
  saveTerms(d,groupOf(d,a),{...terms,available:2000});
  spend.amount=4000;
  assert.equal(status(d).over,1000);
  saveTerms(d,groupOf(d,a),{...terms,day:5,available:0});
  assert.equal(status(d).over,1000);
  pay(d,'t','B',1500);
  assert.equal(status(d).available,500);
  saveTerms(d,groupOf(d,a),automatic);
  assert.equal(status(d).available,94700);
});

test('a monthly statement is informational, never duplicates expenses or offsets another card with an overpayment',()=>{
  const d=initial();
  card(d,'A');card(d,'B');card(d,'C');card(d,'other',0,automatic,true,'美國運通');
  record(d,'A',10000);record(d,'B',7000);
  const before=portfolio(d);
  saveBill(d,'A',month,9500);saveBill(d,'A',month,10000);
  saveBill(d,'B',month,7000);saveBill(d,'other',month,100);
  saveBill(d,'A','2024-03',3000);
  assert.deepEqual(portfolio(d),before);
  pay(d,'t1','A',12500,month);pay(d,'t2','B',900,month);pay(d,'t3','B',1000);
  pay(d,'t4','A',700,'2024-03');
  const v=statementView(validate(d),month),bankView=bankTotals(d);
  assert.deepEqual([v.count,v.amount,v.paid,v.due],[3,17100,10900,6200]);
  assert.deepEqual([bankView.count,bankView.amount,bankView.paid,bankView.due],[2,17000,10900,6100]);
  assert.equal(bankView.cards.find(c=>c.id==='A').paid,12500);
  assert.equal(bankView.cards.find(c=>c.id==='C').due,null);
  assert.equal(bankTotals(d,'2024-03').due,2300);
  assert.equal(total(d.records).expense,17000);
  assert.equal(portfolio(d).net,before.net);
  assert.equal(d.cardBills.length,4);
  assert.match(transferCsv(d),/"帳單月份"/);
  assert.match(transferCsv(d),/"2024-03"/);
});

test('payments track the assigned billing month through edits, reassignment and deletion',()=>{
  const d=initial();card(d,'A');card(d,'B');
  saveBill(d,'A',month,9500);saveBill(d,'A','2024-03',12000);
  pay(d,'one','A',800,month);pay(d,'two','A',700,month);
  assert.deepEqual(paymentChoices(d,'A').map(b=>[b.month,b.due]),[['2024-03',12000],[month,8000]]);
  assert.equal(paymentChoices(d,'A','one')[1].due,8800);
  assert.throws(()=>pay(d,'one','B',1000,month),/指定帳單/);
  assert.throws(()=>saveBill(d,'A',month,null),/已有還款/);
  assert.equal(billOf(d,'A',month).amount,9500);
  pay(d,'one','A',1500,'2024-03');
  assert.equal(bankTotals(d,month).due,8800);
  assert.equal(bankTotals(d,'2024-03').due,10500);
  removeTransfer(d,'two');saveBill(d,'A',month,null);
  assert.equal(billOf(d,'A',month),undefined);
  pay(d,'one','A',1500);
  assert.equal(bankTotals(d,'2024-03').due,12000);
  saveBill(d,'A','2024-03',null);
  assert.equal(validate(d).cardBills.length,0);
});

test('switching to separate terms and rejoining a bank preserves the shared reference and bill history',()=>{
  const d=initial();
  card(d,'A',-1000);card(d,'B',-2000);
  saveBill(d,'B',month,8700);
  record(d,'B',500);record(d,'A',200);
  const original=status(d).available;
  card(d,'B',-2000,{limit:8000,available:4000,day:5},false);
  assert.equal(status(d,'A').available,original);
  assert.equal(bankTotals(d).groups.length,2);
  record(d,'B',1000);
  assert.equal(status(d,'B').available,3000);
  assert.equal(status(d,'A').available,original);
  card(d,'B',-2000,automatic,true);
  assert.equal(d.cardGroups.length,1);
  assert.equal(status(d,'B').available,original);
  assert.equal(status(d,'B').day,31);
  assert.equal(bankTotals(d).amount,8700);
  card(d,'B',-2000,automatic,true,'美國運通');
  assert.equal(status(d,'B').available,96500);
  assert.equal(status(d,'A').available,original);
  assert.equal(billOf(d,'B',month).amount,8700);
  card(d,'A',-1000,automatic,true,'美國運通');
  assert.equal(validate(d).cardGroups.length,1);
  assert.equal(bankTotals(d),undefined);
  assert.equal(status(d,'A').available,95300);
});

test('editing opening debt during a group change does not alter either bank’s manual availability',()=>{
  const d=initial();
  card(d,'A',-1500,{...terms,available:50000});
  const old=card(d,'B',-4000);
  card(d,'C',-2500,{...terms,available:45000},true,'美國運通');
  record(d,'B',100);pay(d,'t','B',50);
  const updated=upsertAccount(d,{...old,opening:-2000});
  assignCredit(d,updated,'美國運通',true,terms,old.opening);
  assert.equal(status(d,'A').available,49950);
  assert.equal(status(d,'B').available,45000);
  assert.equal(status(d,'C').available,45000);
  assert.equal(portfolio(d).accounts.find(a=>a.id==='B').balance,-2050);
  const solo=upsertAccount(d,{...updated,opening:-5000});
  assignCredit(d,solo,'美國運通',false,automatic,updated.opening);
  assert.equal(status(d,'B').available,94950);
  assert.equal(status(d,'C').available,45000);
});

test('unlimited cards, archived history and zero statements remain distinct from unknown amounts',()=>{
  const d=initial();
  card(d,'A',-900,{limit:null,available:null,day:null},true,'美國運通');
  const b=card(d,'B',0,{limit:null,available:0,day:1});
  assert.equal(status(d).available,null);
  assert.equal(status(d,'B').available,0);
  saveBill(d,b.id,month,0);
  setArchived(d,b.id,true);
  assert.equal(bankTotals(d).count,1);
  assert.equal(bankTotals(d).cards[0].due,0);
  assert.equal(bankTotals(d,'2024-03'),undefined);
  assert.throws(()=>pay(d,'t','B',5,month));
  setArchived(d,b.id,false);
  assert.equal(bankTotals(d,'2024-03').count,0);
});

test('form accepts blank values and cents but rejects inconsistent limits, invalid closing days and months',()=>{
  const fields=(creditLimit,available,closingDay)=>new Map(Object.entries({creditLimit,available,closingDay}));
  assert.deepEqual(readTerms(fields('','','')),{day:null,limit:null,available:null});
  assert.deepEqual(readTerms(fields('2.15','0.00','31')),{day:31,limit:215,available:0});
  for(const input of [['0','',''],['50','50.01','1'],['100','-1','5'],['','','0'],['','','1.5'],['','','32']]){
    assert.throws(()=>readTerms(fields(...input)));
  }
  const d=initial();
  card(d,'A');
  assert.throws(()=>saveBill(d,'cash',month,10));
  assert.throws(()=>saveBill(d,'A','2024-00',5));
  assert.throws(()=>saveBill(d,'A',month,-1));
  assert.throws(()=>assignCredit(d,d.accounts[1],' ',true,terms));
  assert.throws(()=>assignCredit(d,d.accounts[0],bank,true,terms));
  assert.equal(d.cardBills.length,0);
});

test('card limits, payments and totals retain exact cents beyond the safe integer range',()=>{
  const d=initial(),large=10n**50n,amount=String(large+1n);
  card(d,'A',0,{limit:String(large*5n),available:null,day:31});
  card(d,'B');
  for(const id of ['A','B']){
    record(d,id,amount);saveBill(d,id,month,amount);pay(d,id,id,1,month);
  }
  const restored=validate(JSON.parse(JSON.stringify(d)));
  assert.equal(status(restored).available,String(3n*large));
  assert.equal(bankTotals(restored).amount,String(large*2n+2n));
  assert.equal(bankTotals(restored).due,String(large*2n));
});
