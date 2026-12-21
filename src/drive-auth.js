const DRIVE_FILE='https://www.googleapis.com/auth/drive.file';
const oauth=()=>globalThis.google?.accounts?.oauth2;
let loading;

export function isClientId(value){
 return typeof value==='string'&&/^\d+(?:-[a-zA-Z0-9_-]+)?\.apps\.googleusercontent\.com$/.test(value);
}

// Do not contact Google until the user opts in to Drive.
export async function prepareGoogle(){
 if(oauth()?.initTokenClient)return;
 if(loading)return loading;
 loading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const timer=setTimeout(fail,15000);
  function finish(){
   clearTimeout(timer);
   script.onload=script.onerror=null;
  }
  function fail(){
   finish();
   script.remove();
   reject(Error('無法載入 Google 登入服務，請確認網路後重試。本機記帳仍可使用。'));
  }
  script.src='https://accounts.google.com/gsi/client';
  script.async=true;
  script.onload=()=>{if(!oauth()?.initTokenClient)return fail();finish();resolve();};
  script.onerror=fail;
  document.head.appendChild(script);
 }).finally(()=>{loading=undefined;});
 return loading;
}

function loginError(code){
 switch(code){
  case 'popup_closed':return '已取消 Google 登入。';
  case 'popup_failed_to_open':return '無法開啟 Google 登入視窗，請允許彈出式視窗後重試。';
  case 'access_denied':return '未授權 Google 雲端硬碟，仍可使用本機帳本。';
  case 'invalid_client':
  case 'origin_mismatch':
  case 'unauthorized_client':return '請確認 Google 用戶端 ID 和授權網站來源設定。';
  default:return 'Google 登入未完成，請稍後重試。';
 }
}

// Call from the button's click handler. Awaiting the script here can block the popup.
export function requestDriveToken(clientId){
 return new Promise((resolve,reject)=>{
  if(!isClientId(clientId))return reject(Error('請先設定有效的 Google 網頁用戶端 ID。'));
  if(!oauth()?.initTokenClient)return reject(Error('請先載入 Google 登入服務。'));
  const timer=setTimeout(()=>reject(Error('Google 登入逾時，請重新登入。')),180000);
  function fail(code){clearTimeout(timer);reject(Error(loginError(code)));}
  try{
   oauth().initTokenClient({
    client_id:clientId,scope:DRIVE_FILE,include_granted_scopes:false,prompt:'select_account',
    error_callback:err=>fail(err?.type),
    callback:response=>{
     clearTimeout(timer);
     if(response?.error)return fail(response.error);
     const token=response?.access_token,seconds=Number(response?.expires_in);
     if(typeof token!=='string'||!token.trim()||!Number.isFinite(seconds)||seconds<=0)return fail();
     if(!String(response.scope||'').split(/\s+/).includes(DRIVE_FILE))return fail('access_denied');
     resolve({token,expiresAt:Date.now()+seconds*1000});
    }
   }).requestAccessToken();
  }catch{fail();}
 });
}

export function revokeDriveToken(token){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(fail,15000);
  function fail(){
   clearTimeout(timer);
   reject(Error('無法確認 Google 授權是否已撤銷，請到 Google 帳戶的第三方連結移除 Pocketa。'));
  }
  if(!token||!oauth()?.revoke)return fail();
  try{
   oauth().revoke(token,result=>{
    if(!result?.successful)return fail();
    clearTimeout(timer);
    resolve();
   });
  }catch{fail();}
 });
}
