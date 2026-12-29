// Workers on nested scopes still share one CacheStorage. Only touch our own
// versioned caches and handle the files within the registering scope.
export function offlineWorker(assets,build,staging){
 const prefix=staging?'pocketa-staging-v':'blue-ledger-v';
 return `const PREFIX=${JSON.stringify(prefix)}, CACHE=PREFIX+${build};
const ASSETS=${JSON.stringify(assets)};
const root=new URL(self.registration.scope);
const own=new Set(ASSETS.map(name=>new URL(name,root).pathname));
self.addEventListener('install',event=>event.waitUntil(
 caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())
));
self.addEventListener('activate',event=>event.waitUntil(
 caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&k.startsWith(PREFIX)&&/^\\d+$/.test(k.slice(PREFIX.length)))
  .map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==root.origin)return;
 if(url.pathname===root.pathname+'version.json'||(own.has(url.pathname)&&url.searchParams.has('check'))){
  event.respondWith(fetch(req,{cache:'no-store'}));return;
 }
 if(!own.has(url.pathname))return;
 const local=new URL(url.pathname,root);
 event.respondWith(fetch(req).then(response=>{
  if(response.ok&&response.type==='basic'&&!response.redirected){
   const copy=response.clone();
   caches.open(CACHE).then(cache=>cache.put(local,copy)).catch(()=>{});
  }
  return response;
 }).catch(async()=>{
  const cache=await caches.open(CACHE);
  return (await cache.match(local))||(req.mode==='navigate'&&await cache.match(new URL('./index.html',root)))||Response.error();
 }));
});
`;
}
