import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,today,validate} from '../src/core.js';
import {decodeBackup,mergeLedgers} from '../src/drive-ledger.js';
import {MAX_AMOUNT_DIGITS} from '../src/amounts.js';

const issuer = '玉山銀行';
const groupId = 'bank:'+issuer;
const card = id => ({id,type:'credit',name:id,opening:0,archived:false,creditGroupId:groupId});
const bill = (accountId,month,amount=0) => ({id:accountId+'@'+month,accountId,month,amount});
const pay = (to,billMonth) => ({id:'payment',from:'cash',to,billMonth,amount:900,date:today(),note:''});
function fixture(){
  return {
    ...initial(),version:6,
    accounts:[
      {id:'cash',type:'cash',name:'現金',opening:10000,archived:false},
      card('A'),{...card('B'),archived:true},{...card('C'),creditGroupId:'solo:C'},
      {id:'old',type:'credit',name:'未分組',opening:0,archived:false}
    ],
    cardGroups:[
      {id:groupId,issuer,shared:true,day:31,limit:100000,available:0,anchor:-40000},
      {id:'solo:C',issuer,shared:false,day:null,limit:null,available:null,anchor:'0'}
    ],
    cardBills:[bill('A','2024-02',500),bill('B','2024-02'),bill('C','2024-01','0')],
    transfers:[pay('A','2024-02')]
  };
}
function invalidChanges(changes) {
  for (const change of changes) {
    const data=fixture();
    change(data);
    assert.throws(()=>validate(data),/備份格式/,String(change));
    assert.throws(()=>decodeBackup(JSON.stringify(data)),/無法驗證/,String(change));
  }
}

test('v6 backup preserves shared, separate, archived and older cards plus an overpayment',()=>{
  const data=fixture();
  const digits='9'.repeat(MAX_AMOUNT_DIGITS+2);
  data.cardGroups[0].anchor='-'+digits+'0000000000';
  data.cardGroups[1].limit=digits;
  data.cardGroups[1].available=digits;
  data.cardBills.push(bill('A','1900-01',digits),bill('C','2200-12'));
  const raw=JSON.stringify(data);
  assert.deepEqual(decodeBackup(raw),data);
  assert.equal(JSON.stringify(validate(data)),raw);
  for(const version of [1,2,3,4,5]){
    const old={...initial(),version};
    if(version>=4)Object.assign(old,{accounts:[data.accounts[0],data.accounts[4]],transfers:[]});
    assert.equal(validate(old),old);
    assert.throws(()=>validate({...old,cardGroups:[]}));
    assert.throws(()=>validate({...old,cardBills:[]}));
    if(version>=4){
      assert.throws(()=>validate({...old,accounts:[...old.accounts,card('A')]}));
      assert.throws(()=>validate({...old,transfers:[pay('old','2024-03')]}));
    }
  }
});
test('backup rejects invalid membership, group identifiers and inconsistent balances',()=>{
  invalidChanges([
    d=>delete d.cardGroups, d=>delete d.cardBills,
    d=>d.cardGroups.push(d.cardGroups[0]), d=>d.cardGroups.splice(0,1),
    d=>d.accounts[0].creditGroupId=groupId, d=>d.accounts[3].creditGroupId='solo:A',
    d=>d.accounts[1].creditGroupId='solo:C', d=>d.accounts[2].creditGroupId=null,
    d=>d.cardGroups[0].issuer='台新銀行', d=>d.cardGroups[0].shared=false,
    d=>d.cardGroups[1].issuer=' ', d=>d.cardGroups[1].issuer='銀行 ',
    d=>d.cardGroups[1].issuer='字'.repeat(41), d=>d.cardGroups[1].shared='false',
    d=>d.cardGroups[0].day=0, d=>d.cardGroups[0].day=32, d=>d.cardGroups[0].day=1.5,
    d=>d.cardGroups[0].limit=0, d=>d.cardGroups[0].available=-1,
    d=>d.cardGroups[0].available='100001', d=>d.cardGroups[1].anchor=1,
    d=>d.cardGroups[0].anchor='9'.repeat(MAX_AMOUNT_DIGITS+13),
    d=>d.cardGroups[0].anchor=Number.MAX_SAFE_INTEGER+1,
    d=>d.cardGroups[0].anchor='--1', d=>d.cardGroups[0].anchor='01'
  ]);
});
test('bills require a unique card and month, and repayments require a matching bill',()=>{
  invalidChanges([
    d=>d.cardBills.push(d.cardBills[0]),d=>d.cardBills[0].id='other',
    d=>d.cardBills.push(bill('cash','2024-02')),d=>d.cardBills.push(bill('old','2024-02')),
    d=>d.cardBills.push(bill('D','2024-02')),d=>d.cardBills[0].amount=-200,
    d=>d.cardBills[0].amount=0.1,d=>d.cardBills[0].amount='01',
    d=>d.cardBills[0].amount=Number.MAX_SAFE_INTEGER+1,d=>d.cardBills[0].amount=null,
    ...['1900-00','1900-13','2011-1','2022-02-28','1899-12','2201-01',null].map(m=>d=>d.cardBills.push(bill('B',m))),
    d=>d.transfers[0].billMonth='2024-01',d=>d.transfers[0].billMonth=null,
    d=>d.transfers[0].to='C',d=>d.cardBills.shift()
  ]);
});
test('Drive can upgrade v5 and merge independent edits to different card bills and groups',()=>{
  const v6=fixture(),v5=structuredClone(v6);
  v5.version=5;delete v5.cardGroups;delete v5.cardBills;
  for(const a of v5.accounts)delete a.creditGroupId;
  delete v5.transfers[0].billMonth;
  const older=structuredClone(v5);
  older.categories[0].name='飲食';
  for(const merged of [mergeLedgers(v5,older,v6),mergeLedgers(v5,v6,older)]){
    assert.deepEqual(merged,{...v6,categories:older.categories});
  }
  const left=structuredClone(v6),right=structuredClone(v6);
  left.cardBills[0].amount=25;right.cardBills[1].amount=800;
  left.cardGroups[0].day=19;right.cardGroups[1].day=3;
  const merged=mergeLedgers(v6,left,right);
  assert.deepEqual(merged.cardBills.map(b=>b.amount),[25,800,'0']);
  assert.deepEqual(merged.cardGroups.map(g=>g.day),[19,3]);
});
test('Drive stops when the same bill or limit changed, or merging would orphan a repayment',()=>{
  const base=fixture(),left=structuredClone(base),right=structuredClone(base);
  left.cardBills[0].amount=300;right.cardBills[0].amount=400;
  assert.equal(mergeLedgers(base,left,right),null);
  left.cardBills[0].amount=right.cardBills[0].amount=500;
  left.cardGroups[0].limit=30000;right.cardGroups[0].limit=50000;
  assert.equal(mergeLedgers(base,left,right),null);
  const a=structuredClone(base),b=structuredClone(base);
  a.cardBills.pop();b.transfers[0]=pay('C','2024-01');
  assert.equal(mergeLedgers(base,validate(a),validate(b)),null);
  const corrupt=structuredClone(base);corrupt.cardGroups=[];
  assert.equal(mergeLedgers(base,base,corrupt),null);
});
