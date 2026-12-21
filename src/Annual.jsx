import {useApp} from './context.jsx';
import {today,total} from './core.js';
import {ReportHeading} from './components.jsx';

export default function Annual(){
 const {data,month,showRecords,setMonth,money}=useApp();
 const year=month.slice(0,4),current=today().slice(0,7);
 const years=[...new Set([year,current.slice(0,4),...data.records.map(r=>r.date.slice(0,4))])].sort().reverse();
 const rows=data.records.filter(r=>r.date.startsWith(year)),sum=total(rows);
 return <>
  <ReportHeading/>
  <section className="year-card">
   <div className="year-toggle">
    <select aria-label="選擇年度" value={year} onChange={e=>setMonth(e.target.value+month.slice(4))}>
     {years.map(y=><option key={y} value={y}>{y} 年</option>)}
    </select>
    <span className="year-total"><small>年度結餘</small>{money(sum.balance)}</span>
   </div>
   <div className="table-wrap">
    <table><caption>每月收支（新臺幣） · 點月份查看明細</caption>
     <thead><tr><th scope="col">月份</th><th scope="col">收入</th><th scope="col">支出</th><th scope="col">結餘</th></tr></thead>
     <tbody>{Array.from({length:12},(_,i)=>{
      const m=year+'-'+String(i+1).padStart(2,'0'),items=rows.filter(r=>r.date.startsWith(m)),t=total(items);
      return <tr key={m} className={m===current?'current':''}>
       <td><button onClick={()=>{setMonth(m);showRecords();}} aria-label={'查看 '+year+' 年 '+(i+1)+' 月明細'}>{i+1} 月</button></td>
       {['income','expense','balance'].map(k=><td key={k}>{items.length?money(t[k]):'—'}</td>)}
      </tr>;
     })}</tbody>
     <tfoot><tr><td>合計</td><td>{money(sum.income)}</td><td>{money(sum.expense)}</td><td>{money(sum.balance)}</td></tr></tfoot>
    </table>
   </div>
  </section>
 </>;
}
