import {accountLabel} from './core.js';
import {amountToDecimal,fullMoney} from './amounts.js';

export const LIMIT=200;
export const kinds={records:'收支',rules:'固定收支',transfers:'轉帳與還款',cardBills:'信用卡帳單'};
export const verbs={add:'新增',edit:'修改',remove:'刪除'};
export const sources={manual:'手動操作',scheduled:'自動補記',restore:'備份還原',cloud:'雲端套用'};

function labels(data){
 const categories=new Map(data.categories.map(c=>[c.id,c.name]));
 const accounts=new Map((data.accounts||[]).map(a=>[a.id,accountLabel(a)]));
 return {categories,account:id=>accounts.get(id)||'未指定帳戶'};
}

// Project only user-visible fields. No raw backup, account numbers from OAuth, or rule cursors.
function describe(kind,row,{categories,account}){
 if(!row)return null;
 const amount=fullMoney(row.amount);
 if(kind==='cardBills')return {卡片:account(row.accountId),帳單月份:row.month,金額:amount};
 if(kind==='transfers')return {轉出:account(row.from),轉入:account(row.to),日期:row.date,金額:amount,
  ...(row.billMonth?{帳單月份:row.billMonth}:{}),備註:row.note};
 const schedule=kind==='records'?{日期:row.date}:{
  週期:(row.annualMonth?'每年 '+row.annualMonth+' 月 ':'每月 ')+row.day+' 日',
  開始:row.start,結束:row.end||'無期限',狀態:({active:'啟用',paused:'暫停',ended:'結束'})[row.status]
 };
 return {項目:row.name,類型:row.type==='income'?'收入':'支出',金額:amount,...schedule,
  分類:categories.get(row.category)||'未分類',帳戶:account(row.accountId),付款方式:row.method,
  ...(row.fx?{原幣:row.fx.currency+' '+amountToDecimal(row.fx.amount),匯率:row.fx.rate}:{}),備註:row.note};
}
const fields=['amount','type','name','note','date','category','method','accountId','from','to','billMonth',
 'day','start','end','status','annualMonth'];
function same(a,b){
 return fields.every(key=>a[key]===b[key])&&['currency','amount','rate'].every(key=>a.fx?.[key]===b.fx?.[key]);
}

// Called only after a successful ledger write. Bound retained work even on a bulk import.
export function compareLedgers(before,after,source){
 const actions=new Set(),pending=[];
 for(const kind of Object.keys(kinds)){
  const previous=new Map((before[kind]||[]).map(row=>[row.id,row]));
  function add(old,row){
   const verb=!old?'add':!row?'remove':'edit';
   if(source==='manual'||source==='scheduled')actions.add(source==='scheduled'?'scheduled':kind+'.'+verb);
   pending.push({kind,verb,old,row});
   if(pending.length>2*LIMIT)pending.splice(0,LIMIT);
  }
  for(const row of after[kind]||[]){
   const old=previous.get(row.id);
   previous.delete(row.id);
   if(!old||!same(old,row))add(old,row);
  }
  for(const old of previous.values())add(old,null);
 }
 if(source==='restore'||source==='cloud')actions.add(source);
 else for(const key of ['accounts','categories','cardGroups']){
  if(JSON.stringify(before[key]||[])!==JSON.stringify(after[key]||[]))actions.add(key);
 }
 const left=labels(before),right=labels(after);
 const changes=pending.slice(-LIMIT).reverse().map(({kind,verb,old,row})=>({
  kind,verb,source,id:(row||old).id,before:describe(kind,old,left),after:describe(kind,row,right)
 }));
 return {actions:[...actions],changes};
}
