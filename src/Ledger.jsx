import {useState} from 'react';
import {accountsOf} from './accounts.js';
import CategoryIcon,{LineIcon} from './CategoryIcon.jsx';
import {useApp} from './context.jsx';
import {today,monthRows,total,synchronize,removeRule} from './core.js';
import {Heading,Empty,MonthPicker,DailyRecords,typeName,ForeignAmount} from './components.jsx';

function Rules(){
 const {data,categoryName,accountName,openEntry,mutate,notify,setPage,money}=useApp();
 const now=today();
 function toggle(r){
  const saved=mutate(d=>{
   synchronize(d,now);
   const rule=d.rules.find(x=>x.id===r.id);
   rule.status=rule.status==='active'?'paused':'active';
   rule.processedThrough=now;
  });
  if(saved)notify('已更新規則，暫停期間不會補建。');
 }
 function end(r){
  if(confirm('結束此規則？既有記帳紀錄會保留。'))mutate(d=>{
   synchronize(d,now);d.rules.find(x=>x.id===r.id).status='ended';
  });
 }
 function remove(r){
  if(confirm('刪除「'+r.name+'」的固定規則？歷史帳目會保留，未來不再自動記帳。此操作無法復原。')){
   if(mutate(d=>removeRule(d,r.id)))notify('已刪除固定規則，歷史帳目已保留。');
  }
 }
 return <>
  <Heading title={<button className="back-title" onClick={()=>setPage('ledger')} aria-label="返回明細">‹ 固定收支</button>}
   control={<button className="primary" onClick={()=>openEntry('expense',true)}>＋ 新增規則</button>}/>
  {data.rules.length?<div className="card rule-list">{data.rules.map(r=>{
   const ended=r.status==='ended'||(r.end&&r.end<now);
   const status=ended?'已結束':r.status==='paused'?'已暫停':'啟用中';
   return <details key={r.id}>
    <summary>
     <span className={'symbol '+r.type}><CategoryIcon category={data.categories.find(c=>c.id===r.category)} size={20}/></span>
     <span className="record-info"><strong>{r.name}</strong><small>{r.annualMonth?'每年 '+r.annualMonth+' 月':'每月'} {r.day} 日 · {status}</small></span>
     <span className={'record-amount '+r.type}>{r.type==='income'?'+':'−'}{money(r.amount)}</span>
    </summary>
    <div className="rule-body">{categoryName(r.category)} · {accountName(r.accountId)} · {r.start} 起{r.end?' 至 '+r.end:''}
     <ForeignAmount row={r}/>
     <div className="rule-actions">
      <button onClick={()=>openEntry(r.type,true,r.id)}>編輯</button>
      {!ended&&<><button onClick={()=>toggle(r)}>{r.status==='active'?'暫停':'恢復'}</button><button onClick={()=>end(r)}>結束規則</button></>}
      <button className="danger" onClick={()=>remove(r)}>刪除</button>
     </div>
    </div>
   </details>;
  })}</div>:<div className="card"><Empty title="還沒有固定收支" description="按「新增規則」，設定薪資、房租或年繳保費。"/></div>}
  <p className="overview-note">到期時自動建立紀錄，不會操作銀行。關閉期間的到期項目會在下次開啟時補記。</p>
 </>;
}
function Records(){
 const {data,month,journal,filters,setFilters,limit,setLimit,categoryName,accountName,showRules,showRecords,money}=useApp();
 const [expanded,setExpanded]=useState(false);
 const {type,category,account,query}=filters;
 const search=query.trim().toLowerCase();
 const rows=monthRows(data,month).filter(r=>
  (!account||(account==='unassigned'?!r.accountId:r.accountId===account))&&
  (!type||r.type===type)&&(!category||r.category===category)&&
  (!search||[r.name,r.note,categoryName(r.category),accountName(r.accountId)].some(x=>x.toLowerCase().includes(search)))
 ).sort((a,b)=>b.date.localeCompare(a.date));
 const applied=[type&&typeName(type),category&&categoryName(category),account&&accountName(account)].filter(Boolean);
 const filtered=applied.length>0||search,s=total(rows);
 function filter(patch){
  if(!('query' in patch))journal.action('filter');
  else if(!query&&patch.query)journal.action('search');
  setLimit(50);setFilters(v=>({...v,...patch}));}
 return <>
  <Heading title={<><MonthPicker/>明細</>} control={<button className="rules-link" onClick={showRules}><CategoryIcon icon="subscription" size={18}/>固定收支</button>}/>
  <div className="search-row">
   <label className="query"><LineIcon path="M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6" size={18}/>
    <input id="search" type="search" aria-label="搜尋明細" placeholder="搜尋項目、備註或帳戶" value={query} onChange={e=>filter({query:e.target.value})}/>
   </label>
   <button aria-expanded={expanded} aria-controls="filters" onClick={()=>setExpanded(!expanded)}>
    <LineIcon path="M3 5h18l-7 8v5l-4 2v-7Z" size={17}/>{expanded?'收合':'篩選'}
   </button>
  </div>
  <div className="record-filters" id="filters" hidden={!expanded}>
   <select aria-label="收入支出篩選" value={type} onChange={e=>filter({type:e.target.value,category:''})}>
    <option value="">全部類型</option><option value="expense">支出</option><option value="income">收入</option>
   </select>
   <select aria-label="分類篩選" value={category} onChange={e=>{
    const id=e.target.value;filter({category:id,type:id?data.categories.find(c=>c.id===id).type:type});
   }}>
    <option value="">全部分類</option>
    {data.categories.filter(c=>!type||c.type===type).map(c=><option key={c.id} value={c.id}>{c.name}{c.archived?'（封存）':''}</option>)}
   </select>
   <select aria-label="帳戶篩選" value={account} onChange={e=>filter({account:e.target.value})}>
    <option value="">全部帳戶</option>
    {accountsOf(data).map(a=><option key={a.id} value={a.id}>{accountName(a.id)}{a.archived?'（封存）':''}</option>)}
    <option value="unassigned">未指定帳戶</option>
   </select>
  </div>
  {filtered&&<div className="filtered">
   <span aria-live="polite">{[...applied,rows.length+' 筆'].join(' · ')}　{type?money(s[type]):'收入 '+money(s.income)+' · 支出 '+money(s.expense)+' · 結餘 '+money(s.balance)}</span>
   <button className="text-button" onClick={()=>{setExpanded(false);showRecords();}}>清除篩選 ×</button>
  </div>}
  {rows.length?<><DailyRecords rows={rows.slice(0,limit)}/>
   {rows.length>limit&&<button className="load-more" onClick={()=>setLimit(v=>v+50)}>載入更多（還有 {rows.length-limit} 筆）</button>}</>:
   <Empty title={filtered?'查無符合的紀錄':'這個月還沒有紀錄'} description={filtered?'換個關鍵字或清除篩選再試一次。':'按下方「記一筆」新增收支。'}/>}
 </>;
}
export default function Ledger(){
 const {page}=useApp();
 return page==='rules'?<Rules/>:<Records/>;
}
