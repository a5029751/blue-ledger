import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,today} from '../src/core.js';
import {createLedgerStore,STORAGE_KEY} from '../src/store.js';
import {createDriveSync} from '../src/drive-sync.js';
import {RECOVERY_KEY,mergeLedgers,decodeBackup} from '../src/drive-ledger.js';

const row=(id,amount=100)=>({id,type:'expense',amount,category:'expense-0',date:today(),name:id,note:'',method:'現金'});
const ledger=(...records)=>({...initial(),records});
function drive(){
 const files=[],contents=new Map();
 return {
  files,contents,
  identity:async()=>({id:'abc',email:'user@example.org'}),
  list:async()=>[...files],
  read:async id=>contents.get(id),
  async upload(raw,previous='root'){
   const id=String(files.length+1);
   const file={id,previous,createdTime:new Date(1700000000000+files.length*1000).toISOString(),version:'1',size:new Blob([raw]).size};
   contents.set(id,raw);files.unshift(file);return file;
  }
 };
}
function device(api,data=ledger(row('a'))){
 const values=new Map([[STORAGE_KEY,JSON.stringify(data)]]);
 const storage={getItem:key=>values.get(key)??null,setItem:(key,val)=>values.set(key,val),removeItem:key=>values.delete(key)};
 const store=createLedgerStore(storage);
 const flags={online:true,consent:true,issued:0,expiry:Date.now()+3600000};
 const sync=createDriveSync(store,storage,{
  authorize:async()=>{flags.issued++;return {token:'secret-test-token',expiresAt:flags.expiry};},
  apiFactory:()=>api,revoke:async()=>{},ask:()=>flags.consent,isOnline:()=>flags.online,isEditing:()=>false
 });
 sync.configure('123-test.apps.googleusercontent.com');
 return {store,sync,flags,values,storage,state:sync.getSnapshot,local:()=>JSON.parse(values.get(STORAGE_KEY))};
}

test('Drive login is optional and does not upload. Manual sync requires consent and skips identical ledgers',async()=>{
 const api=drive(),a=device(api);
 a.store.mutate(d=>d.records.push(row('b')));
 await a.sync.connect();
 a.sync.toggleAuto();
 assert.equal(a.state().automatic,false);
 assert.equal(api.files.length,0);
 a.flags.consent=false;await a.sync.sync();
 assert.equal(api.files.length,0);
 a.flags.consent=true;await a.sync.sync();await a.sync.sync();
 assert.equal(api.files.length,1);
 assert.deepEqual(JSON.parse(await api.read(api.files[0].id)),a.local());
 assert.ok(a.state().confirmed);
 assert.ok(!JSON.stringify([...a.values]).includes('secret-test-token'));
 await a.sync.disconnect();
 assert.equal(a.state().account,null);
 a.store.mutate(d=>d.records.push(row('c')));
 assert.equal(a.local().records.length,3);
 assert.equal(api.files.length,1);
});

test('First contact with different ledgers cannot overwrite either side without an explicit choice',async()=>{
 const api=drive(),a=device(api),b=device(api,ledger(row('b')));
 await a.sync.connect();await a.sync.sync();await b.sync.connect();await b.sync.sync();
 assert.equal(b.state().conflict,true);
 assert.equal(api.files.length,1);
 assert.deepEqual(b.local(),ledger(row('b')));
 b.flags.consent=false;await b.sync.sync({preferLocal:true});
 assert.equal(api.files.length,1);
 b.flags.consent=true;await b.sync.sync({preferLocal:true});
 assert.equal(api.files.length,2);
 assert.deepEqual(JSON.parse(await api.read(api.files[1].id)),a.local());
 assert.deepEqual(JSON.parse(await api.read(api.files[0].id)),b.local());
});

test('Two devices merge different edits and then pull once without producing a redundant backup',async()=>{
 const api=drive(),a=device(api),b=device(api);
 for(const d of [a,b]){await d.sync.connect();await d.sync.sync();}
 a.store.mutate(d=>d.records[0].amount=900);
 b.store.mutate(d=>d.records.push(row('b')));
 await a.sync.sync();await b.sync.sync();
 assert.equal(api.files.length,3);
 assert.deepEqual(b.local(),ledger(row('a',900),row('b')));
 await a.sync.sync();
 assert.deepEqual(a.local(),b.local());
 assert.equal(api.files.length,3);
 assert.deepEqual(JSON.parse(a.values.get(RECOVERY_KEY)),ledger(row('a',900)));
});

test('Automatic sync stops on competing changes to the same record and preserves both versions',async()=>{
 const api=drive(),a=device(api),b=device(api);
 for(const d of [a,b]){await d.sync.connect();await d.sync.sync();}
 b.sync.toggleAuto();assert.equal(b.state().automatic,true);
 a.store.mutate(d=>d.records[0].amount=200);
 b.store.mutate(d=>d.records[0].amount=300);
 await a.sync.sync();await b.sync.sync({automatic:true});
 assert.equal(b.state().conflict,true);
 assert.equal(b.state().automatic,false);
 assert.deepEqual(b.local(),ledger(row('a',300)));
 assert.deepEqual(JSON.parse(await api.read(api.files[0].id)),ledger(row('a',200)));
 assert.equal(api.files.length,2);
});

test('A sibling upload cannot silently displace a previously synchronized version',async()=>{
 const api=drive(),a=device(api);
 await a.sync.connect();await a.sync.sync();
 const base=api.files[0];
 a.store.mutate(d=>d.records.push(row('phone')));await a.sync.sync();
 assert.equal(api.files[0].previous,base.id);
 await api.upload(JSON.stringify(ledger(row('a'),row('desktop'))),base.id);
 await a.sync.sync();
 assert.equal(a.state().conflict,true);
 assert.deepEqual(a.local(),ledger(row('a'),row('phone')));
 assert.equal(api.files.length,3);
});

test('Historical restore and local undo preserve every cloud version and swap the recovery copy',async()=>{
 const api=drive(),a=device(api);
 await a.sync.connect();await a.sync.sync();
 a.store.mutate(d=>d.records.push(row('b')));
 await a.sync.sync();
 const previous=a.local();
 a.flags.consent=false;await a.sync.restore(api.files[1]);
 assert.deepEqual(a.local(),previous);
 a.flags.consent=true;await a.sync.restore(api.files[1]);
 assert.equal(a.state().automatic,false);
 assert.deepEqual(a.local(),ledger(row('a')));
 assert.deepEqual(JSON.parse(a.values.get(RECOVERY_KEY)),previous);
 await a.sync.disconnect();a.sync.recover();
 assert.deepEqual(a.local(),previous);
 assert.deepEqual(JSON.parse(a.values.get(RECOVERY_KEY)),ledger(row('a')));
 assert.equal(api.files.length,2);
});

test('Undo requires another manual sync before auto sync can resume',async()=>{
 const api=drive(),a=device(api);
 const file=await api.upload(JSON.stringify(ledger(row('other'))));
 await a.sync.connect();await a.sync.restore(file);
 a.sync.toggleAuto();assert.equal(a.state().automatic,true);
 a.sync.recover();a.sync.toggleAuto();
 assert.equal(a.state().automatic,false);
 assert.equal(a.state().confirmed,false);
 assert.deepEqual(a.local(),ledger(row('a')));
 assert.equal(api.files.length,1);
});

test('Restoring over a damaged ledger preserves both the last good undo and damaged raw data',async()=>{
 const api=drive(),a=device(api,{broken:true});
 const good=JSON.stringify(ledger(row('good')));
 a.values.set(RECOVERY_KEY,good);
 const file=await api.upload(JSON.stringify(ledger(row('other'))));
 await a.sync.connect();await a.sync.restore(file);
 assert.equal(a.values.get(RECOVERY_KEY),good);
 assert.equal(a.values.get('pocketa.drive.damaged.v1'),JSON.stringify({broken:true}));
 assert.deepEqual(a.local(),ledger(row('other')));
});

test('Offline, demo, and expired sessions cannot transfer data or block local bookkeeping',async()=>{
 const api=drive(),a=device(api);
 a.flags.online=false;await a.sync.connect();
 a.flags.online=true;a.store.toggleDemo();await a.sync.connect();
 assert.equal(a.flags.issued,0);
 a.store.toggleDemo();await a.sync.connect();
 a.store.toggleDemo();await a.sync.sync();a.store.toggleDemo();
 a.flags.online=false;a.store.mutate(d=>d.records.push(row('b')));await a.sync.sync();
 assert.equal(api.files.length,0);
 a.flags.online=true;
 api.list=async()=>{throw Object.assign(Error('expired'),{status:401});};
 await a.sync.sync();
 assert.equal(a.state().account,null);
 assert.deepEqual(a.local(),ledger(row('a'),row('b')));
 assert.equal(api.files.length,0);
});

test('Storage quota and invalid files prevent destructive restores',async()=>{
 const api=drive(),a=device(api);
 const file=await api.upload(JSON.stringify(ledger(row('other'))));
 await a.sync.connect();
 a.storage.setItem=()=>{throw new DOMException('full','QuotaExceededError');};
 await a.sync.restore(file);
 assert.match(a.state().message,/空間不足/);
 assert.deepEqual(a.local(),ledger(row('a')));
 api.contents.set(file.id,'{bad file');
 await a.sync.restore(file);
 assert.match(a.state().message,/驗證/);
 assert.deepEqual(a.store.getSnapshot().data,a.local());
 assert.throws(()=>decodeBackup(JSON.stringify(ledger({...row('future'),date:'2199-01-01'}))),/未來/);
});

test('A new remote version or a concurrent local edit during sync prevents a stale upload',async()=>{
 const api=drive(),a=device(api);
 await a.sync.connect();
 const list=api.list;
 let calls=0;
 api.list=async()=>{if(++calls===2)await api.upload(JSON.stringify(ledger(row('remote'))));return list();};
 await a.sync.sync();
 assert.equal(a.state().conflict,true);
 assert.equal(api.files.length,1);
 api.list=async()=>{a.store.mutate(d=>d.records.push(row('new')));return list();};
 await a.sync.sync({preferLocal:true});
 assert.equal(api.files.length,1);
 assert.deepEqual(a.local(),ledger(row('a'),row('new')));
});

test('Three-way merging respects deletions, flags edit-versus-delete, and deduplicates automatic occurrences',()=>{
 const base=ledger(row('a')),empty=ledger();
 assert.deepEqual(mergeLedgers(base,empty,ledger(row('a'),row('b'))),ledger(row('b')));
 assert.equal(mergeLedgers(base,empty,ledger(row('a',200))),null);
 const rule={...row('rent'),day:1,start:'2020-01-01',status:'active',processedThrough:today()};
 const saved=id=>({...ledger({...row(id),name:rule.name,ruleId:rule.id,occurrence:'rent@'+today()}),rules:[rule]});
 assert.equal(mergeLedgers({...empty,rules:[rule]},saved('one'),saved('two')).records.length,1);
});
