import CategoryIcon,{LineIcon,flowArrow} from './CategoryIcon.jsx';
import {addAmounts,subtractAmounts,sumAmounts,compareAmounts,absAmount,percentage} from './amounts.js';
import {useApp} from './context.jsx';
import {today,monthRows,total,upcoming,shiftMonth} from './core.js';
import {ReportHeading,MonthPicker,typeName,ForeignAmount} from './components.jsx';
function BalanceDonut({income,expense}){
 const {money}=useApp();
 const sum=addAmounts(income,expense),empty=compareAmounts(sum,0)===0,share=percentage(income,sum);
 const label=empty?'本月尚無收支':`當月收支比例：總收入 ${money(income)}，總支出 ${money(expense)}；收入占 ${share}%，支出占 ${Math.round((100-share)*100)/100}%。`;
 return <div className={`balance-donut${empty?' is-empty':''}`} role="img" aria-label={label} title={label} style={{'--income-share':`${share}%`}}/>;
}
export default function Overview(){
 const {data,month,money,showRecords,showRules}=useApp();
 const rows=monthRows(data,month),s=total(rows),next=upcoming(data,month,today()),diff=subtractAmounts(s.balance,total(monthRows(data,shiftMonth(month,-1))).balance);
 const cats=data.categories.filter(c=>c.type==='expense').map(c=>({...c,amount:sumAmounts(rows.filter(r=>r.category===c.id))})).filter(c=>compareAmounts(c.amount,0)>0).sort((a,b)=>compareAmounts(b.amount,a.amount));
 return <>
  <ReportHeading/>
  <section className="hero-grid" aria-label="當月收支摘要">
   <div className="card balance-card">
    <div className="card-label"><MonthPicker/>本月結餘</div>
    <div className="balance-main">
     <div className="balance-amount">{money(s.balance)}</div>
     <BalanceDonut income={s.income} expense={s.expense}/>
    </div>
    <div className="balance-foot">
     <span>較上月 {compareAmounts(diff,0)>=0?'+':'−'}{money(absAmount(diff))}</span>
     <button className="text-button" onClick={()=>showRecords()}>查看全部明細 ›</button>
    </div>
   </div>
   <div className="summary-stack">{[['income','總收入'],['expense','總支出']].map(([type,label])=>
    <button key={type} type="button" className="card summary-card summary-toggle" onClick={()=>showRecords({type})}>
     <span className={'symbol '+type}><LineIcon path={flowArrow} reverse={type==='income'} size={20}/></span>
     <span><span className="card-label">{label} ›</span><span className="amount">{money(s[type])}</span></span>
    </button>)}</div>
  </section>
  {next.length>0&&<section className="card report-block">
   <div className="section-head"><h2>待入帳 <span className="pill">未計入結餘</span></h2><button className="text-button" onClick={showRules}>管理固定收支 ›</button></div>
   <div className="row-list">{next.map(r=><div className="record" key={r.id}>
    <span className={'symbol '+r.type}><CategoryIcon category={data.categories.find(c=>c.id===r.category)} size={20}/></span>
    <div className="record-info"><strong>{r.name}</strong><small>{r.date.slice(5).replace('-',' / ')} · 固定{typeName(r.type)}</small></div>
    <div className="record-amount">{r.type==='income'?'+':'−'}{money(r.amount)}<ForeignAmount row={r}/></div>
   </div>)}</div>
   {next.length>1&&<p className="overview-note">共 {next.length} 筆 · 預估收入 {money(total(next).income)}／支出 {money(total(next).expense)}</p>}
  </section>}
  {cats.length>0&&<section className="card report-block">
   <div className="section-head"><h2>支出分布</h2><span className="pill">{cats.length} 個分類</span></div>
   <div className="chart">{cats.map(c=><button className="chart-row" key={c.id} onClick={()=>showRecords({type:'expense',category:c.id})}>
    <span className="category-with-icon"><CategoryIcon category={c} size={18}/><span>{c.name}</span></span>
    <span className="track"><span style={{width:percentage(c.amount,s.expense)+'%'}}/></span><span>{money(c.amount)} ›</span>
   </button>)}</div>
  </section>}
  <p className="overview-note">{rows.length?'結餘為當月收入減去支出，單位為新臺幣。':'這個月還沒有收支，按下方「記一筆」開始記帳。'}</p>
 </>;
}
