import test from 'node:test';
import assert from 'node:assert/strict';
import {createDriveApi} from '../src/drive-api.js';

const raw=JSON.stringify({name:'薪資',amount:'1234567890123456789012345'});
const snapshot={ownedByMe:true,shared:false,trashed:false,appProperties:{pocketa:'snapshot-v1'},
 name:'Pocketa.json',id:'file_1',parents:['folder-1'],mimeType:'application/json',
 createdTime:'2026-12-20T03:04:00.000Z',size:String(new Blob([raw]).size)};
const folder={...snapshot,name:'Pocketa',mimeType:'application/vnd.google-apps.folder',id:'folder-1',appProperties:{pocketa:'folder-v1'}};
function fake(...responses){
 const calls=[];
 const api=createDriveApi('test-token',{request:async (url,options)=>{
  calls.push({url:new URL(url),...options});
  const r=responses.shift();
  if(!r)throw Error('unexpected request');
  return r instanceof Response?r:Response.json(r);
 }});
 return {api,calls};
}
test('Drive account and paged backup list use private file scope with no credentials in URLs',async()=>{
 const {api,calls}=fake({user:{permissionId:'123',emailAddress:'user@example.org'}},
  {files:[snapshot,{...snapshot,shared:true},{...snapshot,appProperties:{}},{...snapshot,ownedByMe:false},
   {...snapshot,trashed:true},folder],nextPageToken:'page-two'},
  {files:[{...snapshot,id:'file_2',createdTime:'2026-12-21T01:00:00Z'}]});
 assert.deepEqual(await api.identity(),{id:'123',email:'user@example.org'});
 assert.deepEqual((await api.list()).map(f=>f.id),['file_2','file_1']);
 assert.equal(calls[0].url.searchParams.get('fields'),'user(permissionId,emailAddress)');
 assert.match(calls[1].url.searchParams.get('q'),/appProperties.*pocketa.*snapshot-v1/);
 assert.equal(calls[2].url.searchParams.get('pageToken'),'page-two');
 for(const call of calls){
  assert.equal(call.url.origin,'https://www.googleapis.com');
  assert.ok(!call.url.href.includes('test-token'));
  assert.equal(call.headers.Authorization,'Bearer test-token');
  assert.equal(call.cache,'no-store');
  assert.equal(call.credentials,'omit');
  assert.equal(call.redirect,'error');
 }
});
test('Each backup creates an independent UTF-8 file and ignores shared and unmarked folders',async()=>{
 const {api,calls}=fake({files:[{...folder,id:'shared',shared:true},{...folder,id:'lookalike',appProperties:{}}]},
  folder,snapshot,{files:[folder]},{...snapshot,id:'file_2'});
 assert.equal((await api.upload(raw)).id,snapshot.id);
 assert.equal((await api.upload(raw)).id,'file_2');
 assert.deepEqual(calls.map(c=>c.method),['GET','POST','POST','GET','POST']);
 assert.deepEqual(JSON.parse(calls[1].body),{name:folder.name,mimeType:folder.mimeType,appProperties:folder.appProperties});
 for(const call of [calls[2],calls[4]]){
  assert.equal(call.url.pathname,'/upload/drive/v3/files');
  assert.equal(call.url.searchParams.get('uploadType'),'multipart');
  const boundary=call.headers['Content-Type'].split('boundary=')[1];
  const parts=call.body.split('--'+boundary);
  assert.equal(parts.length,4);
  const info=JSON.parse(parts[1].split('\r\n\r\n')[1]);
  assert.deepEqual(info.parents,[folder.id]);
  assert.deepEqual(info.appProperties,snapshot.appProperties);
  assert.match(info.name,/^Pocketa-[\dTZ.\-]+\.json$/);
  assert.equal(parts[2].split('\r\n\r\n')[1],raw+'\r\n');
 }
});
test('Drive verifies ownership, app marker and byte length before returning a snapshot',async()=>{
 const {api,calls}=fake(snapshot,new Response(raw));
 assert.equal(await api.read(snapshot.id),raw);
 assert.equal(calls[1].url.searchParams.get('alt'),'media');
 await assert.rejects(api.read('../other?alt=media'));
 assert.equal(calls.length,2);
 for(const patch of [{shared:true},{ownedByMe:false},{shared:undefined},{id:'other'},{trashed:true},{appProperties:{}},{size:'20000001'}]){
  const rejected=fake({...snapshot,...patch});
  await assert.rejects(rejected.api.read(snapshot.id));
  assert.equal(rejected.calls.length,1);
 }
 await assert.rejects(fake(snapshot,new Response('{}')).api.read(snapshot.id),/大小不符/);
 await assert.rejects(fake({files:[],incompleteSearch:true}).api.list(),/不完整/);
});
test('Over-limit, uncertain private folder and invalid upload response never report success',async()=>{
 const {api,calls}=fake({files:[]},{...folder,shared:true});
 await assert.rejects(api.upload('x'.repeat(20_000_001)),{status:413});
 assert.equal(calls.length,0);
 await assert.rejects(api.upload(raw),/私人/);
 assert.equal(calls.length,2);
 await assert.rejects(fake({files:[folder]},{...snapshot,size:'1'}).api.upload(raw),/不完整/);
});
test('Large backups use a trusted upload session and reject foreign upload destinations',async()=>{
 const body=JSON.stringify({item:'x'.repeat(5_000_001)});
 const location='https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test';
 const {api,calls}=fake({files:[folder]},new Response(null,{headers:{location}}),{...snapshot,size:String(body.length)});
 await api.upload(body);
 assert.equal(calls[1].url.searchParams.get('uploadType'),'resumable');
 assert.equal(calls[2].url.href,location);
 assert.equal(calls[2].method,'PUT');
 assert.equal(calls[2].body,body);
 const bad=fake({files:[folder]},new Response(null,{headers:{location:'https://example.org/upload'}}));
 await assert.rejects(bad.api.upload(body),/不完整/);
 assert.equal(bad.calls.length,2);
});
test('Drive errors preserve HTTP status and cancellation without exposing response data',async()=>{
 for(const status of [401,403,404,429,500]){
  await assert.rejects(fake(new Response('private detail',{status})).api.list(),err=>err.status===status&&!err.message.includes('private detail'));
 }
 const ctrl=new AbortController();
 const api=createDriveApi('test',{signal:ctrl.signal,request:(_,options)=>new Promise((_,reject)=>{
  options.signal.addEventListener('abort',()=>reject(Error('private detail')));
 })});
 const pending=api.list();ctrl.abort();
 await assert.rejects(pending,/取消/);
 await assert.rejects(api.identity(),/取消/);
});
