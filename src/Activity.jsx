import {useEffect,useState,useSyncExternalStore} from 'react';
import {Heading} from './components.jsx';
import {useApp} from './context.jsx';
import {download} from './Settings.jsx';
import {filePrefix} from './channel.js';
import {today} from './core.js';
import {actions,errors,groups,pages} from './journal.js';
import {kinds,LIMIT,sources,verbs} from './history.js';
import './activity.css';

const hints={
 actions:'記下開啟的頁面與主要操作，略過搜尋文字和表單內容。',
 errors:'記下錯誤類型、發生頁面與版本，略過原始錯誤訊息。',
 changes:'開啟後會保留收支、固定收支、轉帳、還款和卡費的異動，包含金額、帳戶及刪除前的備註。'
};
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'medium'});
function itemName(row){
 const item=row.after||row.before;
 return item.項目||item.卡片||(item.轉出?item.轉出+' → '+item.轉入:item.分類)||item.類型;
}
function Change({row,select,selected}){
 const {before,after,kind,verb}=row;
 const keys=[...new Set([...Object.keys(before||{}),...Object.keys(after||{})])].filter(k=>before?.[k]||after?.[k]);
 const compare=before&&after;
 return <details className="change-row">
  <summary>
   <span className="log-line"><strong>{itemName(row)}</strong>
    <b>{compare&&before.金額!==after.金額?before.金額+' → ':''}{(after||before).金額}</b>
   </span>
   <span className="log-meta">{clock.format(row.at)} · {verbs[verb]}{kinds[kind]} · {sources[row.source]}</span>
  </summary>
  <table>
   <thead><tr><th scope="col">欄位</th>{before&&<th scope="col">{compare?'修改前':'刪除前'}</th>}{after&&<th scope="col">{compare?'修改後':'新增內容'}</th>}</tr></thead>
   <tbody>{keys.map(k=><tr key={k} className={compare&&before[k]!==after[k]?'different':''}>
    <th scope="row">{k}</th>{before&&<td>{before[k]||'—'}</td>}{after&&<td>{after[k]||'—'}</td>}
   </tr>)}</tbody>
  </table>
  {!selected&&<button className="text-button" onClick={()=>select(row)}>只看這一筆的歷史</button>}
 </details>;
}
function Diagnostic({row,labels}){
 return <div className="diagnostic-row">
  <strong>{labels[row.code]}</strong>
  <span className="log-meta">{clock.format(row.at)} · {pages[row.page]} · v{row.version}</span>
  {(row.type||row.line)&&<span className="log-meta">{row.type}{row.line?' · 第 '+row.line+' 行':''}{row.column?'，第 '+row.column+' 欄':''}</span>}
 </div>;
}
function LogPanel({tab}){
 const {journal,notify}=useApp();
 const [group,setGroup]=useState(null),[failed,setFailed]=useState(false),[busy,setBusy]=useState(false);
 const [query,setQuery]=useState(''),[selected,select]=useState(null),[limit,show]=useState(25);
 useEffect(()=>{
  let current=0;
  function load(key){
   if(key==='failure'){setFailed(true);return;}
   if(key&&key!==tab)return;
   const ticket=++current;
   journal.read(tab).then(result=>{
    if(ticket!==current)return;
    setGroup(result);
    if(!result.enabled||!result.rows.length){select(null);setQuery('');}
   }).catch(()=>{if(ticket===current)setFailed(true);});
  }
  load();
  const stop=journal.subscribe(load),onFocus=()=>load();
  window.addEventListener('focus',onFocus);
  return ()=>{current++;stop();window.removeEventListener('focus',onFocus);};
 },[journal,tab]);
 const history=tab==='changes',labels=tab==='actions'?actions:errors;
 const title=groups[tab];
 async function configure(enabled){
  if(enabled&&history&&!confirm('確定開啟帳目異動？修改或刪除後，原金額、帳戶和備註仍會保留在這個瀏覽器。共用裝置上的其他人也可能看到。'))return;
  if(!enabled&&!confirm('確定'+(enabled===false?'關閉並':'')+'清除所有「'+title+'」紀錄？無法復原，帳本不受影響。'))return;
  setBusy(true);
  try{
   await journal.configure(tab,enabled);
   notify(enabled?'已開啟'+title+'紀錄。':enabled===false?'已關閉並清除紀錄。':'已清除此類紀錄。');
  }catch{notify('設定失敗，請檢查瀏覽器的儲存權限與空間。');}
  finally{setBusy(false);}
 }
 const search=query.trim().toLowerCase();
 const rows=(group?.rows||[]).filter(row=>{
  if(selected)return row.kind===selected.kind&&row.id===selected.id;
  if(!search)return true;
  const parts=history?[verbs[row.verb],kinds[row.kind],sources[row.source],...Object.values(row.before||{}),...Object.values(row.after||{})]:
   [labels[row.code],pages[row.page],row.type,row.version];
  const text=[clock.format(row.at),...parts].join(' ').toLowerCase();
  return text.includes(search)||text.replaceAll(',','').includes(search);
 });
 return <>
  {(failed||journal.hasFailed())&&<p className="storage-warning" role="alert">無法完整讀寫紀錄。請檢查瀏覽器權限及空間，帳本會分開儲存。</p>}
  {!group?!failed&&<p role="status">讀取中…</p>:<>
   <section className="log-controls">
    <div><strong>{title}紀錄</strong><p>{hints[tab]}</p></div>
    <button type="button" role="switch" aria-label={title+'紀錄'} aria-checked={group.enabled} disabled={busy}
     onClick={()=>configure(!group.enabled)}>{group.enabled?'已開啟':'開啟紀錄'}</button>
   </section>
   {group.enabled&&<>
    {group.rows.length>0&&<div className="log-filter">
     {selected?<button className="text-button" onClick={()=>{select(null);show(25);}}>返回全部異動</button>:
      <input type="search" placeholder={history?'搜尋項目、備註或日期':'搜尋內容、頁面或日期'} aria-label={'搜尋'+title+'紀錄'}
       value={query} onChange={e=>{setQuery(e.target.value);show(25);}}/>}
     <span role="status">{rows.length} 筆</span>
    </div>}
    {!rows.length?<p className="log-empty">{search?'找不到符合的紀錄。':tab==='errors'?'目前沒有記錄到錯誤。':history?'下次儲存、修改或刪除帳目後，就能在這裡查看。':'下次切換頁面或操作帳本後，就能在這裡查看。'}</p>:
     <ul className="log-list">{rows.slice(0,limit).map((row,index)=>
      <li key={[row.at,row.kind,row.id,row.code,index].join('-')}>{history?<Change row={row} selected={selected} select={r=>{select({kind:r.kind,id:r.id});show(25);}}/>:<Diagnostic row={row} labels={labels}/>}</li>)}</ul>}
    {rows.length>limit&&<button className="load-more" onClick={()=>show(limit+25)}>顯示更多</button>}
    {!!group.rows.length&&<div className="log-clear"><button className="text-button" disabled={busy} onClick={()=>configure()}>清除全部{title}紀錄</button></div>}
   </>}
  </>}
 </>;
}
function Sharing(){
 const {journal:{reporter},notify}=useApp();
 const status=useSyncExternalStore(reporter.subscribe,reporter.status);
 const enabled=status!=='off';
 function toggle(){
  if(!enabled&&!confirm('同意從現在起，將已開啟的操作與錯誤類型、所在頁面和版本傳給 Pocketa 管理者統計？不傳帳目、輸入文字、身分或歷史紀錄。可隨時停止，已計入的匿名次數無法個別撤回。'))return;
  try{
   reporter.setConsent(!enabled);
   notify(enabled?'已停止分享。':'已同意分享，從下一次操作或錯誤開始。');
  }catch{notify('無法保存分享設定，請檢查瀏覽器的儲存權限。');}
 }
 return <section className="card log-export">
  <div><strong>分享匿名統計給管理者</strong>
   <p>自願參加。只傳新發生的操作與錯誤類型、頁面和版本，依台灣日期統計最近 30 天的次數。帳目、搜尋內容與身分不會傳送。</p>
   <p>可隨時停止。已統計的次數無法個別撤回。傳送失敗不會補傳。</p>
   {status==='failed'&&<p role="status">上次傳送未成功，不影響記帳。</p>}
  </div>
  <button role="switch" aria-checked={enabled} aria-label="分享匿名統計給管理者" onClick={toggle}>{enabled?'停止分享':'同意分享'}</button>
 </section>;
}
export default function Activity(){
 const {journal,setPage,notify}=useApp();
 const [tab,setTab]=useState('actions');
 async function exportReport(){
  try{
   const report=await journal.report();
   if(!report.actions.length&&!report.errors.length){notify('目前沒有可匯出的操作或錯誤紀錄。');return;}
   download(JSON.stringify(report,null,2),filePrefix+'-診斷-'+today()+'.json','application/json');
   notify('已準備診斷檔，分享前可先檢查內容。');
  }catch{notify('無法匯出診斷檔，請檢查瀏覽器的儲存權限。');}
 }
 return <div className="journal">
  <Heading title="使用紀錄" control={<button className="text-button" onClick={()=>setPage('settings')}>返回設定</button>}/>
  <p className="log-intro">本機各保留最近 {LIMIT} 筆，清除網站資料會一併移除。帳本備份和同步不含紀錄，帳目異動只留在這裡。</p>
  {journal.reporter&&<Sharing/>}
  <div className="log-tabs" role="group" aria-label="紀錄類型">
   {Object.entries(groups).map(([key,name])=><button key={key} aria-pressed={key===tab} onClick={()=>setTab(key)}>{name}</button>)}
  </div>
  <section className="card log-card"><LogPanel key={tab} tab={tab}/></section>
  <section className="card log-export">
   <div><strong>回報問題</strong><p>診斷檔含操作、錯誤、時間、頁面和版本，不含帳目異動。檔案下載後由你決定是否分享。</p></div>
   <button onClick={exportReport}>匯出診斷檔</button>
  </section>
 </div>;
}
