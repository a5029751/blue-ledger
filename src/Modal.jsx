import {renameCategory} from './rename-category.js';
import {CardEditor} from './CardFields.jsx';
import {AccountForm,TransferForm,EntryAccountFields} from './AccountForms.jsx';
import CategoryIcon,{CategoryIconPicker} from './CategoryIcon.jsx';
import {useEffect,useRef,useState} from 'react';
import {useApp} from './context.jsx';
import FxFields from './FxFields.jsx';
import {convertToTwd} from './fx.js';
import AmountInput from './AmountInput.jsx';
import {uid,today,cents,validDate,synchronize,removeRecord} from './core.js';
import {typeName} from './components.jsx';
function EntryCategory({choices,value}){
 const [id,setId]=useState(value);
 return <label>分類<span className="entry-category"><CategoryIcon category={choices.find(c=>c.id===id)} size={19}/><select name="category" required value={id} onChange={e=>setId(e.target.value)}>{choices.map(c=><option key={c.id} value={c.id}>{c.name}{c.archived?'（封存）':''}</option>)}</select></span></label>;
}
function EntryForm({spec}){
 const {data,store,notify,closeModal,dirty,money,showRecords,showRules,setMonth}=useApp();
 const old=spec.id?(spec.rule?data.rules:data.records).find(r=>r.id===spec.id):null;
 const [type,setType]=useState(old?.type||spec.type);
 const [repeat,setRepeat]=useState(spec.rule?old?.annualMonth?'year':'month':'once');
 const [date,setDate]=useState(old?.date||old?.start||today());
 const rule=repeat!=='once',yearly=repeat==='year';
 const optionalIncomeName=rule&&!yearly&&type==='income'&&!old,nameRequired=rule&&!optionalIncomeName;
 const [currency,setCurrency]=useState(old?.fx?.currency||'TWD'),[fxRate,setFxRate]=useState(old?.fx?.rate||''),[rawAmount,setRawAmount]=useState('');
 let converted='';try{converted=money(convertToTwd(cents(rawAmount),fxRate));}catch{}
 const [error,setError]=useState('');const value=old||{date:today(),category:data.categories.find(c=>c.type===type&&!c.archived)?.id||'',name:'',note:'',method:'',day:Number(today().slice(8)),start:today(),end:''};
 const choices=data.categories.filter(c=>c.type===type&&(!c.archived||c.id===value.category));
 function submit(e){e.preventDefault();try{const v=Object.fromEntries(new FormData(e.currentTarget));if(spec.id&&!old)throw Error('此紀錄已不存在，請重新整理。');const row={id:old?.id||uid(),type,amount:cents(v.amountExact),category:v.category,name:v.name.trim(),note:v.note.trim(),method:v.method||'',accountId:v.accountId||''};if(v.currency!=='TWD'){const original=row.amount;row.amount=convertToTwd(original,v.exchangeRate);row.fx={currency:v.currency,amount:original,rate:v.exchangeRate,kind:v.rateKind,source:v.rateSource,quotedAt:v.quotedAt,...JSON.parse(v.rateMeta||'{}')};}if(rule){if(yearly)row.annualMonth=Number(v.annualMonth);row.day=Number(v.day);row.start=v.start;row.end=v.end;if(!validDate(row.start)||(row.end&&(!validDate(row.end)||row.end<row.start)))throw Error('結束日期不可早於開始日期。');if(!row.name&&optionalIncomeName)row.name='每月薪資';if(!row.name)throw Error('固定收支需要項目名稱。');}else{row.date=v.date;if(!validDate(row.date)||row.date>today())throw Error('實際收支日期不可晚於今天，未來項目請使用固定收支。');}store.mutate(d=>{const list=rule?d.rules:d.records;if(old){const i=list.findIndex(r=>r.id===old.id);if(i<0)throw Error('此紀錄已不存在，請重新整理。');list[i]={...list[i],...row};if(!row.fx)delete list[i].fx;if(!yearly)delete list[i].annualMonth;}else list.push(rule?{...row,status:'active',processedThrough:''}:row);if(rule)synchronize(d,today());});dirty.current=false;closeModal(true);if(!old){if(rule)showRules();else{setMonth(row.date.slice(0,7));showRecords();}}notify(rule?'已儲存規則，並補建已到期項目。':'已儲存記帳紀錄。');}catch(err){setError(err.message);}}
 return <form id="entry-form" onSubmit={submit}><div id="form-error" role="alert">{error&&<p className="error">{error}</p>}</div><div className="form-grid">
  {!old&&<div className="segmented full" role="group" aria-label="收支類型">
   {['expense','income'].map(t=><button key={t} type="button" aria-pressed={type===t}
    onClick={()=>{setType(t);setError('');}}>{t==='expense'?'− 支出':'＋ 收入'}</button>)}
  </div>}
  <FxFields old={old} type={type} onCurrency={setCurrency} onRate={setFxRate}/><label className={currency==='TWD'?'entry-amount':'full'}>金額（{currency}）<AmountInput amount={old?.fx?.amount||old?.amount} onValue={setRawAmount}/>{currency!=='TWD'&&<small className="amount-precision-note" aria-live="polite">換算新臺幣：{converted||'—'}（依此匯率入帳）</small>}</label><EntryCategory key={type} choices={choices} value={value.category}/>
  {(!old||rule)&&<label>重複<select name="repeat" value={repeat} onChange={e=>{setRepeat(e.target.value);setError('');}}>
   {!old&&<option value="once">不重複</option>}<option value="month">每月</option><option value="year">每年</option>
  </select></label>}
  {!rule&&<label className={old?"entry-date-field":"entry-date-field full"}>日期<input name="date" type="date" min="1900-01-01" max={today()} required value={date} onChange={e=>setDate(e.target.value)}/></label>}
  {yearly&&<label>記帳月份<select name="annualMonth" defaultValue={old?.annualMonth||Number(date.slice(5,7))}>
    {Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1} 月</option>)}
  </select></label>}
  {rule&&<label className={yearly?'':'full'}>記帳日<input name="day" type="number" min="1" max="31" required defaultValue={old?.day||Number(date.slice(8))}/></label>}
  <label className="full">項目名稱{nameRequired?'（必填）':'（選填）'}<input name="name" maxLength="80" required={nameRequired} defaultValue={value.name} placeholder={optionalIncomeName?'留白預設為每月薪資':type==='income'?'例如：每月薪資':'例如：午餐、房租'}/></label>{rule&&<><label className="entry-date-field">開始日期<input name="start" type="date" min="1900-01-01" max="2200-12-31" required value={date} onChange={e=>setDate(e.target.value)}/></label><label className="entry-date-field">結束日期（選填）<input name="end" type="date" min="1900-01-01" max="2200-12-31" defaultValue={value.end||''}/></label></>}<EntryAccountFields old={old} type={type}/><details className="full entry-note" open={!!value.note}><summary>備註（選填）</summary><textarea aria-label="備註" name="note" maxLength="500" placeholder="想記下的小細節…" defaultValue={value.note}/></details></div>{rule&&<p className="settings-note">{yearly?'每年只在指定月份記帳。':''}若當月沒有這一天，改在月底記帳。{currency!=='TWD'?'固定使用儲存時的匯率。':''}{old?'修改只影響尚未建立的紀錄；不會改動歷史紀錄。':'若開始日期在過去，儲存後會補建至今天的到期紀錄。'}</p>}<div className="form-footer">{old&&!rule&&<button type="button" className="danger" onClick={()=>{if(confirm('刪除此筆紀錄？固定收支的這次紀錄也不會重新補建。')){try{store.mutate(d=>removeRecord(d,old.id));dirty.current=false;closeModal(true);notify('已刪除紀錄。');}catch(e){setError(e.message);}}}}>刪除紀錄</button>}<button type="button" onClick={()=>closeModal()}>取消</button><button type="submit" className="primary">儲存{rule?'規則':'紀錄'}</button></div></form>;
}
function MonthForm(){const {month,setMonth,closeModal,dirty}=useApp();return <form id="overview-month-form" onSubmit={e=>{e.preventDefault();const v=new FormData(e.currentTarget),y=Number(v.get('year')),m=Number(v.get('month'));if(y<1900||y>2200||m<1||m>12)return;setMonth(`${y}-${String(m).padStart(2,'0')}`);dirty.current=false;closeModal(true);}}><div className="form-grid"><label>年份<select name="year" defaultValue={Number(month.slice(0,4))}>{Array.from({length:301},(_,i)=>1900+i).map(y=><option key={y} value={y}>{y} 年</option>)}</select></label><label>月份<select name="month" defaultValue={Number(month.slice(5))}>{Array.from({length:12},(_,i)=>i+1).map(m=><option key={m} value={m}>{m} 月</option>)}</select></label></div><div className="form-footer"><button type="button" onClick={()=>closeModal()}>取消</button><button type="submit" className="primary">套用月份</button></div></form>;}
function Categories(){
 const {data,store,dirty}=useApp();
 const [error,setError]=useState(''),[icon,setIcon]=useState(''),[name,setName]=useState(''),[editing,setEditing]=useState('');
 const [rename,setRename]=useState(null),[renameError,setRenameError]=useState('');
 const renameInput=useRef(null),renameButton=useRef(null);
 useEffect(()=>{
  if(rename){
   renameInput.current?.focus();
   renameInput.current?.select();
  }else if(renameButton.current){
   renameButton.current.focus();
   renameButton.current=null;
  }
 },[rename]);
 useEffect(()=>{
  // Focus only reveals the input. Keep the actions and any validation message in view too.
  if(rename)renameInput.current?.form?.scrollIntoView({block:'nearest',inline:'nearest'});
 },[rename,renameError]);
 function startRename(c,button){
  setEditing('');
  setError('');
  setRenameError('');
  renameButton.current=button;
  setRename({category:c,wasDirty:dirty.current});
 }
 function finishRename(){
  dirty.current=rename.wasDirty;
  setRename(null);
  setRenameError('');
 }
 function saveRename(e){
  e.preventDefault();
  try{
   renameCategory(store,rename.category,renameInput.current.value);
   finishRename();
  }catch(err){
   setRenameError(err.message);
   renameInput.current.focus();
  }
 }
 function renameKey(e){
  if(e.nativeEvent.isComposing||e.key!=='Escape')return;
  e.preventDefault();
  e.stopPropagation();
  finishRename();
 }
 function add(e){
  e.preventDefault();
  const form=e.currentTarget;
  try{
   const type=new FormData(form).get('type'),trimmed=name.trim();
   if(!trimmed||trimmed.length>40)throw Error('請輸入 1 至 40 字的分類名稱。');
   if(data.categories.some(c=>c.type===type&&c.name===trimmed))throw Error('已有相同名稱的分類。');
   store.mutate(d=>d.categories.push({id:uid(),name:trimmed,type,archived:false,...(icon?{icon}:{})}));
   dirty.current=false;setName('');setIcon('');form.reset();setError('');
  }catch(err){setError(err.message);}
 }
 function change(c,patch){
  try{
   if(patch.archived&&data.rules.some(r=>r.category===c.id&&r.status!=='ended'))throw Error('請先調整或結束使用此分類的固定規則。');
   store.mutate(d=>{
    const found=d.categories.find(x=>x.id===c.id);
    Object.assign(found,patch);
    if(!found.icon)delete found.icon;
   });
   setEditing('');setError('');
  }catch(err){setError(err.message);}
 }
 return <><form id="category-form" inert={!!rename} onSubmit={add}>
  <div className="form-grid">
   <label>類型<select name="type"><option value="expense">支出</option><option value="income">收入</option></select></label>
   <label>分類名稱<input name="name" maxLength="40" required placeholder="例如：寵物" value={name} onChange={e=>setName(e.target.value)}/></label>
   <CategoryIconPicker category={{name:name.trim()}} value={icon} onChange={v=>{setIcon(v);dirty.current=true;}}/>
  </div>
  <div className="form-footer"><button className="primary" type="submit">新增分類</button></div>
 </form><p className="settings-note">封存分類不影響歷史紀錄。仍用於啟用或暫停規則的分類，需先調整或結束規則才能封存。</p>
 {error&&<p className="error" role="alert">{error}</p>}
 <div className="category-scroll">{data.categories.map(c=><div className="category-manage" key={c.id} inert={!!rename&&rename.category.id!==c.id}>
  <span className="category-with-icon"><CategoryIcon category={c}/><span>{typeName(c.type)} · {c.name}{c.archived?'（封存）':''}</span></span>
  <div hidden={rename?.category.id===c.id}><button aria-expanded={editing===c.id} aria-label={'更換'+c.name+'圖示'} onClick={()=>setEditing(editing===c.id?'':c.id)}>圖示</button>{' '}
  <button type="button" aria-label={'改名，'+typeName(c.type)+'分類'+c.name} onClick={e=>startRename(c,e.currentTarget)}>改名</button>{' '}
  <button onClick={()=>change(c,{archived:!c.archived})}>{c.archived?'恢復':'封存'}</button></div>
  {rename?.category.id===c.id&&<form className="category-rename" onSubmit={saveRename} onKeyDown={renameKey}>
   <label>新的分類名稱
    <input ref={renameInput} name="categoryRename" defaultValue={rename.category.name}
     autoFocus maxLength={40} autoComplete="off" enterKeyHint="done"
     aria-invalid={!!renameError} aria-describedby={renameError?'rename-error':undefined}
     onChange={()=>setRenameError('')}/>
   </label>
   {renameError&&<p id="rename-error" className="error" role="alert">{renameError}</p>}
   <div className="form-footer">
    <button type="button" onClick={finishRename}>取消</button>
    <button type="submit" className="primary">儲存</button>
   </div>
  </form>}
  {editing===c.id&&<CategoryIconPicker category={c} value={c.icon||''} onChange={v=>change(c,{icon:v})} expanded/>}
 </div>)}</div></>;
}
export default function Modal(){const {modal,closeModal,dirty}=useApp(),ref=useRef(null);useEffect(()=>{if(modal){if(!ref.current.open){ref.current.showModal();ref.current.querySelector('input[name="amount"]')?.focus();}}else if(ref.current.open)ref.current.close();},[modal]);const title=!modal?'':modal.kind==='terms'?'額度與結帳日':modal.kind==='bill'?'本期卡費':modal.kind==='account'?((modal.id?'編輯':'新增')+(modal.type==='credit'?'信用卡':'帳戶')):modal.kind==='transfer'?(modal.id?'編輯':'')+(modal.repay?'信用卡還款':'帳戶轉帳'):modal.kind==='month'?'選擇年份與月份':modal.kind==='categories'?'分類管理':!modal.id?'記一筆':`${modal.id?'編輯':'新增'}${modal.rule?'固定':''}${typeName(modal.type)}`;return <dialog id="modal" ref={ref} aria-label={title||undefined} onCancel={e=>{e.preventDefault();closeModal();}} onChange={()=>{dirty.current=true;}} onInput={()=>{dirty.current=true;}}><div id="modal-body">{modal&&<><div className="dialog-title"><h2>{title}</h2><button className="close" onClick={()=>closeModal()} aria-label="關閉視窗">×</button></div>{['terms','bill'].includes(modal.kind)?<CardEditor key={modal.key} spec={modal}/>:modal.kind==='account'?<AccountForm key={modal.key} spec={modal}/>:modal.kind==='transfer'?<TransferForm key={modal.key} spec={modal}/>:modal.kind==='entry'?<EntryForm key={modal.key} spec={modal}/>:modal.kind==='month'?<MonthForm key={modal.key}/>:<Categories key={modal.key}/>}</>}</div></dialog>;}
