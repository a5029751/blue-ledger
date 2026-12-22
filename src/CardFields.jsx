import {useState} from 'react';
import {useApp} from './context.jsx';
import {amountToDecimal,fullMoney} from './amounts.js';
import {portfolio} from './accounts.js';
import {ISSUERS} from './issuers.js';
import {groupOf,groupBalance,creditStatus,issuerGroup,billOf,readTerms,saveTerms,saveBill,optionalAmount} from './cards.js';

const asInput=value=>value==null?'':amountToDecimal(value);
const monthLabel=m=>m.slice(0,4)+' 年 '+Number(m.slice(5))+' 月';
function CashField({label,name,value,placeholder='0',...rest}){
 return <label>{label}<input type="text" name={name} inputMode="decimal" maxLength={2100} defaultValue={asInput(value)} placeholder={placeholder} {...rest}/></label>;
}
function Terms({group,locked=false}){
 const {data}=useApp();
 const free=group?creditStatus(group,groupBalance(portfolio(data).accounts,group.id)).available:null;
 return <>
  <CashField label="信用額度（TWD）" name="creditLimit" value={group?.limit} placeholder="可留空" readOnly={locked}/>
  <CashField label="剩餘可用額度（TWD）" name="available" value={group?.available!=null||locked?free:null} placeholder={free==null?'可手動填寫':'估算 '+fullMoney(free)} readOnly={locked}/>
  <label className="full">每月結帳日<input type="number" name="closingDay" inputMode="numeric" min="1" max="31" step="1" defaultValue={group?.day??''} placeholder="1 至 31 日" readOnly={locked}/></label>
  <small className="full credit-hint">{locked?'已帶入同銀行設定。儲存後可在銀行清單修改共用額度和結帳日。':'剩餘額度可依銀行顯示填寫，留空則以信用額度與帳戶餘額估算。刷卡或還款後會自動調整。'}</small>
 </>;
}
export function CardFields({old,spec,month}){
 const {data}=useApp();
 const original=groupOf(data,old);
 const issuers=[...new Set([...ISSUERS,...(data.cardGroups||[]).map(g=>g.issuer)])];
 const [issuer,setIssuer]=useState(original?.issuer||spec.issuer||'');
 const [custom,setCustom]=useState('');
 const [sharing,setSharing]=useState(original?.shared===false?'solo':'shared');
 const bank=issuer===':custom:'?custom.trim():issuer;
 const key=issuerGroup(bank,sharing==='shared',old?.id);
 const group=data.cardGroups?.find(g=>g.id===key&&g.issuer===bank);
 const joining=!!group&&group.id!==old?.creditGroupId;
 const bill=billOf(data,old?.id,month);
 return <>
  <label>發卡機構<select name="issuer" value={issuer} required onChange={e=>setIssuer(e.target.value)}>
   <option value="" disabled>請選擇</option>
   {issuers.map(name=><option key={name} value={name}>{name}</option>)}
   <option value=":custom:">其他（自行輸入）</option>
  </select></label>
  <label>額度與結帳日<select name="shared" value={sharing} onChange={e=>setSharing(e.target.value)}>
   <option value="shared">同銀行共用</option><option value="solo">此卡獨立</option>
  </select></label>
  {issuer===':custom:'&&<label className="full">發卡機構名稱<input name="customIssuer" maxLength={40} required value={custom} onChange={e=>setCustom(e.target.value)} placeholder="輸入機構名稱"/></label>}
  <Terms key={group?.id??'draft'} group={group||original} locked={joining}/>
  {original&&!group&&<small className="full credit-hint">已帶入原有設定，請確認新額度、剩餘金額及結帳日。</small>}
  {group?.shared&&!joining&&data.accounts.some(a=>a.creditGroupId===group.id&&a.id!==old?.id)&&<small className="full credit-hint">修改這組設定會套用至同銀行的共用卡片。</small>}
  <label className="full">{monthLabel(month)}卡費（TWD）<input type="text" name="bill" maxLength={2100} inputMode="decimal" defaultValue={asInput(bill?.amount)} placeholder="選填，未出帳可留白"/></label>
 </>;
}
export function CardEditor({spec}){
 const {data,store,notify,closeModal}=useApp();
 const [error,setError]=useState('');
 const account=data.accounts.find(a=>a.id===spec.id);
 const group=groupOf(data,account);
 const terms=spec.kind==='terms';
 const bill=billOf(data,spec.id,spec.month);
 function submit(e){
  e.preventDefault();
  try{
   const fields=new FormData(e.currentTarget);
   if(!terms&&bill&&fields.get('bill').trim()===''&&!confirm('清除此期卡費？不會刪除刷卡紀錄。'))return;
   store.mutate(d=>{
    const current=d.accounts.find(a=>a.id===spec.id),target=groupOf(d,current);
    if(!target||target.id!==group?.id)throw Error('卡片設定已變更，請關閉後重試。');
    if(terms)saveTerms(d,target,readTerms(fields));
    else saveBill(d,spec.id,spec.month,optionalAmount(fields.get('bill')));
   });
   closeModal(true);notify(terms?'已更新額度與結帳日。':'已更新本期卡費。');
  }catch(err){setError(err.message);}
 }
 return <form onSubmit={submit} className="credit-form">
  <p className="credit-context">{group?.issuer} · {terms&&group?.shared?'共用設定':account?.name}</p>
  <div className="form-grid">
   {terms?<Terms group={group}/>:<label className="full">{monthLabel(spec.month)}卡費（TWD）<input name="bill" type="text" inputMode="decimal" maxLength={2100} defaultValue={asInput(bill?.amount)} required={!bill} placeholder="輸入本期帳單總額"/></label>}
  </div>
  <p className="settings-note">{terms?(group?.shared?'同銀行共用此額度的卡片會一起更新。':'這組設定只套用於這張卡。'):'請填入繳款前的帳單金額。卡費只用於對帳，不會改變帳戶餘額或重複列為支出。'+(bill?'清空並儲存可移除此期卡費。':'')}</p>
  {error&&<p className="error" role="alert">{error}</p>}
  <div className="form-footer"><button type="button" onClick={()=>closeModal()}>取消</button><button className="primary" type="submit">儲存{terms?'設定':'卡費'}</button></div>
 </form>;
}
