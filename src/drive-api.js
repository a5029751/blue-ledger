// The caller owns the short-lived access token. No token or HTTP response is persisted here.
const DRIVE='https://www.googleapis.com/drive/v3/';
const UPLOAD='https://www.googleapis.com/upload/drive/v3/files';
const JSON_TYPE='application/json', FOLDER_TYPE='application/vnd.google-apps.folder';
const FIELDS='id,name,createdTime,parents,size,mimeType,appProperties,shared,ownedByMe,trashed,version,md5Checksum';
const LIMIT=20_000_000;
const MARKER={folder:'folder-v1',snapshot:'snapshot-v1'};
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id);
const query=values=>new URLSearchParams(values).toString();
const fail=(message,status=0)=>Object.assign(new Error(message),{status});
const invalid=()=>fail('Google Drive 回傳的資料不完整，請重新整理雲端清單。');
const tooLarge=()=>fail('帳本超過 20 MB，請先保留本機備份。',413);
function httpError(status){
 const messages={
  401:'Google 授權已過期，請重新連動 Google Drive。',
  403:'Google Drive 拒絕存取，請確認授權與雲端空間。',
  404:'找不到雲端備份，請重新整理清單。',
  429:'雲端請求過於頻繁，請稍後再試。',
  507:'Google Drive 空間不足，請先清出空間。'
 };
 return fail(messages[status]||'Google Drive 暫時無法完成操作，請稍後再試。',status);
}

// Never trust a folder name, a client-supplied file ID or a shared copy alone.
function isPrivate(file,kind){
 return validId(file?.id)&&file.ownedByMe===true&&file.shared===false&&file.trashed===false&&
  file.appProperties?.pocketa===MARKER[kind]&&file.mimeType===(kind==='folder'?FOLDER_TYPE:JSON_TYPE);
}
function metadata(file){
 const {id,name,createdTime,size,parents,version,md5Checksum}=file;
 if(typeof name!=='string'||!Number.isFinite(Date.parse(createdTime))||!Number.isSafeInteger(Number(size))||Number(size)<1)throw invalid();
 return {id,name,createdTime,size:Number(size),parents,version,md5Checksum,previous:file.appProperties.previous};
}

export function createDriveApi(token,{request=fetch,signal}={}){
 if(typeof token!=='string'||!token.trim())throw httpError(401);
 async function call(url,{method='GET',headers={},body,mode='json'}={}){
  const ctrl=new AbortController(),stop=()=>ctrl.abort();
  if(signal?.aborted)throw fail('雲端操作已取消。');
  signal?.addEventListener('abort',stop,{once:true});
  const timer=setTimeout(stop,body||mode==='text'?60000:20000);
  try{
   const response=await request(url,{method,body,signal:ctrl.signal,headers:{...headers,Authorization:'Bearer '+token},
    credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
   if(!response.ok)throw httpError(response.status);
   if(mode==='location')return response.headers.get('Location');
   if(mode==='text'){
    if(Number(response.headers.get('Content-Length'))>LIMIT)throw tooLarge();
    const value=await response.text();
    if(new Blob([value]).size>LIMIT)throw tooLarge();
    return value;
   }
   return await response.json();
  }catch(error){
   if(signal?.aborted)throw fail('雲端操作已取消。');
   if(ctrl.signal.aborted)throw fail('雲端連線逾時，請重新整理清單後再試。',408);
   if(error instanceof SyntaxError)throw invalid();
   if(Number.isInteger(error.status))throw error;
   throw fail('無法連線至 Google Drive，請檢查網路後再試。');
  }finally{
   clearTimeout(timer);
   signal?.removeEventListener('abort',stop);
  }
 }
 async function identity(){
  const result=await call(DRIVE+'about?'+query({fields:'user(permissionId,emailAddress)'}));
  const {permissionId:id,emailAddress:email}=result?.user||{};
  if(!validId(id)||typeof email!=='string'||!email.includes('@'))throw invalid();
  return {id,email};
 }
 async function find(kind){
  const q=`trashed = false and 'me' in owners and appProperties has { key='pocketa' and value='${MARKER[kind]}' }`;
  const options={q,spaces:'drive',fields:`nextPageToken,incompleteSearch,files(${FIELDS})`,orderBy:'createdTime desc',pageSize:'1000'};
  const matches=[];
  do{
   const page=await call(DRIVE+'files?'+query(options));
   if(!Array.isArray(page?.files)||page.incompleteSearch)throw invalid();
   for(const file of page.files)if(isPrivate(file,kind))matches.push(file);
   if(!page.nextPageToken)break;
   if(page.nextPageToken===options.pageToken)throw invalid();
   options.pageToken=page.nextPageToken;
  }while(true);
  return matches;
 }
 async function list(){
  return (await find('snapshot')).map(metadata).sort((a,b)=>Date.parse(b.createdTime)-Date.parse(a.createdTime));
 }
 async function folder(){
  const [existing]=await find('folder');
  if(existing)return existing.id;
  const created=await call(DRIVE+'files?'+query({fields:FIELDS}),{
   method:'POST',headers:{'Content-Type':JSON_TYPE},
   body:JSON.stringify({name:'Pocketa',mimeType:FOLDER_TYPE,appProperties:{pocketa:MARKER.folder}})
  });
  if(!isPrivate(created,'folder'))throw fail('無法確認雲端資料夾為私人，已停止上傳。');
  return created.id;
 }
 async function upload(content,previous){
  if(typeof content!=='string'||!content.trim())throw fail('找不到要備份的帳本。');
  const bytes=new Blob([content]).size;
  if(bytes>LIMIT)throw tooLarge();
  const parent=await folder();
  const name='Pocketa-'+new Date().toISOString().replace(/:/g,'-')+'.json';
  const appProperties={pocketa:MARKER.snapshot};
  if(previous)appProperties.previous=previous;
  const info=JSON.stringify({name,mimeType:JSON_TYPE,parents:[parent],appProperties});
  let file;
  if(bytes<=5_000_000){
   const boundary='pocketa_'+crypto.randomUUID();
   const body=`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${info}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--\r\n`;
   file=await call(UPLOAD+'?'+query({uploadType:'multipart',fields:FIELDS}),{
    method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body
   });
  }else{
   // Drive specifies a resumable session for backups larger than 5 MB.
   const session=await call(UPLOAD+'?'+query({uploadType:'resumable',fields:FIELDS}),{
    method:'POST',mode:'location',headers:{'Content-Type':JSON_TYPE,'X-Upload-Content-Type':JSON_TYPE,
     'X-Upload-Content-Length':String(bytes)},body:info
   });
   if(!session?.startsWith(UPLOAD+'?'))throw invalid();
   file=await call(session,{method:'PUT',headers:{'Content-Type':JSON_TYPE},body:content});
  }
  if(!isPrivate(file,'snapshot')||!file.parents?.includes(parent)||Number(file.size)!==bytes)throw invalid();
  return metadata(file);
 }
 async function read(id){
  if(!validId(id))throw invalid();
  const url=DRIVE+'files/'+id;
  const meta=await call(url+'?'+query({fields:FIELDS}));
  if(!isPrivate(meta,'snapshot')||meta.id!==id)throw fail('這份檔案不是私人的 Pocketa 備份，已停止讀取。');
  const {size}=metadata(meta);
  if(size>LIMIT)throw tooLarge();
  const raw=await call(url+'?alt=media',{mode:'text'});
  if(new Blob([raw]).size!==size)throw fail('雲端備份大小不符，請重新整理後再試。');
  return raw;
 }
 return {identity,list,upload,read};
}
