import test from 'node:test';
import assert from 'node:assert/strict';
import {createJournal,diagnostics,captureErrors} from '../src/journal.js';
import {compareLedgers,LIMIT} from '../src/history.js';
import {createLedgerStore,STORAGE_KEY} from '../src/store.js';
import {initial,today,removeRecord} from '../src/core.js';
import {createReporter,SHARE_KEY} from '../src/reporting.js';

function fixture(){
 const memory=new Map(),groups=new Map(),sent=[];
 const storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 const reporter=createReporter(storage,async(url,options)=>{sent.push({url,options});return {status:204};});
 const journal=createJournal(async(key,fn)=>{
  const group=groups.get(key)||{enabled:key!=='changes',rows:[]};
  if(fn?.(group))groups.set(key,group);
  return group;
 },reporter);
 return {storage,journal,reporter,sent,store:createLedgerStore(storage,journal)};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const record=()=>({id:'private-id',type:'expense',amount:12900,category:'expense-0',date:today(),name:'測試午餐',note:'private-note',method:'現金'});
test('history is opt-in, retains before/after and deleted values, never alters backup',async()=>{
 const {store,journal,storage}=fixture();
 store.mutate(d=>d.records.push(record()));
 assert.equal((await journal.read('changes')).rows.length,0);
 await journal.configure('changes',true);
 store.mutate(d=>{d.records[0].amount=15750;d.records[0].name='便當';});
 store.mutate(d=>removeRecord(d,'private-id'));
 const {rows}=await journal.read('changes');
 assert.deepEqual(rows.map(r=>r.verb),['remove','edit']);
 assert.equal(rows[1].before.金額,'$129');
 assert.equal(rows[1].after.金額,'$157.50');
 assert.deepEqual(rows[0].before,rows[1].after);
 assert.equal(rows[0].after,null);
 assert.deepEqual(JSON.parse(storage.getItem(STORAGE_KEY)),initial());
 assert.doesNotMatch(JSON.stringify(await journal.report()),/private-|便當|午餐|157\.50/);
});
test('no false changes on failure, conflict, incoming tab update or demonstration',async()=>{
 const {store,journal,storage}=fixture();
 await journal.configure('changes',true);
 store.toggleDemo();store.mutate(d=>d.records=[]);journal.visit('settings');journal.error('drive');store.toggleDemo();
 assert.equal((await journal.read('actions')).rows.length,0);
 assert.throws(()=>store.mutate(d=>d.records.push({...record(),amount:-1})));
 storage.setItem(STORAGE_KEY,JSON.stringify(initial()));
 assert.throws(()=>store.mutate(d=>d.records.push(record())));
 store.receive(storage.getItem(STORAGE_KEY));
 storage.setItem=()=>{throw Object.assign(Error('private'),{name:'QuotaExceededError'});};
 assert.throws(()=>store.mutate(d=>d.records.push(record())));
 assert.equal((await journal.read('changes')).rows.length,0);
 assert.deepEqual((await journal.read('errors')).rows.map(r=>r.code),['storage','conflict','invalid']);
});
test('rules ignore processed-through cursor, transfers and statements have individual history',()=>{
 const data=initial(),next=structuredClone(data);
 data.rules=[{...record(),day:5,start:today(),status:'active'}];
 next.rules=[{...data.rules[0],processedThrough:today()}];
 next.transfers=[{id:'t',amount:'900719925474099311',from:'a',to:'b',date:today(),billMonth:'2026-12',note:''}];
 next.cardBills=[{id:'b@2026-12',accountId:'b',month:'2026-12',amount:0}];
 const result=compareLedgers(data,next,'manual');
 assert.deepEqual(result.actions,['transfers.add','cardBills.add']);
 assert.equal(result.changes[1].after.金額,'$9,007,199,254,740,993.11');
 assert.equal(result.changes[0].after.金額,'$0');
});
test('bulk changes are bounded and marked as backup or cloud',async()=>{
 const {journal,store}=fixture(),next=initial();
 await journal.configure('changes',true);
 next.records=Array.from({length:LIMIT*4},(_,i)=>({...record(),id:String(i)}));
 store.restore(next);
 const {rows}=await journal.read('changes');
 assert.equal(rows.length,LIMIT);assert.equal(rows[0].source,'restore');
 store.restore(initial(),'cloud');
 assert.equal((await journal.read('changes')).rows[0].source,'cloud');
 assert.deepEqual((await journal.read('actions')).rows.map(r=>r.code),['cloud','restore']);
});
test('runtime and async errors use a fixed vocabulary, no raw messages or stack',async()=>{
 const {journal}=fixture(),target=new EventTarget();
 const stop=captureErrors(target,journal);
 target.dispatchEvent(Object.assign(new Event('error'),{error:new TypeError('private-note'),lineno:49,colno:22}));
 target.dispatchEvent(Object.assign(new Event('unhandledrejection'),{reason:{name:'private-token'}}));
 stop();target.dispatchEvent(new Event('error'));
 const {errors}=await journal.report();
 assert.equal(errors.length,2);assert.equal(errors[1].line,49);assert.equal(errors[1].type,'TypeError');
 const tampered={...errors[1],type:'private-token',url:'private-url',line:'private-note',before:record()};
 assert.doesNotMatch(JSON.stringify(diagnostics([{...tampered,code:'constructor'}],[tampered,{...tampered,page:'private'}])),/private|午餐/);
});
test('no transmission by default, no backlog, no identity, note, exact time, id or amount after consent',async()=>{
 const {reporter,journal,store,sent}=fixture();
 await journal.configure('changes',true);
 journal.visit('overview');journal.error('drive');await tick();
 assert.equal(sent.length,0);
 journal.action('backup');reporter.setConsent(true);await tick();
 assert.equal(sent.length,0);
 journal.visit('ledger');store.mutate(d=>d.records.push(record()));journal.error('storage',new TypeError('private-token'),310,44);
 await tick();
 assert.equal(sent.length,3);
 for(const {options:o} of sent){
  assert.equal(o.credentials,'omit');assert.equal(o.referrerPolicy,'no-referrer');
  assert.deepEqual(Object.keys(JSON.parse(o.body)).sort(),['category','code','consent','screen','type','version']);
  assert.doesNotMatch(o.body,/private|午餐|12900|changes|310/);
 }
 assert.equal((await journal.read('changes')).rows.length,1);
 reporter.setConsent(false);
 journal.action('backup');journal.error('update');await tick();assert.equal(sent.length,3);
});
test('disable/clear, individual categories and demo mode apply to uploads too',async()=>{
 const {reporter,journal,store,sent}=fixture();
 reporter.setConsent(true);
 await journal.configure('actions',false);
 store.mutate(d=>d.records.push(record()));journal.error('update');await tick();
 assert.equal(sent.length,1);
 store.toggleDemo();journal.error('drive');journal.action('backup');store.toggleDemo();await tick();assert.equal(sent.length,1);
 await journal.configure('errors');assert.deepEqual(await journal.read('errors'),{enabled:true,rows:[]});
 await journal.configure('actions',true);
 for(let i=0;i<LIMIT+3;i++)journal.action('month');
 reporter.setConsent(false);await tick();assert.equal(sent.length,1);
 assert.equal((await journal.read('actions')).rows.length,LIMIT);
});
test('revoking consent aborts in-flight requests and a network failure is not retried',async()=>{
 const {storage}=fixture();let count=0;
 const reporter=createReporter(storage,async(url,{signal})=>{
  count++;if(count===1)throw Error('offline');
  return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('cancelled'))));
 });
 reporter.setConsent(true);
 const row={code:'visit',page:'settings',version:'2.8.0'};
 await reporter.send('actions',row);assert.equal(reporter.status(),'failed');
 const request=reporter.send('actions',row);reporter.setConsent(false);
 await request;assert.equal(count,2);assert.equal(reporter.status(),'off');assert.equal(storage.getItem(SHARE_KEY),null);
});
test('unavailable journal storage leaves ledger writes usable',async()=>{
 const {storage}=fixture(),journal=createJournal(async()=>{throw Error('offline');});
 const store=createLedgerStore(storage,journal);
 store.mutate(d=>d.records.push(record()));await tick();
 assert.equal(journal.hasFailed(),true);assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).records.length,1);
});
