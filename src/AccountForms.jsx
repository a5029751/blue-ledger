import {useState} from 'react';
import {useApp} from './context.jsx';
import {uid,today,cents,accountLabel} from './core.js';
import {DEPOSIT_BANKS,bankAccountName,bankOptionLabel} from './deposit-banks.js';
import {integer,compact,amountToDecimal,absAmount} from './amounts.js';
import {accountsOf,ACCOUNT_TYPES,portfolio,transfersOf,upsertAccount,upsertTransfer,removeTransfer} from './accounts.js';
import {CardFields} from './CardFields.jsx';
import {assignCredit,billOf,readTerms,saveBill,optionalAmount,paymentChoices} from './cards.js';
import {fullMoney} from './amounts.js';
import AmountInput from './AmountInput.jsx';

function Alert({children}){return children?<p className="error" role="alert">{children}</p>:null;}
const bankNames=new Set(DEPOSIT_BANKS.map(([,name])=>name));
function BankFields({accounts,choice,select,custom,setCustom}){
 const others=new Set(accounts.map(a=>a.bankName).filter(name=>name&&!bankNames.has(name)));
 return <>
  <label className="full">存款銀行<select name="bankName" value={choice} onChange={e=>select(e.target.value)}>
   <option value="">請選擇銀行（可暫不指定）</option>
   {DEPOSIT_BANKS.map(([code,bank,alias])=><option key={code} value={bank}>{bankOptionLabel(code,bank,alias)}</option>)}
   {[...others].map(name=><option key={name} value={name}>{name}</option>)}
   <option value=":custom:">其他（自行輸入）</option>
  </select></label>
  {choice===':custom:'&&<label className="full">存款機構名稱<input name="customBank" value={custom} maxLength={40} required placeholder="例如：新竹第一信用合作社" onChange={e=>setCustom(e.target.value)}/></label>}
 </>;
}
export function AccountForm({spec}){
 const {data,store,closeModal,notify}=useApp();
 const accounts=accountsOf(data),old=accounts.find(a=>a.id===spec.id);
 const [type,setType]=useState(old?.type||spec.type||'bank'),[error,setError]=useState('');
 const [choice,setChoice]=useState(old?.bankName||'');
 const [custom,setCustom]=useState(old?.bankName&&!bankNames.has(old.bankName)?old.bankName:'');
 const isBank=type==='bank';
 const bankName=isBank?(choice===':custom:'?custom.trim():choice):'';
 const automatic=old?.bankName&&(old.name===old.bankName||
   (old.name.startsWith(old.bankName+' ')&&/^\d+$/.test(old.name.slice(old.bankName.length+1))));
 const [typedName,setTypedName]=useState(old&&!automatic?old.name:null);
 const name=typedName??(bankName&&bankName!==old?.bankName?bankAccountName(bankName,accounts,old?.id):old?.name||'');
 const month=spec.month||today().slice(0,7);
 const isCard=type==='credit';
 const negative=old?integer(old.opening)<0n||integer(old.opening)===0n&&isCard:isCard;
 function submit(e){
  e.preventDefault();
  try{
   if(spec.id&&!old)throw Error('帳戶已不存在，請關閉後重試。');
   const v=new FormData(e.currentTarget),raw=v.get('opening').trim();
   const bill=isCard?optionalAmount(v.get('bill')):null;
   const value=optionalAmount(raw)??(isCard&&!old&&v.get('sign')==='negative'?bill??0:0);
   const opening=v.get('sign')==='negative'?compact(-integer(value)):value;
   const account={id:old?.id||uid(),name:v.get('name').trim(),type,opening,archived:old?.archived||false};
   if(isBank){
    if(choice===':custom:'&&(!bankName||bankName===':custom:'))throw Error('請輸入存款機構名稱。');
    account.bankName=bankName;
   }
   const issuer=v.get('issuer')===':custom:'?v.get('customIssuer').trim():v.get('issuer');
   if(isCard&&(!issuer||issuer===':custom:'))throw Error('請選擇發卡機構或輸入名稱。');
   if(isCard&&bill===null&&billOf(data,old?.id,month)&&!confirm('清除此期卡費？不會刪除刷卡紀錄。'))return;
   store.mutate(d=>{
    const saved=upsertAccount(d,account);
    if(isCard){
     assignCredit(d,saved,issuer,v.get('shared')==='shared',readTerms(v),old?.opening);
     saveBill(d,saved.id,month,bill);
    }
   });
   closeModal(true);notify(old?'已更新帳戶。':'已新增帳戶。');
  }catch(err){setError(err.message);}
 }
 return <form id="account-form" className={isCard?'credit-form':undefined} onSubmit={submit}>
  {spec.reason&&<p className="notice">{spec.reason}</p>}
  <div className="form-grid">
   <label className="full">{isCard?'卡片暱稱':'帳戶名稱'}<input name="name" required maxLength={40} value={name} onChange={e=>setTypedName(e.target.value)} placeholder={isCard?'例如：日常回饋卡，請勿輸入卡號':isBank?'選擇銀行後自動帶入，也可自訂':'例如：薪轉帳戶、日常信用卡'}/></label>
   {spec.type!=='credit'&&<label className={isCard?'full':undefined}>帳戶類型<select name="type" value={type} disabled={!!old} onChange={e=>setType(e.target.value)}>{Object.entries(ACCOUNT_TYPES).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
   {isCard&&<CardFields spec={spec} old={old} month={month}/>}
   <label>期初狀態<select name="sign" key={type} defaultValue={negative?'negative':'positive'}><option value="positive">{isCard?'溢繳':'存款'}</option><option value="negative">{isCard?'未繳卡費':'欠款'}</option></select></label>
   {isBank&&<BankFields accounts={accounts} choice={choice} select={value=>{setChoice(value);if(!typedName?.trim())setTypedName(null);}} custom={custom} setCustom={setCustom}/>}
   <label className={isCard?undefined:'full'}>期初金額（TWD）<input name="opening" type="text" inputMode="decimal" maxLength={2100} placeholder={isCard&&!old?'未繳時帶入卡費':'0'} defaultValue={old?amountToDecimal(absAmount(old.opening)):''}/></label>
  </div>
  <p className="settings-note">{isCard?(old?'修改卡費不會調整帳戶餘額。期初金額只用於記帳前已有的餘額。':'選「未繳卡費」且期初金額留白時，會以本期卡費作為期初欠款。若已記過這些消費，請填 0。'):'填入開始記帳前的餘額，留空為 0。期初金額只計入資產，請勿重複記為收支。'}</p>
  <Alert>{error}</Alert>
  <div className="form-footer"><button type="button" onClick={()=>closeModal()}>取消</button><button className="primary" type="submit">儲存{isCard?'信用卡':'帳戶'}</button></div>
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
 const bankTransfer=to?.bankName||sources.find(a=>a.id===from)?.bankName;
 const bills=repay?paymentChoices(data,to.id,old?.id):[];
 const [selectedBill,setSelectedBill]=useState(old?.billMonth??spec.billMonth??'');
 const selected=bills.find(b=>b.month===selectedBill);
 const suggested=selected&&integer(selected.due)>0n?selected.due:undefined;
 const [manualKey,setManualKey]=useState(null);
 const amountKey=manualKey??(old?'edit':selected?.id||'transfer');
 const [error,setError]=useState('');
 const option=a=><option key={a.id} value={a.id}>{accountLabel(a)}{a.archived?'（封存）':''}</option>;
 function submit(e){
  e.preventDefault();
  try{
   if(spec.id&&!old)throw Error('此筆紀錄已不存在。');
   const v=new FormData(e.currentTarget);
   const row={id:old?.id||uid(),from,to:to?.id,amount:cents(v.get('amountExact')),date:v.get('date'),note:v.get('note').trim()};
   if(selected)row.billMonth=selected.month;
   store.mutate(d=>upsertTransfer(d,row));
   closeModal(true);notify(repay?'已記錄信用卡還款。':'已儲存轉帳紀錄。');
  }catch(err){setError(err.message);}
 }
 function remove(){
  if(!confirm('刪除此筆紀錄？轉出與轉入帳戶的餘額會一併還原，原有收支不變。'))return;
  try{store.mutate(d=>removeTransfer(d,old.id));closeModal(true);notify('已刪除紀錄，兩個帳戶的餘額已還原。');}catch(err){setError(err.message);}
 }
 return <form id="transfer-form" className={bankTransfer?'deposit-transfer':undefined} onSubmit={submit}>
  <Alert>{error}</Alert>
  <div className="form-grid">
   <label>{spec.repay?'付款帳戶':'轉出帳戶'}<select name="from" value={from} required onChange={e=>{setFrom(e.target.value);if(e.target.value===to?.id)setSelectedBill('');}}>{sources.map(option)}</select></label>
   <label>{spec.repay?'繳款信用卡':'轉入帳戶'}<select name="to" value={to?.id||''} required onChange={e=>{setTarget(e.target.value);setSelectedBill('');}}>{targets.map(option)}</select></label>
   {bills.length>0&&<label className="full">對應帳單月份<select name="billMonth" value={selected?.month||''} onChange={e=>setSelectedBill(e.target.value)}>
    <option value="">不指定（僅調整帳戶餘額）</option>
    {bills.map(b=><option key={b.id} value={b.month}>{b.month} · {integer(b.due)>0n?'待繳 '+fullMoney(b.due):'已繳清'}</option>)}
   </select></label>}
   <label className="full" onInput={()=>setManualKey(amountKey)}>{repay?'還款':'轉帳'}金額（TWD）<AmountInput key={amountKey} amount={old?.amount??suggested}/>
    {selected?<small className="amount-precision-note">本期尚需繳款 {fullMoney(selected.due)}{old?'（不含這筆還款）':''}</small>:repay&&integer(to.balance)<0n&&<small className="amount-precision-note">帳戶未繳餘額 NT$ {amountToDecimal(absAmount(to.balance),true)}</small>}
   </label>
   <label className="full entry-date-field">日期<input name="date" type="date" required min="1900-01-01" max={today()} defaultValue={old?.date||today()}/></label>
   <label className="full">備註（選填）<textarea name="note" maxLength={500} defaultValue={old?.note||''} placeholder={repay?'例如：本月卡費':'例如：提領現金'}/></label>
  </div>
  <p className="settings-note">{repay?(selected?'還款會調整雙方帳戶餘額，並抵扣所選月份的卡費。':'未指定帳單月份，還款只調整帳戶餘額與可用額度，不抵扣單月卡費。'):'轉出與轉入會同時記錄。'}不列入收入或支出，也不會操作銀行。</p>
  <div className="form-footer">{old&&<button className="danger" type="button" onClick={remove}>刪除紀錄</button>}<button type="button" onClick={()=>closeModal()}>取消</button><button type="submit" className="primary" disabled={!from||!to}>{repay?'儲存還款':'儲存轉帳'}</button></div>
 </form>;
}

export function EntryAccountFields({old,type}){
 const {data,preferences}=useApp();
 const choices=accountsOf(data).filter(a=>!a.archived||old?.accountId===a.id);
 const preferred=choices.find(a=>a.id===preferences.account);
 const [id,setId]=useState(old?old.accountId||'':preferred?.id||choices.find(a=>a.type!=='credit')?.id||'');
 const [method,setMethod]=useState(old?old.method||'':preferred?.type==='credit'?'信用卡':'');
 const bankField=choices.some(a=>a.id===id&&a.bankName)?'deposit-field':undefined;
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
  <label className={type==='income'?'full':bankField}>{type==='income'?'入帳帳戶':'支出帳戶'}<select name="accountId" value={id} onChange={e=>selectAccount(e.target.value)}>
   <option value="">未指定帳戶</option>{choices.map(a=><option key={a.id} value={a.id}>{accountLabel(a)}{a.archived?'（封存）':''}</option>)}
  </select></label>
  {type==='expense'&&<label className={bankField}>付款方式<select name="method" value={method} onChange={e=>selectMethod(e.target.value)}>{['','現金','信用卡','轉帳','電子支付','其他'].map(m=><option key={m} value={m}>{m||'未指定'}</option>)}</select></label>}
  {!id&&<small className="full amount-precision-note">{method==='信用卡'?'請選擇刷卡帳戶。若尚未建卡，可稍後至「帳戶」新增。':''}未指定帳戶的收支不計入資產。</small>}
 </>;
}
