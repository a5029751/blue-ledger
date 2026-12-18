import {useRef,useState} from 'react';
import {useApp} from './context.jsx';
import {today,money} from './core.js';
import {integer,absAmount,amountToDecimal} from './amounts.js';
import {portfolio,ACCOUNT_TYPES,transfersOf,setArchived} from './accounts.js';
import {RecordList} from './components.jsx';
import './accounts.css';

const paths={
 cash:'M3 7h18v12H3z M3 7V5l14-2v4 M21 11h-6a2 2 0 0 0 0 4h6 M16 13h.1',
 bank:'M2 9h20L12 3 2 9Z M5 12v6m5-6v6m4-6v6m5-6v6 M3 21h18',
 wallet:'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z M10 5h4 M11 19h2 M9 12l2 2 4-5',
 credit:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M2 10h20M6 15h4',
 investment:'M3 3v18h18 M6 15l5-6 4 3 6-8m-5 0h5v5',
 other:'M3 7l9-4 9 4-9 5-9-5Zm0 0v10l9 5 9-5V7M12 12v10',
 transfer:'M3 8h17l-4-4 M21 16H4l4 4',
 arrow:'M5 12h14m-6-6 6 6-6 6',
};
export function AccountGlyph({type,size=22}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[type]}/></svg>;
}
function fullMoney(n){
 const [whole,frac]=amountToDecimal(absAmount(n),true).split('.');
 return (integer(n)<0n?'−':'')+'$'+BigInt(whole).toLocaleString('en-US')+'.'+frac;
}
function Snapshot({summary,compact=false}){
 const [exact,setExact]=useState(false);
 const {data,setPage,setLedgerTab}=useApp();
 const format=exact?fullMoney:money;
 return <section className={'card asset-snapshot'+(compact?' asset-shortcut':'')} aria-label="目前資產摘要">
  <div className="asset-top"><span className="asset-caption"><AccountGlyph type="cash" size={20}/>目前淨資產</span>
  {compact?<button type="button" className="text-button" onClick={()=>{setLedgerTab('accounts');setPage('ledger');}}>帳戶與資產 <AccountGlyph type="arrow" size={16}/></button>:<button type="button" className="text-button" aria-pressed={exact} onClick={()=>setExact(!exact)}>{exact?'顯示縮寫':'顯示完整金額'}</button>}</div>
  <div className="asset-values">
   <strong title={fullMoney(summary.net)}>{format(summary.net)}</strong>
   <div><span>總資產</span><b title={fullMoney(summary.assets)}>{format(summary.assets)}</b></div>
   <div><span>總負債</span><b title={fullMoney(summary.liabilities)}>{format(summary.liabilities)}</b></div>
  </div>
  {compact&&data.records.some(r=>!r.accountId)&&<p>未指定帳戶的收支尚未計入資產，可在「收支明細」補選帳戶。</p>}
  {!compact&&<p>截至 {today().replaceAll('-',' / ')} · 新臺幣 TWD · 含期初餘額與已入帳收支</p>}
 </section>;
}
export function AssetShortcut(){
 const {data}=useApp();
 return <Snapshot compact summary={portfolio(data)}/>;
}
function AccountRow({account:a,selected,choose,pay}){
 const {openModal,mutate,notify}=useApp();
 const debt=integer(a.balance)<0n,card=a.type==='credit';
 function archive(){
  if(!a.archived&&!confirm('封存「'+a.name+'」？餘額與紀錄會保留在資產中，日後可以恢復。'))return;
  if(mutate(d=>setArchived(d,a.id,!a.archived)))notify(a.archived?'已恢復帳戶。':'已封存帳戶，餘額與紀錄已保留。');
 }
 return <div className={'account-row'+(selected?' is-selected':'')}>
  <button type="button" className="account-pick" aria-pressed={selected} onClick={choose} aria-label={'查看 '+a.name+' 明細，餘額 '+fullMoney(a.balance)}>
   <span className={'symbol account-symbol '+a.type}><AccountGlyph type={a.type}/></span>
   <span className="account-identity"><strong>{a.name}</strong><small>{ACCOUNT_TYPES[a.type]}{a.archived?' · 已封存':''}</small></span>
   <span className="account-figure"><strong>{fullMoney(a.balance)}</strong><small>{debt?(card?'待繳卡費':'負餘額'):card?(integer(a.balance)>0n?'溢繳餘額':'已結清'):'帳戶餘額'}</small></span>
  </button>
  <div className="account-actions">
   {!a.archived&&card&&debt&&<button type="button" className="soft" onClick={()=>pay(a.id)}>記錄還款</button>}
   <button type="button" className="text-button" onClick={()=>openModal({kind:'account',id:a.id})} aria-label={'編輯帳戶 '+a.name}>編輯</button>
   <button type="button" className="text-button" onClick={archive} aria-label={(a.archived?'恢復':'封存')+'帳戶 '+a.name}>{a.archived?'恢復':'封存'}</button>
  </div>
 </div>;
}
function TransferRow({transfer:t,byId,account}){
 const {openModal}=useApp();
 const from=byId.get(t.from),to=byId.get(t.to),repay=to.type==='credit';
 const label=repay?'信用卡還款':'帳戶轉帳';
 return <div className="transfer-row">
  <span className="symbol"><AccountGlyph type={repay?'credit':'transfer'} size={20}/></span>
  <div className="record-info"><strong>{from.name} → {to.name}</strong><small>{t.date} · {label}{t.note&&<><br/>{t.note}</>}</small></div>
  <span className="record-amount" title={fullMoney(t.amount)}>{account?(account.id===t.from?'− ':'+ '):''}{money(t.amount)}</span>
  <button className="record-edit" onClick={()=>openModal({kind:'transfer',id:t.id,repay})} aria-label={'編輯'+label+' '+from.name+' 至 '+to.name}>編輯</button>
 </div>;
}
export default function Accounts(){
 const {data,openModal,setLedgerTab,setFilters,setLimit,setPage,setMonth}=useApp();
 const history=useRef(null);
 const summary=portfolio(data),accounts=summary.accounts,byId=new Map(accounts.map(a=>[a.id,a]));
 const active=accounts.filter(a=>!a.archived),archived=accounts.filter(a=>a.archived);
 const [selected,setSelected]=useState(null),[count,setCount]=useState(20);
 const account=byId.get(selected);
 const transfers=transfersOf(data).filter(t=>!account||t.from===account.id||t.to===account.id).slice().reverse().sort((a,b)=>b.date.localeCompare(a.date));
 const unassigned=data.records.filter(r=>!r.accountId),rules=data.rules.filter(r=>!r.accountId&&r.status!=='ended');
 const records=account?data.records.filter(r=>r.accountId===account.id).reverse().sort((a,b)=>b.date.localeCompare(a.date)):[];
 const credit=active.some(a=>a.type==='credit'),canPay=credit&&active.some(a=>a.type!=='credit');
 function openTransfer(repay,to){
  if((repay&&!canPay)||active.length<2){
   openModal({kind:'account',type:repay&&!credit?'credit':'bank',reason:repay?'還款需要一個付款帳戶和一張信用卡，請先新增缺少的帳戶。':'轉帳需要兩個帳戶，請先新增另一個帳戶。'});
  }else openModal({kind:'transfer',repay,to});
 }
 function showUnassigned(){
  setMonth(unassigned.reduce((latest,r)=>r.date>latest?r.date:latest,'').slice(0,7));
  setFilters({type:'',category:'',query:'',account:'unassigned'});setLimit(50);setLedgerTab('records');setPage('ledger');
 }
 function row(a){return <AccountRow key={a.id} account={a} selected={selected===a.id} pay={to=>openTransfer(true,to)} choose={()=>{
   setSelected(selected===a.id?null:a.id);setCount(20);
   if(matchMedia('(max-width:900px)').matches)requestAnimationFrame(()=>history.current?.scrollIntoView({block:'start'}));
  }}/>;}
 return <div className="accounts-panel">
  <Snapshot summary={summary}/>
  <div className="accounts-controls">
   <button className="primary" onClick={()=>openModal({kind:'account'})}>＋ 新增帳戶</button>
   <button onClick={()=>openTransfer(false)}><AccountGlyph type="transfer" size={18}/>帳戶轉帳</button>
   <button onClick={()=>openTransfer(true)}><AccountGlyph type="credit" size={18}/>信用卡還款</button>
  </div>
  {(unassigned.length>0||rules.length>0)&&<div className="account-notice notice">
    <div>未指定帳戶的收支仍列入月報與年報，暫不計入資產。可從明細或固定規則指定帳戶。</div>
    {unassigned.length>0&&<button className="text-button" onClick={showUnassigned}>按月查看未指定收支（共 {unassigned.length} 筆） ↗</button>}
    {rules.length>0&&<button className="text-button" onClick={()=>setLedgerTab('rules')}>查看固定規則（{rules.length} 筆未指定） ↗</button>}
  </div>}
  <div className="accounts-layout">
   <section className="card account-list">
    <div className="section-head"><h2>我的帳戶</h2><span className="pill">{active.length} 個使用中</span></div>
    <p className="subtitle">點選帳戶查看收支與轉帳紀錄。</p>
    {active.map(row)}
    {archived.length>0&&<details><summary>已封存 · {archived.length}</summary>{archived.map(row)}</details>}
   </section>
   <section className="card account-history" ref={history}>
    <div className="section-head"><h2>{account?account.name+' · 明細':'轉帳與還款紀錄'}</h2>{account&&<button className="text-button" onClick={()=>{setSelected(null);setCount(20);}}>查看全部轉帳</button>}</div>
    {account&&<p className="account-opening">期初餘額 {fullMoney(account.opening)}</p>}
    <p className="subtitle">轉帳與繳卡費只移動帳戶餘額，不重複計入收支。</p>
    {transfers.length>0?<div className="transfer-list">{transfers.slice(0,count).map(t=><TransferRow key={t.id} transfer={t} byId={byId} account={account}/>)}</div>:<p className="transfer-empty">尚無轉帳或還款紀錄</p>}
    {account&&<><h3>帳戶收支 · {records.length} 筆</h3><RecordList rows={records.slice(0,count)} showYear/></>}
    {Math.max(records.length,transfers.length)>count&&<button className="load-more" onClick={()=>setCount(c=>c+20)}>載入更多</button>}
   </section>
  </div>
 </div>;
}
