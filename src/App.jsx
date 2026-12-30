import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {channel,staging} from './channel.js';
import {AppContext} from './context.jsx';
import {createLedgerStore,STORAGE_KEY} from './store.js';
import {createDriveSync} from './drive-sync.js';
import {LineIcon} from './CategoryIcon.jsx';
import Accounts from './Accounts.jsx';
import {fullMoney,money as shortMoney} from './amounts.js';
import {today,accountLabel} from './core.js';
import {accountsOf} from './accounts.js';
import {RELEASE,checkRelease,prepareRelease} from './update.js';
import Overview from './Overview.jsx';
import Ledger from './Ledger.jsx';
import Annual from './Annual.jsx';
import Activity from './Activity.jsx';
import Settings from './Settings.jsx';
import Modal from './Modal.jsx';
import FloatingEntry from './FloatingEntry.jsx';
import {tabSwipeHandlers} from './tab-swipe.js';
const tabs=[
 ['overview','M3 3h7v9H3z M14 3h7v5h-7z M3 16h7v5H3z M14 12h7v9h-7z','總覽'],
 ['ledger','M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13','明細'],
 ['accounts','M20 8H4a2 2 0 0 1 0-4h14v4M2 6v12a2 2 0 0 0 2 2h16V8M20 12h-5v4h5','帳戶'],
 ['settings','M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11 M8 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M13 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M6 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0','設定']
];
const screens={overview:Overview,ledger:Ledger,annual:Annual,settings:Settings,accounts:Accounts,rules:Ledger,activity:Activity};
const emptyFilters={type:'',category:'',query:'',account:''};
const prefKey=channel.preferences;
function readPreferences(){
 try{return JSON.parse(localStorage.getItem(prefKey))||{};}catch{return {};}
}
export default function App({journal}){
 const [store]=useState(()=>createLedgerStore(localStorage,journal)),snapshot=useSyncExternalStore(store.subscribe,store.getSnapshot);
 const [drive]=useState(()=>channel.cloud?createDriveSync(store,localStorage):null);
 useEffect(()=>drive?.watch(),[drive]);
 const [page,setPageState]=useState(()=>new URL(location.href).searchParams.has('updated')?'settings':Object.hasOwn(screens,location.hash.slice(1))?location.hash.slice(1):'overview');
 useEffect(()=>journal.visit(page),[journal,page]);
 const [month,setMonthState]=useState(today().slice(0,7));
 const [filters,setFilters]=useState(emptyFilters),[limit,setLimit]=useState(50),[modal,setModal]=useState(null),[toast,setToast]=useState('');
 const [prefs,setPrefs]=useState(readPreferences),[demoPrefs,setDemoPrefs]=useState({});
 const preferences=snapshot.demo?demoPrefs:prefs;
 const money=preferences.compact?shortMoney:fullMoney;
 function setPreference(patch){
  const next={...preferences,...patch};
  if(snapshot.demo){setDemoPrefs(next);return;}
  setPrefs(next);
  try{localStorage.setItem(prefKey,JSON.stringify(next));journal.action('preference');}catch(e){journal.error('preference',e);notify('此瀏覽器無法保存偏好設定，本次使用仍會套用。');}
 }
 const [updateBusy,setUpdateBusy]=useState(false),[updateStatus,setUpdateStatus]=useState(()=>{const target=new URL(location.href).searchParams.get('updated');return target?target===RELEASE.version?`已完成更新，目前版本 v${RELEASE.version}。`:'新版仍在發布中，請稍後再按一次「檢查並更新」。':'按下按鈕後會檢查版本；有新版時自動更新並重新開啟。';});
 const [settingsButton,setSettingsButton]=useState(null);
 const dirty=useRef(false),mainRef=useRef(null),toastTimer=useRef(null),modalCounter=useRef(0),busyRef=useRef(false);
 const notify=useCallback(text=>{setToast(text);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),4500);},[]);
 const sync=useCallback(()=>{try{const n=store.sync();if(n)notify(`已補建 ${n} 筆到期固定收支，請核對實際入扣款。`);}catch(e){notify(e.message);}},[store,notify]);
 useEffect(()=>{sync();const visible=()=>{if(document.visibilityState==='visible'&&!dirty.current)sync();};const storage=e=>{if(e.key!==STORAGE_KEY)return;if(dirty.current){notify('另一個分頁已更新帳本。請先取消表單再重新整理，避免覆蓋。');return;}store.receive(e.newValue);notify('已同步其他分頁的更新。');};const unload=e=>{if(dirty.current){e.preventDefault();e.returnValue='';}};document.addEventListener('visibilitychange',visible);window.addEventListener('storage',storage);window.addEventListener('beforeunload',unload);const timer=setInterval(visible,60000);if(!staging&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(e=>journal.error('worker',e));const clean=new URL(location.href);if(clean.searchParams.has('updated')){clean.searchParams.delete('updated');clean.searchParams.delete('check');history.replaceState(null,'',clean.href);}return()=>{clearInterval(timer);clearTimeout(toastTimer.current);document.removeEventListener('visibilitychange',visible);window.removeEventListener('storage',storage);window.removeEventListener('beforeunload',unload);};},[store,sync,notify]);
 function setPage(p){if(busyRef.current){notify('正在檢查更新，請稍候。');return;}setPageState(p);history.replaceState(null,'','#'+p);mainRef.current?.scrollTo({top:0,behavior:'instant'});}
 function setMonth(m){if(month!==m)journal.action('month');setMonthState(m);setLimit(50);}
 function openModal(spec){
  if(spec.kind!=='month')journal.action(spec.kind==='categories'?'manage':spec.rule?'rule':spec.kind);
  dirty.current=false;setModal({...spec,key:++modalCounter.current});}
 function closeModal(force=false){if(!force&&dirty.current&&!confirm('尚未儲存，確定放棄這次修改？'))return;dirty.current=false;setModal(null);}
 function openEntry(type,rule=false,id=''){openModal({kind:'entry',type,rule,id});}
 function mutate(fn){try{store.mutate(fn);return true;}catch(e){notify(e.message);return false;}}
 function showRecords(patch={}){setFilters({...emptyFilters,...patch});setLimit(50);setPage('ledger');}
 function showRules(){setPage('rules');}
 function toggleDemo(){
  store.toggleDemo();setDemoPrefs({});setMonth(today().slice(0,7));setFilters(emptyFilters);setPage('overview');
 }
 async function updateApp(){if(busyRef.current)return;if(snapshot.demo){setUpdateStatus('請先結束示範模式再更新，避免遺失尚未匯出的示範內容。');return;}journal.action('update');busyRef.current=true;setUpdateBusy(true);setUpdateStatus('正在連線檢查最新版本…');try{const latest=await checkRelease(location.href);if(!latest.available){setUpdateStatus(`目前已是最新版本 v${RELEASE.version}。`);return;}setUpdateStatus(`找到 v${latest.version}，正在準備更新…`);const target=await prepareRelease(location.href,latest);if(!staging&&'serviceWorker' in navigator){const r=await navigator.serviceWorker.getRegistration();if(r&&r.scope===new URL('./',location.href).href)await Promise.race([r.update(),new Promise((_,reject)=>setTimeout(()=>reject(Error('更新連線逾時，請稍後再試。')),15000))]);}if(dirty.current||modal)throw Error('請先儲存或關閉表單，再按一次更新。');target.hash='settings';target.searchParams.set('updated',latest.version);location.replace(target.href);}catch(e){journal.error('update',e);setUpdateStatus(e.name==='AbortError'?'連線逾時，請確認網路後再試。':e instanceof TypeError?'無法連線，請確認網路後再試。':e.message);}finally{busyRef.current=false;setUpdateBusy(false);}}
 const accountNames=new Map(accountsOf(snapshot.data).map(a=>[a.id,accountLabel(a)]));
 useEffect(()=>{
  setFilters(f=>f.account&&f.account!=='unassigned'&&!accountsOf(snapshot.data).some(a=>a.id===f.account)?{...f,account:''}:f);
 },[snapshot.data]);
 const value={...snapshot,journal,accountName:id=>accountNames.get(id)||'未指定帳戶',store,drive,page,setPage,month,setMonth,
  filters,setFilters,limit,setLimit,modal,dirty,openModal,closeModal,openEntry,notify,mutate,showRecords,showRules,
  money,preferences,setPreference,toggleDemo,updateBusy,updateStatus,updateApp,categoryName:id=>snapshot.data.categories.find(c=>c.id===id)?.name||'未分類'};
 const Screen=screens[page];
 const active=page==='annual'?'overview':page==='rules'?'ledger':page==='activity'?'settings':page;
 function navigate(id){
  if(id==='ledger')showRecords();
  else setPage(id);
 }
 const gesture=useRef(null);
 const swipe=tabSwipeHandlers(gesture,{page,disabled:!!modal||updateBusy,onStep:step=>{
  const next=tabs[tabs.findIndex(([id])=>id===active)+step];
  if(next)navigate(next[0]);
 }});
 return <AppContext.Provider value={value}>
  <div className="ambient" aria-hidden="true"/>
  <header className={staging?'topbar staging':'topbar'}>
   <a href="#overview" className="brand" aria-label="Pocketa 首頁" onClick={e=>{e.preventDefault();setPage('overview');}}>
    <span className="brand-icon" aria-hidden="true">≋</span>Pocketa{staging&&<span className="stage-badge">測試版</span>}
   </a>
   {snapshot.demo?<button className="demo-exit" onClick={toggleDemo}>{staging?'結束示範':'範例帳本 · 返回我的帳本'}</button>:staging?<a className="back-live" href={channel.other}>回正式版</a>:<span className="local-label"><i/>資料保存在此裝置</span>}
  </header>
  <div className="app-body">
   <main id="app" ref={mainRef} {...swipe}>
    {snapshot.error&&<div className="storage-warning">{snapshot.error} <button onClick={()=>setPage('settings')}>資料救援與還原</button></div>}
    <Screen key={page}/>
   </main>
   <FloatingEntry settingsButton={settingsButton} disabled={updateBusy}
    position={preferences.entryPosition} onMove={entryPosition=>setPreference({entryPosition})}
    onOpen={()=>openEntry('expense')}/>
  </div>
  <nav className="bottom-bar" aria-label="主要功能" {...swipe}>
   {tabs.map(([id,path,label])=><button type="button" key={id} data-page={id} onClick={()=>navigate(id)}
     disabled={updateBusy} ref={id==='settings'?setSettingsButton:null} aria-current={active===id?'page':undefined}>
    <span><LineIcon path={path} size={20}/></span>{label}
   </button>)}
  </nav>
  <div id="toast" className={toast?'visible':''} role="status" aria-live="polite">{toast}</div>
  <Modal/>
 </AppContext.Provider>;
}
