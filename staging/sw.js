// Retire only the legacy preview worker. Leave ledgers and production caches intact.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
 const root=new URL(self.registration.scope);
 if (!root.pathname.endsWith('/staging/')) return;
 const names=await caches.keys();
 await Promise.all(names.filter(name=>/^pocketa-staging-v\d+$/.test(name)).map(name=>caches.delete(name)));
 await self.registration.unregister();
})()));
