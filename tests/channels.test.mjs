import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {matchesChannel,backupPayload,readPayload,profile} from '../src/channel.js';
import {RELEASE,checkRelease,prepareRelease} from '../src/update.js';
import {offlineWorker} from '../scripts/offline.mjs';

const root='https://a5029751.github.io/blue-ledger/', preview='https://preview.example.chatgpt.site/';

test('only the correct entry path and metadata can open a ledger',()=>{
 for(const suffix of ['','index.html','?staging=true#settings','index.html?release=41#staging']){
  assert.ok(matchesChannel(root+suffix,'production'));
  assert.ok(matchesChannel(preview+suffix,'staging'));
  assert.ok(!matchesChannel(preview+suffix,'production'));
  assert.ok(!matchesChannel(root+suffix,'staging'));
 }
 assert.ok(!matchesChannel(root,undefined));
 assert.equal(profile(false).other,undefined);
 assert.equal(new URL(profile(true).other,preview).href,root+'index.html#settings');
});

test('the retired public test path cannot start either ledger',async()=>{
 for(const channel of ['staging','production',null]){
  for(const path of ['staging/','staging/index.html#settings','staging/?release=41'])
   assert.equal(matchesChannel(root+path,channel),false);
 }
 assert.ok(matchesChannel('http://127.0.0.1:4173/staging/','staging'));
 assert.ok(!matchesChannel('https://somewhere.invalid/staging/','staging'));
 assert.ok(!matchesChannel('https://preview.example.chatgpt.site.invalid/','staging'));
 await assert.rejects(checkRelease(root+'staging/',async()=>({ok:true,json:async()=>({...RELEASE,channel:'staging'})})));
});

test('staging uses a separate ledger, preferences and journal without cloud access',()=>{
 const live=profile(false),stage=profile(true);
 assert.equal(live.ledger,'blue-ledger-v1');
 assert.equal(live.preferences,'pocketa.preferences.v1');
 assert.equal(live.journal,'pocketa.journal.v1');
 assert.ok(live.cloud&&!stage.cloud);
 for(const key of ['ledger','preferences','journal'])assert.notEqual(live[key],stage[key]);
 // Import a clean set of modules in a test page with an existing production ledger.
 execFileSync(process.execPath,['--input-type=module','-e',`
  import assert from 'node:assert/strict';
  globalThis.document={querySelector:()=>({content:'staging'})};
  const {STORAGE_KEY,createLedgerStore}=await import('./src/store.js');
  const {initial}=await import('./src/core.js');
  const saved=JSON.stringify(initial());
  const storage=new Map([['blue-ledger-v1',saved]]);
  const journalStorage=(await import('./src/journal-db.js')).journalDatabase();
  let opened;
  globalThis.indexedDB={open(name){opened=name;throw Error('test');}};
  await assert.rejects(journalStorage('actions'));
  assert.equal(opened,'pocketa.staging.journal.v1');
  const store=createLedgerStore({getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)});
  store.mutate(d=>d.categories[0].name='sample');
  assert.equal(STORAGE_KEY,'blue-ledger-staging-v1');
  assert.equal(storage.get('blue-ledger-v1'),saved);
  assert.equal(JSON.parse(storage.get(STORAGE_KEY)).categories[0].name,'sample');
 `]);
});

test('backup files retain production compatibility and cannot cross channels by mistake',()=>{
 const d={version:6,records:[]},prod=backupPayload(d,false),stage=backupPayload(d,true);
 assert.equal(prod,d);
 assert.equal(readPayload(prod,false),d);
 assert.equal(readPayload(stage,true),d);
 assert.throws(()=>readPayload(prod,true));
 assert.throws(()=>readPayload(stage,false));
});

test('update reads the matching path and refuses mixed channels even with equal build numbers',async()=>{
 const build=RELEASE.build+1;
 const manifest=channel=>({version:'9.9.9',build,channel});
 const reply=channel=>async()=>({ok:true,json:async()=>manifest(channel)});
 const html=channel=>async()=>({ok:true,text:async()=>'<meta name="pocketa-build" content="'+build+'"><meta name="pocketa-channel" content="'+channel+'">'});
 await assert.rejects(checkRelease(root,reply('staging')));
 await assert.rejects(checkRelease(preview,reply('production')));
 const next=await checkRelease(preview+'index.html?release=1#settings',async url=>{
  assert.equal(url.pathname,'/version.json');
  return reply('staging')();
 });
 await assert.rejects(prepareRelease(preview,next,html('production')));
 await assert.rejects(prepareRelease(root,next,html('staging')));
 assert.equal((await prepareRelease(preview,next,html('staging'))).pathname,'/index.html');
});

test('production worker ignores retired and private preview paths',async()=>{
 const scope=root,other=root+'staging/';
 const mine='blue-ledger-v',otherPrefix='pocketa-staging-v';
 const events={},removed=[],opened=[];
 const self={registration:{scope},clients:{claim(){}},addEventListener:(name,handler)=>events[name]=handler};
 const caches={
  keys:async()=>[mine+'43',mine+'41',otherPrefix+'40','foreign-cache'],
  delete:async name=>removed.push(name),
  open:async name=>{opened.push(name);return {match:async url=>url.href};}
 };
 runInNewContext(offlineWorker(['./','./index.html'],43),{self,caches,URL,fetch:async()=>{throw Error('offline');}});
 let task;
 events.activate({waitUntil:p=>{task=p;}});await task;
 assert.deepEqual(removed,[mine+'41']);
 const navigate=url=>{let response;events.fetch({request:{method:'GET',url,mode:'navigate'},respondWith:p=>{response=p;}});return response;};
 assert.equal(navigate(preview+'index.html'),undefined);
 assert.equal(navigate(other+'index.html'),undefined);
 assert.equal(navigate(other+'version.json'),undefined);
 assert.equal(await navigate(scope+'index.html?release=43'),scope+'index.html');
 assert.deepEqual(opened,[mine+'43']);
});
