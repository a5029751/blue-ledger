import test from 'node:test';
import assert from 'node:assert/strict';
import {isClientId,prepareGoogle,requestDriveToken,revokeDriveToken} from '../src/drive-auth.js';

const id='123456789-client.apps.googleusercontent.com';
const scope='https://www.googleapis.com/auth/drive.file';
const response={access_token:'test-token',expires_in:'3600',scope};
function mockGlobal(t,name,value){
 const original=Object.getOwnPropertyDescriptor(globalThis,name);
 Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
 t.after(()=>{if(original)Object.defineProperty(globalThis,name,original);else delete globalThis[name];});
}
function mockGoogle(t,api){
 mockGlobal(t,'google',{accounts:{oauth2:api}});
}

test('only a Google client ID is accepted, not a URL or a secret',async()=>{
 assert.ok(isClientId(id));
 for(const bad of [undefined,'',id+'@example.com','https://'+id,'GOCSPX-example','abcdef.apps.googleusercontent.com']){
  assert.equal(isClientId(bad),false);
  await assert.rejects(requestDriveToken(bad),/用戶端 ID/);
 }
});

test('GIS loads once on opt-in, retries on error, and does not authorize in the background',async t=>{
 const scripts=[];
 mockGlobal(t,'document',{
  createElement:()=>({remove(){this.removed=true;}}),
  head:{appendChild:script=>scripts.push(script)}
 });
 assert.equal(scripts.length,0);
 const requests=[prepareGoogle(),prepareGoogle()];
 assert.equal(scripts.length,1);
 assert.equal(scripts[0].src,'https://accounts.google.com/gsi/client');
 scripts[0].onerror();
 for(const pending of requests)await assert.rejects(pending,/無法載入/);
 assert.ok(scripts[0].removed);
 const retry=prepareGoogle();
 mockGoogle(t,{initTokenClient(){assert.fail('unexpected authorization');}});
 scripts[1].onload();
 await retry;
 await prepareGoogle();
 assert.equal(scripts.length,2);
});

test('click synchronously opens an account picker with drive.file only and returns an in-memory expiry',async t=>{
 let args,opened=false;
 mockGoogle(t,{initTokenClient(config){
  args=config;
  return {requestAccessToken(){opened=true;config.callback(response);}};
 }});
 const before=Date.now();
 const pending=requestDriveToken(id);
 assert.equal(opened,true);
 assert.equal(args.prompt,'select_account');
 assert.equal(args.scope,scope);
 assert.equal(args.include_granted_scopes,false);
 assert.equal(args.client_id,id);
 const {token,expiresAt}=await pending;
 assert.equal(token,response.access_token);
 assert.ok(expiresAt>=before+3600000&&expiresAt<=Date.now()+3600000);
});

test('cancellation, blocked popups, missing Drive consent, invalid tokens and errors leave no valid session',async t=>{
 let send;
 mockGoogle(t,{initTokenClient:config=>({requestAccessToken:()=>send(config)})});
 for(const [trigger,message] of [
  [c=>c.error_callback({type:'popup_closed'}),/取消/],
  [c=>c.error_callback({type:'popup_failed_to_open'}),/彈出式/],
  [c=>c.callback({error:'access_denied'}),/未授權/],
  [c=>c.callback({...response,scope:scope+'.invalid'}),/未授權/],
  [c=>c.callback({...response,expires_in:'0'}),/未完成/],
  [c=>c.callback({...response,access_token:''}),/未完成/],
  [c=>c.callback({error:'invalid_client'}),/用戶端/],
  [()=>{throw Error('sensitive details');},/未完成/]
 ]){
  send=trigger;
  await assert.rejects(requestDriveToken(id),message);
 }
});

test('revocation checks confirmation and reports a safe fallback on failure',async t=>{
 mockGoogle(t,{revoke:(token,reply)=>reply({successful:token===response.access_token})});
 await revokeDriveToken(response.access_token);
 await assert.rejects(revokeDriveToken('invalid'),/Google 帳戶/);
 await assert.rejects(revokeDriveToken(null),/Google 帳戶/);
});
