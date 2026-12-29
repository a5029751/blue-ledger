import {channelFor} from './update.js';
export function profile(staging){
 return staging
  ? {name:'staging',label:'測試版',ledger:'blue-ledger-staging-v1',preferences:'pocketa.staging.preferences.v1',
     journal:'pocketa.staging.journal.v1',other:'https://a5029751.github.io/blue-ledger/index.html#settings',cloud:false}
  : {name:'production',label:'正式版',ledger:'blue-ledger-v1',preferences:'pocketa.preferences.v1',
     journal:'pocketa.journal.v1',cloud:true};
}
export function matchesChannel(url,channel){
 const path=new URL(url).pathname;
 return (path.endsWith('/')||path.endsWith('/index.html'))&&
   (channel==='production'||channel==='staging')&&channel===channelFor(url);
}
export const declared=typeof document==='undefined'?'production':
 document.querySelector('meta[name="pocketa-channel"]')?.content;
export const staging=declared==='staging';
export const channel=profile(staging);
export const filePrefix=staging?'Pocketa-測試版':'Pocketa';

export function backupPayload(data,test=staging){
 return test?{pocketaStaging:true,ledger:data}:data;
}
export function readPayload(input,test=staging){
 if(test&&input?.pocketaStaging!==true)throw Error('測試版只能還原測試版的備份，請用範例帳本試操作。');
 if(!test&&input?.pocketaStaging)throw Error('這是測試版備份，無法匯入正式帳本。');
 return test?input.ledger:input;
}
