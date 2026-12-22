import {accountsOf,portfolio} from './accounts.js';
import {cents,compact,integer,validAmount,sumAmounts} from './amounts.js';
import {validDate} from './core.js';

export const issuerGroup=(issuer,shared,id)=>shared?'bank:'+issuer:'solo:'+id;
export const groupOf=(data,account)=>data.cardGroups?.find(g=>g.id===account?.creditGroupId);
export const billOf=(data,id,month)=>data.cardBills?.find(b=>b.accountId===id&&b.month===month);
export const remaining=(amount,paid)=>compact(integer(amount)>integer(paid)?integer(amount)-integer(paid):0n);
export function optionalAmount(value){
 const raw=String(value??'').trim();
 return !raw?null:/^0+(?:\.0{0,2})?$/.test(raw)?0:cents(raw);
}

// A manually verified available amount is a snapshot, not another transaction.
// Subsequent purchases, refunds and transfers move it by the net change.
export function groupBalance(accounts,id){
 return accounts.reduce((n,a)=>a.creditGroupId===id?n+integer(a.balance):n,0n);
}
export function creditStatus(group,balance){
 const {limit,available,anchor}=group;
 if(available==null&&limit==null)return {available:null,used:null,over:0};
 const raw=available==null?integer(limit)+balance:integer(available)+balance-integer(anchor);
 const max=limit==null?null:integer(limit);
 const free=raw<0n?0n:max!==null&&raw>max?max:raw;
 return {available:compact(free),used:max===null?null:compact(max-free),over:compact(raw<0n?-raw:0n)};
}
export function readTerms(fields){
 const limit=optionalAmount(fields.get('creditLimit'));
 const available=optionalAmount(fields.get('available'));
 const day=fields.get('closingDay')?Number(fields.get('closingDay')):null;
 if(limit===0)throw Error('信用額度須大於 0，沒有固定額度可留白。');
 if(limit!==null&&available!==null&&integer(available)>integer(limit))throw Error('剩餘可用額度不可超過信用額度。');
 if(day!==null&&(!Number.isInteger(day)||day<1||day>31))throw Error('結帳日請填 1 至 31 的整數。');
 return {limit,available,day};
}
export function saveTerms(data,group,terms,reset=false){
 const balance=groupBalance(portfolio(data).accounts,group.id);
 const current=creditStatus(group,balance);
 const {available,limit,day}=terms;
 // Preserve the underlying reference if an unrelated field was edited at a capped balance.
 if(reset||available===null||group.available===null||limit!==group.limit||current.available!==available){
  group.available=available;
  group.anchor=available===null?0:compact(balance);
 }
 Object.assign(group,{limit,day});
}
export function assignCredit(data,account,issuer,shared,terms,priorOpening=account.opening){
 issuer=issuer.trim();
 if(!issuer||issuer.length>40)throw Error('請選擇發卡機構或輸入名稱。');
 if(account.type!=='credit')throw Error('僅信用卡可設定發卡機構。');
 const oldId=account.creditGroupId;
 const id=issuerGroup(issuer,shared,account.id);
 data.cardGroups??=[];data.cardBills??=[];data.version=6;
 const existing=data.cardGroups.find(g=>g.id===id);
 const joining=existing&&oldId!==id;
 const oldGroup=groupOf(data,account);
 if(oldGroup&&oldId!==id){
  const other=data.accounts.some(a=>a.id!==account.id&&a.creditGroupId===oldId);
  if(!other)data.cardGroups.splice(data.cardGroups.indexOf(oldGroup),1);
  else if(oldGroup.available!==null){
   const previous=portfolio(data).accounts.find(a=>a.id===account.id);
   const previousBalance=integer(previous.balance)-integer(account.opening)+integer(priorOpening);
   oldGroup.anchor=compact(integer(oldGroup.anchor)-previousBalance);
  }
 }
 const group=existing||{id,issuer,shared,day:null,limit:null,available:null,anchor:0};
 if(!existing)data.cardGroups.push(group);
 account.creditGroupId=id;
 // Joining an existing bank must not overwrite its terms or deduct opening debts twice.
 if(joining){
  if(group.available!==null){
   const added=portfolio(data).accounts.find(a=>a.id===account.id);
   group.anchor=compact(integer(group.anchor)+integer(added.balance));
  }
 }else{
  group.issuer=issuer;
  saveTerms(data,group,terms,!existing);
 }
 return group;
}
export function saveBill(data,accountId,month,amount){
 if(!accountsOf(data).some(a=>a.id===accountId&&a.type==='credit'&&a.creditGroupId))throw Error('請先設定發卡機構。');
 if(!validDate(month+'-01'))throw Error('請確認帳單月份。');
 const bill=billOf(data,accountId,month);
 if(amount===null){
  if(!bill)return;
  if(data.transfers.some(t=>t.to===accountId&&t.billMonth===month))throw Error('這期已有還款，請先修改或移除對應的還款紀錄。');
  data.cardBills.splice(data.cardBills.indexOf(bill),1);
  return;
 }
 if(amount!==0&&!validAmount(amount))throw Error('請輸入正確的帳單金額。');
 if(bill)bill.amount=amount;
 else data.cardBills.push({id:accountId+'@'+month,accountId,month,amount});
}
export function paymentChoices(data,accountId,exceptId){
 const totals=new Map();
 for(const t of data.transfers||[])if(t.billMonth&&t.to===accountId&&t.id!==exceptId)
  totals.set(t.billMonth,(totals.get(t.billMonth)||0n)+integer(t.amount));
 return (data.cardBills||[]).filter(b=>b.accountId===accountId).map(b=>({
  ...b,due:remaining(b.amount,totals.get(b.month)||0n)
 })).sort((a,b)=>b.month.localeCompare(a.month));
}
function summary(cards){
 const filled=cards.filter(c=>c.amount!=null);
 const amount=sumAmounts(filled);
 const due=compact(filled.reduce((s,c)=>s+integer(c.due),0n));
 return {amount,due,paid:compact(integer(amount)-integer(due)),count:filled.length};
}
export function statementView(data,month,accounts=portfolio(data).accounts){
 const groups=new Map((data.cardGroups||[]).map(g=>[g.id,{...g,cards:[],balance:0n}]));
 const bills=new Map((data.cardBills||[]).filter(b=>b.month===month).map(b=>[b.accountId,b]));
 const payments=new Map();
 for(const t of data.transfers||[])if(t.billMonth===month)payments.set(t.to,(payments.get(t.to)||0n)+integer(t.amount));
 const banks=new Map(),cards=[];
 for(const a of accounts){
  if(a.type!=='credit')continue;
  const group=groups.get(a.creditGroupId);
  if(group)group.balance+=integer(a.balance);
  const bill=bills.get(a.id);
  // An archived card may still have a historical statement.
  if(a.archived&&!bill)continue;
  const paid=compact(payments.get(a.id)||0n);
  const card={...a,amount:bill?.amount,paid,due:bill?remaining(bill.amount,paid):null};
  const issuer=group?.issuer||'';
  if(!banks.has(issuer))banks.set(issuer,{issuer,groups:new Set(),cards:[]});
  const bank=banks.get(issuer);
  if(group){bank.groups.add(group);group.cards.push(card);}
  bank.cards.push(card);cards.push(card);
 }
 for(const g of groups.values())Object.assign(g,creditStatus(g,g.balance));
 return {banks:[...banks.values()].map(bank=>({...bank,groups:[...bank.groups],...summary(bank.cards)})),cards,...summary(cards)};
}
