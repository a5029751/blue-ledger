// A versioned, per-browser opt-in. Never persist an upload queue or reuse old rows.
export const SHARE_KEY='pocketa.share.aggregate-v1';
const ENDPOINT='/api/collect';
export function createReporter(storage,request=fetch){
 const listeners=new Set(),pending=new Set();
 let failed=false;
 function enabled(){
  try{return storage.getItem(SHARE_KEY)==='yes';}catch{return false;}
 }
 function refresh(){
  if(!enabled())for(const controller of pending)controller.abort();
  for(const fn of listeners)fn();
 }
 function setConsent(allow){
  if(allow)storage.setItem(SHARE_KEY,'yes');
  else storage.removeItem(SHARE_KEY);
  failed=false;
  refresh();
 }
 async function send(category,row){
  if(!enabled()||!['actions','errors'].includes(category))return;
  const controller=new AbortController();
  pending.add(controller);
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
   const response=await request(ENDPOINT,{
    method:'POST',mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json'},signal:controller.signal,
    body:JSON.stringify({category,code:row.code,screen:row.page,version:row.version,
     type:category==='errors'?row.type||'':'',consent:'aggregate-v1'})
   });
   failed=response.status!==204;
  }catch{failed=true;}
  finally{pending.delete(controller);clearTimeout(timer);refresh();}
 }
 return {
  enabled,setConsent,send,refresh,
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  status:()=>!enabled()?'off':failed?'failed':'on'
 };
}
