import {useEffect,useState} from 'react';
import {useApp} from './context.jsx';
import {prepareGoogle} from './drive-auth.js';
import {GOOGLE_CLIENT_ID} from './drive-config.js';
import './drive.css';

const localDate=value=>new Date(value).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
const guide='https://github.com/a5029751/blue-ledger/blob/main/GOOGLE-DRIVE.md';

function Connect({drive,cloud}){
 const {journal}=useApp();
 const [value,setValue]=useState(cloud.clientId);
 const [ready,setReady]=useState(false),[failure,setFailure]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true;
  setReady(false);setFailure('');
  if(cloud.clientId)prepareGoogle().then(()=>{if(active)setReady(true);},e=>{if(active){journal.error('connect',e);setFailure(e.message);}});
  return ()=>{active=false;};
 },[cloud.clientId,retry]);
 function save(e){
  e.preventDefault();
  try{drive.configure(value);setFailure('');setRetry(v=>v+1);}
  catch(e){setFailure(e.message);}
 }
 return <>
  <p>Google 只用於同步。連動後請先核對帳號，再決定是否上傳完整帳本。</p>
  {cloud.clientId&&<button type="button" className="primary" disabled={cloud.busy||!ready}
   onClick={drive.connect}>{cloud.busy?'連動中…':ready?'連動 Google Drive':failure?'無法載入登入服務':'準備登入服務…'}</button>}
  {failure&&<div role="alert"><p>{failure}</p>
   {cloud.clientId&&<button type="button" onClick={()=>setRetry(v=>v+1)}>重新載入</button>}</div>}
  {!GOOGLE_CLIENT_ID&&<details open={!cloud.clientId} className="drive-config">
   <summary>連線設定</summary>
   <p>網站尚未設定 Google 登入。管理者可先填入 Google 核發的公開用戶端 ID，在這台裝置使用。</p>
   <a href={guide} target="_blank" rel="noopener noreferrer">查看首次設定步驟 ↗</a>
   <form onSubmit={save}>
    <label htmlFor="drive-client-id">網頁用戶端 ID</label>
    <input id="drive-client-id" autoComplete="off" spellCheck={false} value={value} inputMode="url"
      placeholder="…apps.googleusercontent.com" onChange={e=>setValue(e.target.value)} disabled={cloud.busy}/>
    <small>請勿填入密碼、驗證碼或用戶端密鑰。</small>
    <button disabled={cloud.busy||(!cloud.clientId&&!value.trim())} type="submit">
     {cloud.clientId&&!value.trim()?'清除連線設定':'儲存連線設定'}</button>
   </form>
  </details>}
 </>;
}

export default function DrivePanel({cloud}){
 const {drive,demo,error,updateBusy}=useApp();
 const [choice,setChoice]=useState('');
 const {account,busy,files,lastSync,automatic,conflict,message}=cloud;
 const selected=files.find(f=>f.id===choice)||files[0];
 if(demo)return <p className="settings-note">範例帳本不會連接 Google Drive。請先返回自己的帳本。</p>;
 return <fieldset className="drive-panel" disabled={updateBusy}>
  <p className="drive-notice">帳本一律先存本機，不登入或離線也能記帳。</p>
  {account?<><div className="drive-account"><strong>{account.email}</strong>
   <p>上次同步　{lastSync?localDate(lastSync):'這台裝置尚未同步'}</p></div>
   <p>完整帳本會以未另加密的 JSON 存入私人「Pocketa」資料夾。每次有變更時另存新檔，請勿共用資料夾。</p>
   <button type="button" className="primary" onClick={()=>drive.sync()} disabled={busy||!!error}>{busy?'處理中…':'立即同步'}</button>
   {conflict&&<button type="button" disabled={busy||!!error} onClick={()=>drive.sync({preferLocal:true})}>將本機另存為雲端最新版本</button>}
   <label className="drive-switch">
    <input type="checkbox" checked={automatic} disabled={!cloud.confirmed||busy||conflict||!!error} onChange={drive.toggleAuto}/>
    本次連線自動同步
   </label>
   <small>{cloud.confirmed?'開啟後，記帳或回到前景時同步。關閉網頁或授權到期後需重新連動。':'請先完成一次同步或還原最新版本。'}</small>
  </>:<Connect drive={drive} cloud={cloud}/>}
  {message&&<p className="drive-notice" role="status">{message}</p>}
  {account&&<>
   <div className="drive-history">
    <label htmlFor="drive-file">雲端備份（{files.length}）</label>
    <button className="text-button" type="button" disabled={busy} onClick={drive.refresh}>更新清單</button>
   </div>
   {selected?<><select id="drive-file" disabled={busy} value={selected.id} onChange={e=>setChoice(e.target.value)}>
    {files.map((file,i)=><option key={file.id} value={file.id}>{i===0?'最新 · ':''}{localDate(file.createdTime)} · {Math.ceil(file.size/1024)} KB</option>)}
   </select>
   <button type="button" disabled={busy} onClick={()=>drive.restore(selected)}>從雲端還原</button>
   <small>還原前會先保留一份本機副本。還原會取代目前帳本。</small></>:<p>此帳號尚無可用的私人備份。</p>}
   <button type="button" onClick={drive.disconnect}>解除連動</button>
  </>}
  {cloud.recovery&&<button type="button" disabled={busy} onClick={drive.recover}>回復到還原前的本機帳本</button>}
 </fieldset>;
}
