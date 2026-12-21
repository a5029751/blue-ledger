import CategoryIcon from './CategoryIcon.jsx';
import {RATE_CREDIT,rateTime} from './fx-api.js';
import {useApp} from './context.jsx';
import {today} from './core.js';
export function ForeignAmount({row}){const {money}=useApp();return row.fx?<small className="foreign-amount" title={`1 ${row.fx.currency} = ${row.fx.rate} TWD`}>{row.fx.currency} {money(row.fx.amount).replace('$','')} · 匯率 {row.fx.rate}{row.fx.source==='exchangerate.dev'&&<><br/>{rateTime(row.fx.quotedAt)} · 延遲約 15 分鐘<br/><a href={RATE_CREDIT} target="_blank" rel="noreferrer">exchangerate.dev ↗</a></>}</small>:null;}
export const typeName=t=>t==='income'?'收入':'支出';
export function Heading({title,control}){return <div className="page-heading"><h1>{title}</h1>{control}</div>;}
export function ReportHeading(){
 const {page,setPage}=useApp();
 return <Heading title="總覽" control={<div className="segmented" role="group" aria-label="統計期間">
  <button aria-pressed={page==='overview'} onClick={()=>setPage('overview')}>月</button>
  <button aria-pressed={page==='annual'} onClick={()=>setPage('annual')}>年</button>
 </div>}/>;
}
export function Empty({title,description,children}){return <div className="empty"><div className="empty-icon" aria-hidden="true">≋</div><strong>{title}</strong><p>{description}</p>{children}</div>;}
export function MonthPicker(){
 const {month,openModal}=useApp();
 return <button className="month-select" onClick={()=>openModal({kind:'month'})} aria-haspopup="dialog"
  aria-label={'選擇月份，目前 '+month}>{month.slice(0,4)} 年 {Number(month.slice(5))} 月 <span aria-hidden="true">⌄</span></button>;
}
export function RecordList({rows,showYear=false,grouped=false}){
 const {data,categoryName,accountName,openEntry,money}=useApp();
 return <div className="row-list">{rows.map(r=>{
  const category=categoryName(r.category),account=accountName(r.accountId);
  const info=[!grouped&&(showYear?r.date:r.date.slice(5).replace('-',' / ')),r.name&&r.name!==category&&category,account,
   r.method&&r.method!==account&&r.method].filter(Boolean);
  return <div className="record" key={r.id}>
   <span className={'symbol '+r.type} aria-hidden="true"><CategoryIcon category={data.categories.find(c=>c.id===r.category)} size={20}/></span>
   <div className="record-info">
    <strong><button className="record-open" onClick={()=>openEntry(r.type,false,r.id)} aria-label={'編輯 '+(r.name||category)}>{r.name||category}</button>
     {(r.ruleId||r.recurring)&&<span className="pill">固定</span>}</strong>
    <small>{info.join(' · ')}{r.note&&<><br/>{r.note}</>}</small>
   </div>
   <div className={'record-amount '+r.type}>{r.type==='income'?'+':'−'} {money(r.amount)}<ForeignAmount row={r}/></div>
  </div>;
 })}</div>;
}
export function DailyRecords({rows}){
 const days=new Map(),now=today();
 for(const r of rows){
  if(!days.has(r.date))days.set(r.date,[]);
  days.get(r.date).push(r);
 }
 return [...days].map(([date,items])=><section className="daily" key={date}>
  <h2>{date===now?'今天 · ':''}{Number(date.slice(5,7))} 月 {Number(date.slice(8))} 日<span>{items.length} 筆</span></h2>
  <div className="card"><RecordList rows={items} grouped/></div>
 </section>);
}
