import Accounts from './Accounts.jsx';
import {accountsOf} from './accounts.js';
import {useRef,useState} from 'react';
import CategoryIcon,{LineIcon,flowArrow} from './CategoryIcon.jsx';
import {sumAmounts} from './amounts.js';
import {useApp} from './context.jsx';
import {today,money,monthRows,total,synchronize,removeRule} from './core.js';
import {Heading,Empty,MonthPicker,RecordList,typeName,ForeignAmount} from './components.jsx';
const entryGroups=[
 {id:'single',label:'新增收支',prefix:'新增',icon:'otherIncome',rule:false},
 {id:'recurring',label:'固定收支',prefix:'固定',icon:'subscription',rule:true}
];
function EntryActions(){
 const {openEntry}=useApp();
 const [expanded,setExpanded]=useState(null);
 const trigger=useRef(null);
 function collapse(){
  trigger.current?.focus({preventScroll:true});
  setExpanded(null);
 }
 return <table className="entry-actions" aria-label="選擇記帳方式"
  onKeyDown={e=>{if(e.key==='Escape'&&expanded)collapse();}}>
  <thead><tr>{entryGroups.map(({id,label,icon})=>{
   const open=expanded===id;
   return <th key={id} scope="col" id={'entry-heading-'+id}>
    <button type="button" aria-expanded={open} aria-controls={'entry-options-'+id}
     onClick={e=>{trigger.current=e.currentTarget;setExpanded(open?null:id);}}>
     <CategoryIcon icon={icon} size={20}/>{label}
     <LineIcon path="M5 8.5 12 15.5 19 8.5" size={16} reverse={open}/>
    </button>
   </th>;
  })}</tr></thead>
  <tbody>{entryGroups.map(({id,prefix,rule})=>
   <tr key={id} id={'entry-options-'+id} hidden={expanded!==id}>
    <td colSpan={2} headers={'entry-heading-'+id}>
     <div className="entry-choices">
      {['expense','income'].map(type=>
       <button key={type} type="button" aria-haspopup="dialog" onClick={()=>{collapse();openEntry(type,rule);}}>
        {rule
         ? <LineIcon path={flowArrow} size={19} reverse={type==='income'}/>
         : <span className="entry-sign" aria-hidden="true">{type==='expense'?'−':'+'}</span>}
        {prefix}{typeName(type)}
       </button>
      )}
     </div>
    </td>
   </tr>
  )}</tbody>
 </table>;
}
const byAccount=(row,id)=>!id||(id==='unassigned'?!row.accountId:row.accountId===id);
function CategoryNav(){const {data,month,filters,setFilters,navOpen,setNavOpen,openModal}=useApp();const rows=monthRows(data,month).filter(r=>byAccount(r,filters.account));return <nav className="card category-nav" aria-label="收支分類"><h2>收支分類</h2><button className={`category-link ${!filters.type&&!filters.category?'selected':''}`} onClick={()=>setFilters(v=>({...v,type:'',category:''}))}><span>全部收支</span><small>{rows.length} 筆</small></button>{['expense','income'].map(t=><details key={t} open={navOpen[t]} onToggle={e=>{const open=e.currentTarget.open;setNavOpen(v=>v[t]===open?v:{...v,[t]:open});}}><summary><span>{typeName(t)}</span><small>{money(total(rows)[t])}</small></summary><div><button className={`category-link ${filters.type===t&&!filters.category?'selected':''}`} onClick={()=>setFilters(v=>({...v,type:t,category:''}))}><span>全部{typeName(t)}</span></button>{data.categories.filter(c=>c.type===t&&(!c.archived||rows.some(r=>r.category===c.id))).map(c=><button key={c.id} className={`category-link ${filters.category===c.id?'selected':''}`} onClick={()=>setFilters(v=>({...v,type:t,category:c.id}))}><span className="category-with-icon"><CategoryIcon category={c} size={20}/><span>{c.name}{c.archived?'（封存）':''}</span></span><small>{money(sumAmounts(rows.filter(r=>r.category===c.id)))}</small></button>)}</div></details>)}<button className="text-button" onClick={()=>openModal({kind:'categories'})} style={{margin:'12px 5px 0'}}>＋ 管理分類</button></nav>;}
function Rules(){const {data,categoryName,accountName,openEntry,mutate,notify}=useApp();function toggle(r){const saved=mutate(d=>{synchronize(d,today());const rule=d.rules.find(x=>x.id===r.id);rule.status=rule.status==='active'?'paused':'active';rule.processedThrough=today();});if(saved)notify('已更新規則，暫停期間不會補建。');}return <><p className="notice">固定收支會自動建立記帳紀錄，不會操作銀行。關閉 APP 期間的到期項目，下次開啟時補建；請核對實際入扣款。</p>{data.rules.length?<div className="rule-grid">{data.rules.map(r=><section className="card rule" key={r.id}><div className="rule-top"><h2>{r.name}</h2><span className="pill">{r.status==='paused'?'已暫停':r.status==='ended'||r.end&&r.end<today()?'已結束':'啟用中'}</span></div><div className="amount">{r.type==='income'?'+':'−'}{money(r.amount)}<ForeignAmount row={r}/></div><p><CategoryIcon category={data.categories.find(c=>c.id===r.category)} size={18}/> {categoryName(r.category)} · 固定{typeName(r.type)} · 每月 {r.day} 日<br/>{accountName(r.accountId)} · {r.start} 起{r.end?'，至 '+r.end:'，持續記帳'}</p><div className="rule-actions"><button onClick={()=>openEntry(r.type,true,r.id)}>編輯</button>{r.status!=='ended'&&<><button onClick={()=>toggle(r)}>{r.status==='active'?'暫停':'恢復'}</button><button onClick={()=>{if(confirm('結束此規則？既有記帳紀錄會保留。'))mutate(d=>{synchronize(d,today());d.rules.find(x=>x.id===r.id).status='ended';});}}>結束規則</button></>}<button onClick={()=>{if(confirm(`刪除「${r.name}」固定${typeName(r.type)}規則？已產生的歷史帳目會保留，未來不再自動記帳。此操作無法復原。`)){if(mutate(d=>removeRule(d,r.id)))notify('已刪除固定規則，歷史帳目已保留。');}}}>刪除</button></div></section>)}</div>:<div className="card"><Empty title="每月的事，交給固定記帳" description="設定薪資、房租或訂閱，減少重複輸入。"><button className="primary" onClick={()=>openEntry('income',true)}>＋ 設定固定收入</button></Empty></div>}</>;}
export default function Ledger(){const {data,month,filters,setFilters,ledgerTab,setLedgerTab,limit,setLimit,categoryName}=useApp();const accountTab=ledgerTab==='accounts',accounts=accountsOf(data);const rows=monthRows(data,month).filter(r=>byAccount(r,filters.account)&&(!filters.type||r.type===filters.type)&&(!filters.category||r.category===filters.category)&&(!filters.query||[r.name,r.note,categoryName(r.category)].some(x=>x.includes(filters.query)))).sort((a,b)=>b.date.localeCompare(a.date)),s=total(rows);function filter(patch){setLimit(50);setFilters(v=>({...v,...patch}));}return <>{accountTab?<Heading title="帳戶與資產" sub="查看各帳戶餘額，記錄轉帳與信用卡還款。" kicker="MY ACCOUNTS"/>:<><Heading title="記下今天的生活。" sub="每筆收支，都是更了解自己的開始。" kicker="A LITTLE EVERY DAY" control={<MonthPicker/>}/><EntryActions key={ledgerTab}/></>}<div className="subtabs ledger-tabs" aria-label="記帳內容"><button onClick={()=>setLedgerTab('records')} className={ledgerTab==='records'?'active':''}>收支明細</button><button onClick={()=>setLedgerTab('rules')} className={ledgerTab==='rules'?'active':''}>固定收支 · {data.rules.length}</button><button className={accountTab?'active':''} onClick={()=>setLedgerTab('accounts')}>帳戶與資產</button></div>{accountTab?<Accounts/>:ledgerTab==='rules'?<Rules/>:<><div className="filter-bar"><select id="filter-type" aria-label="收入支出篩選" value={filters.type} onChange={e=>filter({type:e.target.value,category:''})}><option value="">全部類型</option>{['expense','income'].map(t=><option key={t} value={t}>{typeName(t)}</option>)}</select><select id="filter-category" aria-label="分類篩選" value={filters.category} onChange={e=>{const category=e.target.value;filter({category,...(category?{type:data.categories.find(c=>c.id===category).type}:{})});}}><option value="">全部分類</option>{data.categories.filter(c=>!filters.type||c.type===filters.type).map(c=><option key={c.id} value={c.id}>{c.name}{c.archived?'（封存）':''}</option>)}</select><select id="filter-account" aria-label="帳戶篩選" value={filters.account||''} onChange={e=>filter({account:e.target.value})}><option value="">全部帳戶</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}{a.archived?'（封存）':''}</option>)}<option value="unassigned">未指定帳戶</option></select><input id="search" aria-label="搜尋項目或備註" placeholder="搜尋項目或備註…" value={filters.query} onChange={e=>filter({query:e.target.value})}/></div><div className="ledger-layout"><CategoryNav/><section className="card ledger-card"><div className="section-head"><div><h2>{filters.category?categoryName(filters.category):'收支明細'}</h2><p className="subtitle">{rows.length} 筆紀錄</p></div><div className="filter-total">篩選收入 {money(s.income)}<br/>篩選支出 {money(s.expense)}<br/>篩選結餘 {money(s.balance)}</div></div>{rows.length?<><RecordList rows={rows.slice(0,limit)}/>{rows.length>limit&&<button className="load-more" onClick={()=>setLimit(v=>v+50)}>載入更多</button>}</>:<Empty title="這裡還沒有紀錄" description="新增一筆收支，或試試其他月份與分類。"/>}</section></div></>}</>;}
