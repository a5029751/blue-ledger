import {createDriveApi} from './drive-api.js';
import {isClientId,requestDriveToken,revokeDriveToken} from './drive-auth.js';
import {CLIENT_KEY,GOOGLE_CLIENT_ID} from './drive-config.js';
import {decodeBackup,equal,mergeLedgers,replaceLocal,checkLocal,RECOVERY_KEY} from './drive-ledger.js';
import {validate,today} from './core.js';

const stamp=f=>f?[f.id,f.version,f.md5Checksum,f.createdTime].join(':'):'';
const counts=d=>d.records.length+' 筆收支、'+d.rules.length+' 項固定規則、'+(d.transfers||[]).length+' 筆轉帳與還款';
const disconnected={account:null,files:[],automatic:false,conflict:false,lastSync:0,confirmed:false};
const online=()=>globalThis.navigator?.onLine!==false;
const edited=()=>!!globalThis.document?.querySelector('dialog[open]');
const interrupted='其他裝置已新增版本，請先重新檢查同步。';
// If two devices uploaded at once, the newer file may not include the other one.
function diverged(files,base){
 const byId=new Map(files.map(f=>[f.id,f]));
 let current=files[0];
 const seen=new Set();
 while(current&&current.id!==base.id){
  if(!current.previous)return false;
  if(seen.has(current.id))return true;
  seen.add(current.id);
  current=byId.get(current.previous);
 }
 return !current;
}

// The OAuth token only lives in this tab. Opening or reading a ledger never requires it.
export function createDriveSync(store,storage,{authorize=requestDriveToken,apiFactory=createDriveApi,
 revoke=revokeDriveToken,ask=msg=>globalThis.confirm(msg),isOnline=online,isEditing=edited}={}){
 const get=key=>{try{return storage.getItem(key);}catch{return null;}};
 const configured=GOOGLE_CLIENT_ID||get(CLIENT_KEY)||'';
 let state={...disconnected,clientId:isClientId(configured)?configured:'',busy:false,message:'',recovery:!!get(RECOVERY_KEY)};
 let api,access,controller,baseKey,expiry,queued,epoch=0,writing=false;
 const listeners=new Set();
 function emit(patch){
  state={...state,...patch};
  listeners.forEach(fn=>fn());
 }
 function reset(message=''){
  epoch++;clearTimeout(expiry);clearTimeout(queued);controller?.abort();
  access=api=controller=baseKey=undefined;
  emit({...disconnected,message,busy:false});
 }
 const expired='Google 授權已到期。請重新連動，這段期間的紀錄仍保存在本機。';
 function error(e){
  store.journal?.error('drive',e);
  if(e.status===401)return reset(expired);
  emit({message:e.message||'同步未完成，請稍後重試。'});
 }
 function assertActive(id,expected){
  if(id!==epoch||!access||access.expiresAt<=Date.now())throw Object.assign(Error(expired),{status:401});
  if(isEditing())throw Error('請先關閉編輯中的表單再同步。');
  checkLocal(store,storage,expected);
 }
 async function run(action,allowError=false){
  if(state.busy||!state.account||!access)return;
  const id=epoch,local=store.getSnapshot();
  if(local.demo)return;
  if(local.error&&!allowError)return emit({message:'本機資料異常，請先由有效的備份還原。'});
  if(!isOnline()){store.journal?.error('drive');return emit({message:'目前離線，帳本已保留在本機。連線後可再同步。'});}
  emit({busy:true,message:''});
  const guard=()=>assertActive(id,local);
  try{
   guard();
   await action(local,guard);
  }catch(e){if(id===epoch)error(e);}
  finally{if(id===epoch)emit({busy:false});}
 }
 function configure(value){
  const clientId=value.trim();
  if(GOOGLE_CLIENT_ID||state.account||state.busy)return;
  if(clientId&&!isClientId(clientId))throw Error('請貼上結尾為 .apps.googleusercontent.com 的網頁用戶端 ID。');
  if(clientId)storage.setItem(CLIENT_KEY,clientId);else storage.removeItem(CLIENT_KEY);
  emit({clientId,message:clientId?'已儲存在這台裝置。':'已清除這台裝置的連線設定。'});
 }
 async function connect(){
  if(state.busy||access||store.getSnapshot().demo||!state.clientId)return;
  if(!isOnline()){store.journal?.error('connect');return emit({message:'目前離線，請連上網路後再試。'});}
  const id=++epoch;
  emit({busy:true,message:'請在 Google 視窗選擇帳號並授權。'});
  try{
   const grant=await authorize(state.clientId);
   if(id!==epoch)return;
   controller=new AbortController();
   const client=apiFactory(grant.token,{signal:controller.signal});
   const account=await client.identity();
   if(id!==epoch)return;
   const files=await client.list();
   if(id!==epoch||store.getSnapshot().demo)return;
   access=grant;api=client;
   baseKey='pocketa.drive.base.v1.'+state.clientId+'.'+account.id;
   expiry=setTimeout(()=>reset(expired),Math.max(0,grant.expiresAt-Date.now()));
   expiry.unref?.();
   let lastSync=0;
   try{lastSync=JSON.parse(get(baseKey))?.time||0;}catch{}
   store.journal?.action('connect');
   emit({busy:false,account,files,lastSync,message:'已連動，尚未傳送本機帳目。請確認帳號後再同步。'});
  }catch(e){if(id===epoch){store.journal?.error('connect',e);reset(e.message||'連線失敗，請稍後再試。');}}
 }
 async function disconnect(){
  const token=access?.token;
  reset('已中斷連線。本機帳本和 Google Drive 備份皆已保留。');
  if(!token)return;
  const id=epoch;
  try{await revoke(token);}catch(e){if(id===epoch)emit({message:e.message});}
 }
 function remember(file,message){
  const time=Date.now();
  try{storage.setItem(baseKey,JSON.stringify({id:file.id,stamp:stamp(file),time}));}
  catch{message+=' 無法儲存同步進度，下次請手動確認版本。';}
  store.journal?.action('drive');
  emit({lastSync:time,conflict:false,confirmed:true,message,recovery:!!get(RECOVERY_KEY)});
 }
 function apply(local,data){
  writing=true;
  try{replaceLocal(store,storage,local,data);}
  finally{writing=false;}
 }
 function conflict(message){
  emit({conflict:true,automatic:false,message});
 }
 async function refresh(guard){
  const files=await api.list();
  guard();emit({files});return files;
 }
 async function current(file,guard){
  const data=decodeBackup(await api.read(file.id));
  guard();return data;
 }
 function sync({automatic=false,preferLocal=false}={}){
  if(automatic&&(!state.confirmed||!state.automatic))return;
  return run(async(local,guard)=>{
   const files=await refresh(guard),head=files[0];
   let base,remote,reference;
   try{reference=JSON.parse(get(baseKey));}catch{}
   if(head){
    remote=await current(head,guard);
    if(equal(local.data,remote))return remember(head,'本機和雲端帳本已一致。');
    const previous=files.find(f=>f.id===reference?.id&&stamp(f)===reference.stamp);
    if(previous&&!preferLocal&&diverged(files,previous))
     return conflict('雲端有不同裝置同時建立的版本。請核對備份時間後再決定使用哪一份。');
    if(previous&&!preferLocal)base=previous.id===head.id?remote:await current(previous,guard);
   }
   if(!head&&reference&&!preferLocal)return conflict('找不到上次同步的備份。請確認雲端資料夾是否已被移動、共用或刪除。');
   const result=head&&!preferLocal?mergeLedgers(base,local.data,remote):local.data;
   if(!result)return conflict('本機與雲端有不同的資料，已暫停自動同步。可將本機另存為最新版本，或選擇雲端版本還原。');
   const pull=!equal(result,local.data),push=!equal(result,remote);
   if(!automatic){
    const action=preferLocal?'將本機帳本另存為雲端最新版本。舊備份會保留。':pull&&push?'合併兩端的變更並另存雲端備份。':pull?'套用雲端版本，並保留還原前的本機副本。':'將完整帳本備份到私人 Google Drive，檔案未另加密。';
    if(!ask(state.account.email+'\n'+action+'\n'+counts(result)+'。確定繼續？'))return emit({message:'已取消，帳本未變更。'});
   }
   guard();
   validate(result);
   if(result.records.some(r=>r.date>today()))throw Error('帳本含未來的收支，請先確認日期。');
   const checked=await refresh(guard);
   if(stamp(checked[0])!==stamp(head))return conflict(interrupted);
   let saved=head;
   if(push){
    saved=await api.upload(JSON.stringify(result),head?.id||'root');
    guard();
    const after=await refresh(guard);
    if(stamp(after[0])!==stamp(saved)||stamp(after[1])!==stamp(head))
     return conflict('已送出新備份，雲端清單也有變動。請重新檢查，現有版本均保留。');
   }
   guard();
   if(pull)apply(local,result);
   remember(saved,push&&pull?'已合併變更並備份。':pull?'已將雲端變更同步到本機。':'已備份至 Google Drive。');
  });
 }
 function restore(file){
  return run(async(local,guard)=>{
   const files=await refresh(guard);
   if(!files.some(f=>stamp(f)===stamp(file)))throw Error('這份備份已變更，請重新選擇。');
   const next=await current(file,guard);
   if(!ask('將以 '+new Date(file.createdTime).toLocaleString('zh-TW')+' 的備份取代本機帳本。\n'+counts(next)+'。會先保留一份本機副本，雲端原檔不變。確定還原？'))return emit({message:'已取消還原。'});
   guard();apply(local,next);
   emit({automatic:false});
   if(stamp(files[0])===stamp(file))remember(file,'已還原至本機，自動同步已關閉。');
   else{
    storage.removeItem(baseKey);
    emit({conflict:true,confirmed:false,recovery:!!get(RECOVERY_KEY),lastSync:0,message:'已還原歷史版本。若要將此版本設為最新，請另存為雲端備份。'});
   }
  },true);
 }
 function recover(){
  const local=store.getSnapshot(),raw=get(RECOVERY_KEY);
  if(local.demo||state.busy||!raw)return;
  try{
   const data=decodeBackup(raw);
   if(!ask('回復到上次還原前的本機帳本？\n'+counts(data)+'。目前的本機帳本會保留為副本。'))return;
   apply(local,data);emit({automatic:false,confirmed:false,message:'本機帳本已回復。未修改雲端備份。'});
  }catch(e){error(e);}
 }
 function localImport(){
  if(!state.account)return;
  clearTimeout(queued);
  emit({confirmed:false,automatic:false,message:'本機已匯入備份。請確認內容後再按「立即同步」。'});
 }
 function schedule(){
  clearTimeout(queued);
  if(!state.automatic||!state.account||store.getSnapshot().demo)return;
  queued=setTimeout(()=>{
   if(!state.automatic||!state.account||store.getSnapshot().demo)return;
   if(state.busy||isEditing())return schedule();
   if(globalThis.document?.visibilityState!=='hidden')sync({automatic:true});
  },4000);
  queued.unref?.();
 }
 function toggleAuto(){
  if(!state.account||state.busy||state.conflict||!state.confirmed)return;
  if(!state.automatic&&!ask('在本次連線期間自動同步完整帳本到 '+state.account.email+'？\n本機或雲端的變更會同步到另一端。備份未另加密，關閉頁面或授權過期後停止。'))return;
  emit({automatic:!state.automatic,message:state.automatic?'已關閉自動同步。':'已開啟本次連線自動同步。'});
  schedule();
 }
 function watch(){
  const off=store.subscribe(()=>{
   if(store.getSnapshot().demo)return reset();
   if(!writing)schedule();
  });
  const resume=()=>{if(document.visibilityState==='visible')schedule();};
  window.addEventListener('online',resume);
  document.addEventListener('visibilitychange',resume);
  return ()=>{off();window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);reset();};
 }
 return {subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},getSnapshot:()=>state,
  configure,connect,disconnect,sync,restore,recover,localImport,toggleAuto,watch,
  refresh:()=>run(async(_,guard)=>{await refresh(guard);emit({message:'已更新備份清單。'});},true)};
}
