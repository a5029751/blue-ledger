export const RELEASE={version:'2.8.5',build:45,date:'2026-12-30'};
// Only a consistency check. The private host authorizes requests before
// delivering any HTML, script or asset. The retired Pages path fails closed.
export function channelFor(base){
 const {hostname,pathname,protocol}=new URL(base);
 const local=['localhost','127.0.0.1','[::1]'].includes(hostname);
 if(pathname.split('/').includes('staging'))
  return local && ['/staging/','/staging/index.html'].includes(pathname)?'staging':null;
 if(hostname.endsWith('.chatgpt.site'))
  return protocol==='https:' && ['/','/index.html'].includes(pathname)?'staging':null;
 return 'production';
}
export async function checkRelease(base,request=fetch){
 const url=new URL('./version.json',base);url.searchParams.set('check',Date.now());
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await request(url,{cache:'no-store',signal:controller.signal});
  if(!response.ok)throw Error('目前無法取得版本資訊，請稍後再試。');
  const latest=await response.json();
  if(!latest||!Number.isSafeInteger(latest.build)||latest.build<1||!/^\d+\.\d+\.\d+$/.test(latest.version))throw Error('版本資訊不完整，請稍後再試。');
  if((latest.channel??'production')!==channelFor(base))throw Error('版本來源不符，已停止更新。');
  return {...latest,available:latest.build>RELEASE.build};
 }finally{clearTimeout(timer);}
}
export async function prepareRelease(base,latest,request=fetch){
 const url=new URL('./index.html',base);url.searchParams.set('release',latest.build);url.searchParams.set('check',Date.now());
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const response=await request(url,{cache:'no-store',signal:controller.signal});
  if(!response.ok)throw Error('新版下載失敗，請稍後再試。');
  const html=await response.text();
  const marker=html.match(/name="pocketa-channel" content="([^"]+)"/)?.[1];
  if((marker??'production')!==channelFor(base)||(latest.channel&&latest.channel!==channelFor(base)))throw Error('下載的版本來源不符，已停止更新。');
  if(!html.includes(`name="pocketa-build" content="${latest.build}"`))throw Error('新版正在發布中，請稍後再試。');
  return url;
 }finally{clearTimeout(timer);}
}
