import FxSettings from './FxSettings.jsx';
import {accountsOf} from './accounts.js';
import {LineIcon} from './CategoryIcon.jsx';
import {useRef,useState,useSyncExternalStore} from 'react';
import DrivePanel from './DrivePanel.jsx';
import {useApp} from './context.jsx';
import {today,validate,csv,accountLabel} from './core.js';
import {transferCsv,transfersOf} from './accounts.js';
import {channel,staging,backupPayload,readPayload,filePrefix} from './channel.js';
import {RELEASE} from './update.js';
import {Heading} from './components.jsx';
export function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function Group({title,children}){
 return <section className="settings-group"><h2>{title}</h2><div className="card">{children}</div></section>;
}
function Row({label,path,caption,action,children,initial=false,disabled=false}){
 const [expanded,setExpanded]=useState(initial);
 return <div className="settings-row">
  <button type="button" className="setting-item" disabled={disabled} aria-expanded={action?undefined:expanded}
   onClick={action||(()=>setExpanded(!expanded))}>
   <LineIcon path={path} size={20}/><span>{label}</span>{caption&&<small>{caption}</small>}
   <LineIcon path={action?'M9 5l7 7-7 7':'M5 9l7 7 7-7'} reverse={expanded} size={16}/>
  </button>
  {expanded&&<div className="setting-content">{children}</div>}
 </div>;
}
const emptySubscribe=()=>()=>{},emptySnapshot=()=>null;
export default function Settings(){const {data,demo,error,raw,store,drive,journal,setPage,notify,preferences,setPreference,openModal,toggleDemo,updateBusy,updateStatus,updateApp}=useApp(),fileRef=useRef(null);async function restore(e){const input=e.currentTarget,file=input.files[0];if(!file)return;try{if(file.size>20000000)throw Error('備份檔案過大，請選擇 20 MB 以下的檔案。');const next=validate(readPayload(JSON.parse(await file.text())));if(next.records.some(r=>r.date>today()))throw Error('備份包含未來的實際收支，請確認日期。');if(!confirm(`此備份有 ${next.records.length} 筆紀錄、${next.rules.length} 個固定規則、${next.accounts?.length||0} 個已存帳戶、${transfersOf(next).length} 筆轉帳與還款。還原將取代${demo?'示範':'目前'}帳本，建議先下載現有備份。確定還原？`))return;drive?.localImport();store.restore(next);store.sync();notify('備份已還原。');}catch(err){journal.error('restore',err);notify(err.message||'無法讀取備份。');}finally{input.value='';}}
 const cloud=useSyncExternalStore(drive?.subscribe||emptySubscribe,drive?.getSnapshot||emptySnapshot);
 const accounts=accountsOf(data).filter(a=>!a.archived);
 const current=accounts.find(a=>a.id===preferences.account);
 return <><Heading title="設定"/>
 {staging&&<aside className="stage-notice"><strong>這裡是測試帳本</strong>試記、修改或刪除都只影響測試版。雲端同步已停用，請用範例資料測試。</aside>}
 <div className="settings-layout">
  <Group title="帳本資料">
   <Row label="備份與還原" initial={!!error} path="M4 5h16v15H4zM8 5V3h8v2M12 9v7m-3-3 3 3 3-3">
    <p className="settings-note">{staging?'只接受測試版的備份。測試帳目不會隨版本發布移到正式版。':'帳本保存在此瀏覽器。更換裝置或清除瀏覽器前，請先下載備份或確認雲端同步成功。'}</p>
    <fieldset className="settings-actions" disabled={updateBusy}>
     {error&&<button onClick={()=>download(raw||'',filePrefix+'-原始資料.txt','text/plain')}>下載未處理原始資料</button>}
     <button onClick={()=>{download(JSON.stringify(backupPayload(data),null,2),filePrefix+(demo?'-示範':'')+'-備份-'+today()+'.json','application/json');journal.action('backup');notify('已準備下載完整備份。');}}>下載完整備份（含固定規則）</button>
     <button onClick={()=>fileRef.current.click()}>從備份還原</button>
    </fieldset>
    <input ref={fileRef} type="file" id="restore-file" accept="application/json,.json" hidden onChange={restore}/>
   </Row>
   {cloud?<Row label="Google Drive 同步" caption={demo?'範例停用':cloud.busy?'處理中':cloud.conflict?'待確認':cloud.automatic?'自動同步':cloud.account?'已連動':'未連動'}
    path="M7 18H6a4.5 4.5 0 0 1-.4-9A6.5 6.5 0 0 1 18 8a5 5 0 0 1 0 10h-1M12 21V11m-4 4 4-4 4 4">
    <DrivePanel cloud={cloud}/>
   </Row>:<Row label="Google Drive 同步" caption="測試版停用" disabled path="M7 18H6a4.5 4.5 0 0 1-.4-9A6.5 6.5 0 0 1 18 8a5 5 0 0 1 0 10h-1M4 4l16 16"/>}
   <Row label="匯出資料" caption="CSV" path="M4 13v7h16v-7M12 16V3m-5 5 5-5 5 5">
    <fieldset className="settings-actions" disabled={updateBusy}>
     <button onClick={()=>{download(csv(data),filePrefix+(demo?'-示範':'')+'-收支-'+today()+'.csv','text/csv;charset=utf-8');journal.action('export');}}>匯出全部收支 CSV</button>
     <button onClick={()=>{download(transferCsv(data),filePrefix+(demo?'-示範':'')+'-轉帳與還款-'+today()+'.csv','text/csv;charset=utf-8');journal.action('export');}}>匯出轉帳與還款 CSV</button>
    </fieldset>
   </Row>
  </Group>
  <Group title="記帳偏好">
   <Row label="分類管理" action={()=>openModal({kind:'categories'})} disabled={updateBusy} path="M3 3h8l10 10-8 8L3 11ZM7 7h.1"/>
   <Row label="預設帳戶" caption={current?accountLabel(current):'自動選擇'} path="M3 6h18v14H3zM3 6l15-3v3M21 11h-6v4h6">
    <select aria-label="預設帳戶" value={current?.id||''} onChange={e=>setPreference({account:e.target.value})}>
     <option value="">自動選擇</option>{accounts.map(a=><option key={a.id} value={a.id}>{accountLabel(a)}</option>)}
    </select>
   </Row>
   <Row label="金額顯示" caption={preferences.compact?'縮寫':'完整金額'} path="M12 2v20m5-15c-1-4-10-4-10 1s10 3 10 8-9 5-10 1">
    <select aria-label="金額顯示" value={preferences.compact?'short':'full'} onChange={e=>setPreference({compact:e.target.value==='short'})}>
     <option value="full">完整金額（$43,750）</option><option value="short">縮寫（$43.75K）</option>
    </select>
   </Row>
  </Group>
  <Group title="工具與版本">
   <Row label="使用紀錄" caption={demo?'範例停用':'操作、錯誤與異動'} action={()=>setPage('activity')} disabled={demo||updateBusy} path="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2"/>
   <Row label="幣別換算" path="M3 8h17l-4-4M21 16H4l4 4"><FxSettings/></Row>
   <Row label={demo?'結束示範模式':'查看範例帳本'} path="M5 3h14v18H5zM9 8h6M9 12h6M9 16h4" action={toggleDemo} disabled={updateBusy}/>
   <Row label="版本更新" caption={channel.label+' v'+RELEASE.version} path="M4 11a8 8 0 1 1 2 7M4 4v7h7" initial={updateStatus.startsWith('已完成更新')||updateStatus.startsWith('新版仍在')}>
    <p className="settings-note">{RELEASE.date} · 第 {RELEASE.build} 版建置。只會檢查{channel.label}的更新。</p>
    <button className="primary update-button" onClick={updateApp} disabled={updateBusy} aria-busy={updateBusy}>{updateBusy?'正在檢查與更新…':'檢查並更新'}</button>
    <p className="settings-note" role="status">{updateStatus}</p>
    {!staging&&<div className="try-staging"><p className="settings-note">想先試用新功能？測試版有獨立帳本，不會同步正式資料。</p><a href={channel.other}>開啟測試版</a></div>}
   </Row>
  </Group>
 </div>
 </>;
}
