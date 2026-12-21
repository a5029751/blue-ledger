import {useState} from 'react';
import {useApp} from './context.jsx';
import {uid,today,cents} from './core.js';
import {integer,compact,amountToDecimal,absAmount} from './amounts.js';
import {accountsOf,ACCOUNT_TYPES,portfolio,transfersOf,upsertAccount,upsertTransfer,removeTransfer} from './accounts.js';
import AmountInput from './AmountInput.jsx';

function Alert({children}){return children?<p className="error" role="alert">{children}</p>:null;}
export function AccountForm({spec}){
 const {data,store,closeModal,notify}=useApp();
 const old=accountsOf(data).find(a=>a.id===spec.id);
 const [type,setType]=useState(old?.type||spec.type||'bank'),[error,setError]=useState('');
 const isCard=type==='credit';
 const negative=old?integer(old.opening)<0n||integer(old.opening)===0n&&isCard:isCard;
 function submit(e){
  e.preventDefault();
  try{
   if(spec.id&&!old)throw Error('帳戶已不存在，請關閉後重試。');
   const v=new FormData(e.currentTarget),raw=v.get('opening').trim();
   const value=!raw||/^0+(?:\.0{0,2})?$/.test(raw)?0:cents(raw);
   const opening=v.get('sign')==='negative'?compact(-integer(value)):value;
   const account={id:old?.id||uid(),name:v.get('name').trim(),type,opening,archived:old?.archived||false};
   store.mutate(d=>upsertAccount(d,account));
   closeModal(true);notify(old?'已更新帳戶。':'已新增帳戶。');
  }catch(err){setError(err.message);}
 }
 return <form id="account-form" onSubmit={submit}>
  {spec.reason&&<p className="notice">{spec.reason}</p>}
  <Alert>{error}</Alert>
  <div className="form-grid">
   <label className="full">帳戶名稱<input name="name" required maxLength={40} defaultValue={old?.name||''} placeholder="例如：薪轉帳戶、日常信用卡"/></label>
   <label>帳戶類型<select name="type" value={type} disabled={!!old} onChange={e=>setType(e.target.value)}>{Object.entries(ACCOUNT_TYPES).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <label>期初狀態<select name="sign" key={type} defaultValue={negative?'negative':'positive'}><option value="positive">{isCard?'溢繳':'存款'}</option><option value="negative">{isCard?'未繳卡費':'欠款'}</option></select></label>
   <label className="full">期初金額（TWD）<input name="opening" type="text" inputMode="decimal" maxLength={2100} placeholder="0" defaultValue={old?amountToDecimal(absAmount(old.opening)):''}/></label>
  </div>
  <p className="settings-note">填入開始記帳前的餘額，留空為 0。期初金額只計入資產，請勿重複記為收支。{isCard?'刷卡消費請記在這張卡，繳款時使用「信用卡還款」。':''}</p>
  <div className="form-footer"><button type="button" onClick={()=>closeModal()}>取消</button><button className="primary" type="submit">儲存帳戶</button></div>
 </form>;
}

export function TransferForm({spec}){
 const {data,store,closeModal,notify}=useApp();
 const old=transfersOf(data).find(t=>t.id===spec.id);
 const accounts=portfolio(data).accounts;
 const sources=accounts.filter(a=>a.id===old?.from||(!a.archived&&(!spec.repay||a.type!=='credit')));
 const [from,setFrom]=useState(old?.from||sources[0]?.id||'');
 const targets=accounts.filter(a=>a.id!==from&&(a.id===old?.to||(!a.archived&&(!spec.repay||a.type==='credit'))));
 const [target,setTarget]=useState(old?.to||spec.to||'');
 const to=targets.find(a=>a.id===target)||targets[0];
 const repay=to?.type==='credit';
 const [error,setError]=useState('');
 const option=a=><option key={a.id} value={a.id}>{a.name}{a.archived?'（封存）':''}</option>;
 function submit(e){
  e.preventDefault();
  try{
   if(spec.id&&!old)throw Error('此筆紀錄已不存在。');
   const v=new FormData(e.currentTarget);
   const row={id:old?.id||uid(),from,to:to?.id,amount:cents(v.get('amountExact')),date:v.get('date'),note:v.get('note').trim()};
   store.mutate(d=>upsertTransfer(d,row));
   closeModal(true);notify(repay?'已記錄信用卡還款。':'已儲存轉帳紀錄。');
  }catch(err){setError(err.message);}
 }
 function remove(){
  if(!confirm('刪除此筆紀錄？轉出與轉入帳戶的餘額會一併還原，原有收支不變。'))return;
  try{store.mutate(d=>removeTransfer(d,old.id));closeModal(true);notify('已刪除紀錄，兩個帳戶的餘額已還原。');}catch(err){setError(err.message);}
 }
 return <form id="transfer-form" onSubmit={submit}>
  <Alert>{error}</Alert>
  <div className="form-grid">
   <label>{spec.repay?'付款帳戶':'轉出帳戶'}<select name="from" value={from} required onChange={e=>setFrom(e.target.value)}>{sources.map(option)}</select></label>
   <label>{spec.repay?'繳款信用卡':'轉入帳戶'}<select name="to" value={to?.id||''} required onChange={e=>setTarget(e.target.value)}>{targets.map(option)}</select></label>
   <label className="full">{repay?'還款':'轉帳'}金額（TWD）<AmountInput amount={old?.amount}/>
    {repay&&integer(to.balance)<0n&&<small className="amount-precision-note">目前待繳 NT$ {amountToDecimal(absAmount(to.balance),true)}</small>}
   </label>
   <label className="full entry-date-field">日期<input name="date" type="date" required min="1900-01-01" max={today()} defaultValue={old?.date||today()}/></label>
   <label className="full">備註（選填）<textarea name="note" maxLength={500} defaultValue={old?.note||''} placeholder={repay?'例如：本月卡費':'例如：提領現金'}/></label>
  </div>
  <p className="settings-note">{repay?'還款會減少付款帳戶的餘額，並抵銷卡費。超過待繳金額的部分列為溢繳。':'轉出與轉入會同時記錄。'}不列入收入或支出，也不會操作銀行。</p>
  <div className="form-footer">{old&&<button className="danger" type="button" onClick={remove}>刪除紀錄</button>}<button type="button" onClick={()=>closeModal()}>取消</button><button type="submit" className="primary" disabled={!from||!to}>{repay?'儲存還款':'儲存轉帳'}</button></div>
 </form>;
}

export function EntryAccountFields({old,type}){
 const {data,preferences}=useApp();
 const choices=accountsOf(data).filter(a=>!a.archived||old?.accountId===a.id);
 const preferred=choices.find(a=>a.id===preferences.account);
 const [id,setId]=useState(old?old.accountId||'':preferred?.id||choices.find(a=>a.type!=='credit')?.id||'');
 const [method,setMethod]=useState(old?old.method||'':preferred?.type==='credit'?'信用卡':'');
 function selectAccount(next){
  setId(next);
  if(type!=='expense')return;
  const a=choices.find(x=>x.id===next);
  if(a?.type==='credit')setMethod('信用卡');
  else if(method==='信用卡'&&a)setMethod('');
 }
 function selectMethod(next){
  setMethod(next);
  const isCredit=choices.find(x=>x.id===id)?.type==='credit';
  if(next&&(next==='信用卡')!==isCredit)setId('');
 }
 return <>
  <label className={type==='income'?'full':''}>{type==='income'?'入帳帳戶':'支出帳戶'}<select name="accountId" value={id} onChange={e=>selectAccount(e.target.value)}>
   <option value="">未指定帳戶</option>{choices.map(a=><option key={a.id} value={a.id}>{a.name}{a.archived?'（封存）':''}</option>)}
  </select></label>
  {type==='expense'&&<label>付款方式<select name="method" value={method} onChange={e=>selectMethod(e.target.value)}>{['','現金','信用卡','轉帳','電子支付','其他'].map(m=><option key={m} value={m}>{m||'未指定'}</option>)}</select></label>}
  {!id&&<small className="full amount-precision-note">{method==='信用卡'?'請選擇刷卡帳戶。若尚未建卡，可稍後至「帳戶」新增。':''}未指定帳戶的收支不計入資產。</small>}
 </>;
}
