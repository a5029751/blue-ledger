import {useApp} from './context.jsx';
import {dueDate,shiftMonth} from './core.js';
import {integer,percentage,fullMoney} from './amounts.js';
import {LineIcon} from './CategoryIcon.jsx';
import {MonthPicker} from './components.jsx';
import {statementView} from './cards.js';
import {ISSUERS} from './issuers.js';
import './cards.css';

const cardIcon='M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M2 10h20 M6 15h4';
const bankIcon='M2 9h20L12 3 2 9Z M5 12v6m5-6v6m4-6v6m5-6v6 M3 21h18';
const chevron='M6 9l6 6 6-6';
const shortcuts=[...ISSUERS.slice(0,5),'美國運通'];
function IssuerPicker({add}){
 const choice=issuer=><button key={issuer} type="button" onClick={()=>add(issuer)}>{issuer}</button>;
 return <nav className="card credit-empty" aria-label="選擇發卡機構新增信用卡">
  <h2><LineIcon path={cardIcon} size={24}/>新增第一張信用卡</h2>
  <p>選擇發卡機構。同銀行的卡片預設共用額度與結帳日，卡費分開記錄。</p>
  <div className="issuer-choices">{shortcuts.map(choice)}</div>
  <details>
   <summary>更多發卡機構<LineIcon path={chevron} size={18}/></summary>
   <div className="issuer-choices">
    {ISSUERS.filter(name=>!shortcuts.includes(name)).map(choice)}
    <button type="button" onClick={()=>add(':custom:')}>其他（自行輸入）</button>
   </div>
  </details>
 </nav>;
}
function Money({value}){
 const {money}=useApp();
 return value==null?'—':<span title={fullMoney(value)}>{money(value)}</span>;
}
function CardLine({card,pay}){
 const {openModal,month}=useApp();
 const edit=()=>openModal({kind:'account',type:'credit',id:card.id,month});
 const hasBill=card.amount!=null,canPay=hasBill&&integer(card.due)>0n;
 return <section className="bill-row">
  <div className="bill-info">
   <strong>{card.name}{card.archived?'（已封存）':''}</strong>
   {hasBill?<small>卡費 <Money value={card.amount}/> · 已繳 <Money value={card.paid}/></small>
    :<small>{card.creditGroupId?'此月尚未填寫卡費':'原有信用卡，請先指定發卡機構'}</small>}
  </div>
  {hasBill&&<div className="bill-remaining">{canPay?<><small>待繳</small><b><Money value={card.due}/></b></>:<strong>{integer(card.paid)>integer(card.amount)?'已超額繳款':integer(card.amount)===0n?'本期免繳':'已繳清'}</strong>}</div>}
  <div className="bill-actions">
   <button type="button" className="text-button" onClick={edit}>{card.creditGroupId?'編輯卡片':'設定發卡機構'}</button>
   {card.creditGroupId&&<button type="button" onClick={()=>openModal({kind:'bill',id:card.id,month})}>{hasBill?'修改卡費':'填寫卡費'}</button>}
   {canPay&&!card.archived&&<button type="button" className="primary" onClick={()=>pay(card.id,month)}>記錄還款</button>}
  </div>
 </section>;
}
function Group({group:g,pay}){
 const {openModal,month}=useApp();
 const date=g.day?dueDate(month,g.day):null;
 const pct=g.limit!=null?percentage(g.used,g.limit):0;
 return <div className="credit-group">
  <div className="credit-pool">
   <div className="pool-title"><strong>{g.shared?'同銀行共用':g.cards[0].name+' · 獨立額度'}</strong>
    <button className="text-button" type="button" onClick={()=>openModal({kind:'terms',id:g.cards[0].id})}>編輯額度與結帳日</button>
   </div>
   <div className="pool-values">
    <div><small>信用額度</small><b><Money value={g.limit}/></b></div>
    <div><small>剩餘可用</small><b><Money value={g.available}/></b></div>
    <div><small>本期結帳日</small><b>{date?date.slice(5).replace('-',' / '):'—'}</b></div>
   </div>
   {g.limit!=null&&<>
    <div className="credit-meter" role="meter" aria-label="額度使用率" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{width:pct+'%'}}/></div>
    <div className="credit-usage"><small>已使用 <Money value={g.used}/></small><small>{pct.toLocaleString('zh-TW',{maximumFractionDigits:2})}%</small></div>
   </>}
   {integer(g.over)>0n&&<small className="credit-over">超出可用額度 <Money value={g.over}/>，請核對銀行資料。</small>}
  </div>
  {g.cards.map(c=><CardLine key={c.id} card={c} pay={pay}/>)}
 </div>;
}
function Bank({bank,pay,add}){
 const only=bank.groups.length===1?bank.groups[0]:null;
 const {month}=useApp();
 return <details className="card issuer-section">
  <summary>
   <span className="issuer-mark"><LineIcon path={bank.issuer?bankIcon:cardIcon} size={21}/></span>
   <span className="issuer-main"><strong>{bank.issuer||'未指定發卡機構'}</strong>
    <small>{bank.cards.length} 張卡{only?.day?' · '+Number(dueDate(month,only.day).slice(8))+' 日結帳':''}{bank.groups.length>1?' · '+bank.groups.length+' 組額度':''}</small>
   </span>
   <span className="issuer-total"><small>{bank.count?'本期待繳':'未填卡費'}</small><b><Money value={bank.count?bank.due:null}/></b></span>
   <LineIcon path={chevron} size={18} className="issuer-arrow"/>
  </summary>
  <div className="issuer-content">
   {bank.issuer?<>
    {bank.groups.map(g=><Group key={g.id} group={g} pay={pay}/>)}
    <button className="same-bank text-button" type="button" onClick={()=>add(bank.issuer)}>＋ 新增同銀行卡片</button>
   </>:bank.cards.map(c=><CardLine key={c.id} card={c} pay={pay}/>)}
  </div>
 </details>;
}
export default function CardStatements({accounts,pay}){
 const {data,month,setMonth,openModal}=useApp();
 const view=statementView(data,month,accounts);
 const add=issuer=>openModal({kind:'account',type:'credit',month,issuer});
 return <div className="credit-page">
  <div className="credit-toolbar">
   <div className="bill-month">
    <button type="button" aria-label="上一期帳單" disabled={month<='1900-01'} onClick={()=>setMonth(shiftMonth(month,-1))}><LineIcon size={18} path="M15 6l-6 6 6 6"/></button>
    <MonthPicker/>
    <button type="button" aria-label="下一期帳單" disabled={month>='2200-12'} onClick={()=>setMonth(shiftMonth(month,1))}><LineIcon size={18} path="M9 6l6 6-6 6"/></button>
   </div>
   <button type="button" className="primary" onClick={()=>add('')}>＋ 新增信用卡</button>
  </div>
  {!view.cards.length?<IssuerPicker add={add}/>:<>
   <section className="card credit-summary" aria-label="帳單摘要">
    <div className="credit-totals">
     <div><span>本期待繳</span><strong><Money value={view.count?view.due:null}/></strong></div>
     <div><span>卡費合計</span><b><Money value={view.count?view.amount:null}/></b></div>
     <div><span>已抵繳</span><b><Money value={view.count?view.paid:null}/></b></div>
    </div>
    <p>已填 {view.count} / {view.cards.length} 張卡費{view.count!==view.cards.length?'，未填的卡片不列入合計。':'。'}額度顯示目前可用金額。</p>
   </section>
   <nav className="issuer-nav" aria-label="依發卡機構查看信用卡">
    {view.banks.map(bank=><Bank bank={bank} key={bank.issuer} add={add} pay={pay}/>)}
   </nav>
  </>}
 </div>;
}
