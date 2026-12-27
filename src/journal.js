import {RELEASE} from './update.js';
import {compareLedgers,kinds,verbs,LIMIT} from './history.js';
import {journalDatabase} from './journal-db.js';

export const pages={overview:'總覽',annual:'年報',ledger:'明細',rules:'固定收支',accounts:'帳戶',settings:'設定',activity:'使用紀錄',startup:'啟動'};
export const groups={actions:'操作',errors:'錯誤',changes:'帳目異動'};
export const actions={
 visit:'開啟頁面',month:'切換月份',filter:'篩選明細',search:'搜尋明細',preference:'修改記帳偏好',
 entry:'開啟記帳表單',rule:'開啟固定收支表單',account:'開啟帳戶表單',transfer:'開啟轉帳或還款表單',
 bill:'開啟卡費表單',terms:'開啟額度與結帳日設定',manage:'開啟分類管理',
 accounts:'變更帳戶資料',categories:'變更分類',cardGroups:'變更卡片設定',scheduled:'自動補記固定收支',
 backup:'下載帳本備份',export:'匯出 CSV',restore:'從檔案還原帳本',cloud:'套用雲端或復原版本',
 drive:'完成雲端同步或備份',connect:'連動 Google Drive',update:'檢查版本更新',exchange:'查詢匯率'
};
for(const [kind,name] of Object.entries(kinds))for(const [verb,label] of Object.entries(verbs))actions[kind+'.'+verb]=label+name;
export const errors={
 startup:'無法讀取帳本',storage:'帳本寫入失敗',conflict:'其他分頁已更新帳本',invalid:'無法套用帳本變更',
 restore:'無法還原備份',preference:'無法儲存偏好',drive:'雲端操作未完成',connect:'Google 連線失敗',
 exchange:'匯率查詢失敗',update:'版本檢查或更新失敗',worker:'離線服務啟動失敗',
 runtime:'程式執行錯誤',promise:'背景工作發生錯誤',render:'畫面載入錯誤'
};
const errorTypes=['Error','TypeError','RangeError','ReferenceError','SyntaxError','AbortError','QuotaExceededError','SecurityError','NetworkError'];
const validCoordinate=n=>Number.isSafeInteger(n)&&n>0&&n<=10000000;
function diagnosticRow(key,row){
 const labels=key==='actions'?actions:errors;
 if(!row||typeof row.code!=='string'||!Object.hasOwn(labels,row.code)||
  typeof row.page!=='string'||!Object.hasOwn(pages,row.page)||typeof row.version!=='string'||
  !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(row.version)||!Number.isSafeInteger(row.at)||row.at<0||row.at>8640000000000000)return null;
 const result={at:row.at,version:row.version,page:row.page,code:row.code};
 if(key==='errors'){
  if(errorTypes.includes(row.type))result.type=row.type;
  if(validCoordinate(row.line))result.line=row.line;
  if(validCoordinate(row.column))result.column=row.column;
 }
 return result;
}
// Rebuild every row from an allowlist on export, even for old or modified data.
export function diagnostics(operationRows,errorRows){
 const project=(key,rows)=>rows.map(row=>diagnosticRow(key,row)).filter(Boolean).map(row=>({
  ...row,time:new Date(row.at).toISOString(),screen:pages[row.page],event:(key==='actions'?actions:errors)[row.code]
 }));
 return {app:'Pocketa',version:RELEASE.version,actions:project('actions',operationRows),errors:project('errors',errorRows)};
}
export function createJournal(access=journalDatabase(),reporter){
 let page='startup',demo=false,failed=false;
 const subscribers=new Set();
 function signal(key){for(const fn of subscribers)fn(key);}
 function fail(){if(!failed){failed=true;signal('failure');}}
 function append(key,rows){
  if(demo||!rows.length)return;
  const mayShare=key!=='changes'&&reporter?.enabled();
  const at=Date.now();
  const additions=rows.map(row=>({...row,at,page,version:RELEASE.version}));
  access(key,group=>{
   if(!group.enabled)return false;
   group.rows=additions.concat(group.rows).slice(0,LIMIT);
   return true;
  }).then(group=>{
   if(!group.enabled)return;
   signal(key);
   if(mayShare&&!demo)for(const row of additions){
    const safe=diagnosticRow(key,row);
    if(safe)reporter.send(key,safe);
   }
  }).catch(fail);
 }
 function action(code){
  if(typeof code==='string'&&Object.hasOwn(actions,code))append('actions',[{code}]);
 }
 function error(code,err,line,column){
  if(!Object.hasOwn(errors,code))return;
  let type;
  try{type=err?.name;}catch{}
  const safe=diagnosticRow('errors',{code,type,line,column,page,version:RELEASE.version,at:Date.now()});
  if(safe)append('errors',[safe]);
 }
 return {
  action,error,reporter,read:key=>access(key),hasFailed:()=>failed,
  visit(key){if(Object.hasOwn(pages,key)){page=key;action('visit');}},
  setDemo(value){demo=value;},
  saved(before,after,source='manual'){
   if(demo)return;
   try{
    const result=compareLedgers(before,after,source);
    if(result.actions.length)append('actions',result.actions.map(code=>({code})));
    append('changes',result.changes);
   }catch{fail();}
  },
  subscribe(fn){subscribers.add(fn);return()=>subscribers.delete(fn);},
  async configure(key,enabled){
   if(!Object.hasOwn(groups,key)||demo)throw Error('journal unavailable');
   await access(key,group=>{
    if(enabled!==undefined)group.enabled=enabled;
    if(enabled!==true)group.rows=[];
    return true;
   });
   signal(key);
  },
  async report(){
   const [a,e]=await Promise.all([access('actions'),access('errors')]);
   return diagnostics(a.rows,e.rows);
  }
 };
}
export function captureErrors(target,journal){
 const runtime=e=>journal.error('runtime',e.error,e.lineno,e.colno);
 const rejection=e=>journal.error('promise',e.reason);
 target.addEventListener('error',runtime);
 target.addEventListener('unhandledrejection',rejection);
 return ()=>{
  target.removeEventListener('error',runtime);
  target.removeEventListener('unhandledrejection',rejection);
 };
}
