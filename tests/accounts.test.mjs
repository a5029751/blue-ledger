import test from 'node:test';
import assert from 'node:assert/strict';
import {initial, validate, csv, total, today, synchronize, removeRecord, removeRule} from '../src/core.js';
import {createLedgerStore} from '../src/store.js';
import {demoData} from '../src/demo.js';
import {
  accountsOf, transfersOf, portfolio, upsertAccount, setArchived,
  upsertTransfer, removeTransfer, transferCsv
} from '../src/accounts.js';

const account = (id, type, opening=0) => ({id, name:id, type, opening, archived:false});
const transfer = (patch={}) => ({id:'t', from:'bank', to:'card', amount:20000, date:today(), note:'', ...patch});
const record = (patch={}) => ({
  id:'r', type:'expense', amount:25000, date:today(), note:'', method:'信用卡',
  name:'餐飲', category:'expense-0', ...patch
});
function fixture() {
  const d=initial();
  upsertAccount(d,account('bank','bank',100000));
  upsertAccount(d,account('card','credit',-10000));
  return d;
}
function memory(data) {
  let raw=JSON.stringify(data);
  return {getItem:()=>raw, setItem:(_,value)=>{raw=value;}};
}

test('legacy v1–3 ledgers load unchanged, unassigned records do not imply cash or card balances',()=>{
  for (const version of [1,2,3]) {
    const d=initial();
    d.version=version;
    d.records=[record()];
    const storage=memory(d), store=createLedgerStore(storage);
    const restored=store.getSnapshot().data;
    assert.deepEqual(restored,d);
    assert.equal(accountsOf(restored)[0].balance,undefined);
    assert.deepEqual(transfersOf(restored),[]);
    assert.equal(portfolio(restored).net,0);
    assert.equal(storage.getItem(),JSON.stringify(d));
    store.mutate(next=>{next.categories[0].icon='redEnvelope';next.records[0].accountId='';});
    assert.equal(store.getSnapshot().data.version,version);
    assert.equal(store.getSnapshot().data.records[0].accountId,undefined);
    store.mutate(next=>{next.records[0].accountId='cash';});
    const promoted=JSON.parse(storage.getItem());
    assert.equal(promoted.version,4);
    assert.deepEqual(promoted.transfers,[]);
    assert.equal(portfolio(promoted).net,-25000);
    assert.deepEqual(validate(promoted),store.getSnapshot().data);
  }
});

test('a card purchase records the expense once, repayment only moves balances, and changes undo cleanly',()=>{
  const d=fixture();
  d.records.push(record({accountId:'card'}));
  const totals=total(d.records);
  assert.deepEqual(totals,{income:0,expense:25000,balance:-25000});
  assert.equal(portfolio(d).liabilities,35000);
  upsertTransfer(d,transfer());
  const view=portfolio(d);
  assert.deepEqual([view.assets,view.liabilities,view.net],[80000,15000,65000]);
  assert.deepEqual(total(d.records),totals);
  upsertTransfer(d,transfer({amount:35000}));
  assert.equal(d.transfers.length,1);
  assert.equal(portfolio(d).liabilities,0);
  assert.equal(portfolio(d).net,65000);
  removeTransfer(d,'t');
  assert.throws(()=>removeTransfer(d,'t'));
  assert.equal(portfolio(d).liabilities,35000);
  removeRecord(d,'r');
  assert.equal(portfolio(d).net,90000);
  assert.equal(portfolio(d).liabilities,10000);
  validate(d);
});

test('a transfer between asset accounts preserves net assets and changing assigned accounts moves only the entry',()=>{
  const d=fixture();
  upsertTransfer(d,transfer({to:'cash'}));
  const snapshot=structuredClone(d);
  const before=portfolio(d);
  assert.deepEqual(before.accounts.map(a=>a.balance),[20000,80000,-10000]);
  assert.deepEqual(d,snapshot);
  assert.deepEqual(total(d.records),{income:0,expense:0,balance:0});
  d.records.push(record({accountId:'bank',amount:19999}));
  d.records[0].accountId='cash';
  const after=portfolio(d);
  assert.deepEqual(after.accounts.map(a=>a.balance),[1,80000,-10000]);
  assert.equal(after.net,before.net-19999);
  validate(d);
});

test('FX fixed rules inherit the chosen account on each occurrence without altering historical assignments',()=>{
  const d=fixture();
  const rule={
    ...record({accountId:'bank',amount:320000,method:''}),
    fx:{currency:'USD',amount:10000,rate:'32',kind:'reference',source:'manual',quotedAt:''},
    day:1,start:'2024-01-01',end:'',processedThrough:'',status:'active'
  };
  d.rules.push(rule);
  synchronize(d,'2024-01-01');
  rule.accountId='card';
  synchronize(d,'2024-02-01');
  synchronize(d,'2024-02-01');
  assert.deepEqual(d.records.map(r=>r.accountId),['bank','card']);
  assert.deepEqual(portfolio(d).accounts.map(a=>a.balance),[0,-220000,-330000]);
  assert.throws(()=>setArchived(d,'card',true),/固定收支/);
  rule.status='paused';
  assert.throws(()=>setArchived(d,'card',true),/固定收支/);
  removeRule(d,rule.id);
  setArchived(d,'card',true);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))),d);
  assert.equal(portfolio(d).liabilities,550000);
  assert.equal(portfolio(d).net,-550000);
  const storage=memory(d), store=createLedgerStore(storage);
  store.mutate(next=>{next.records[0].name='新版';});
  assert.equal(JSON.parse(storage.getItem()).version,4);
});

test('signed openings and very large amounts stay exact to the cent',()=>{
  const d=initial(), n='99999999999999999999999999';
  upsertAccount(d,account('bank','bank',n));
  upsertAccount(d,account('card','credit','-99999999999999999999999998'));
  assert.equal(portfolio(d).net,1);
  upsertTransfer(d,transfer({amount:'99999999999999999999999998'}));
  assert.deepEqual(portfolio(d).accounts.map(a=>a.balance),[0,1,0]);
  assert.equal(portfolio(d).net,1);
  assert.ok(transferCsv(d).includes('999999999999999999999999.98'));
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))),d);
});

test('archive preserves balances, bars new charges and transfers, and keeps at least one active account',()=>{
  const d=fixture();
  upsertTransfer(d,transfer());
  setArchived(d,'card',true);
  assert.equal(portfolio(d).net,90000);
  assert.throws(()=>upsertTransfer(d,transfer({id:'blocked'})),/可用/);
  assert.throws(()=>upsertTransfer(d,transfer({id:'blocked',from:'card',to:'cash'})),/可用/);
  upsertTransfer(d,transfer({note:'原交易備註'}));
  const storage=memory(d), store=createLedgerStore(storage);
  assert.throws(()=>store.mutate(next=>next.records.push(record({accountId:'card'}))),/封存/);
  assert.deepEqual(JSON.parse(storage.getItem()),d);
  setArchived(d,'bank',true);
  assert.throws(()=>setArchived(d,'cash',true),/至少/);
  setArchived(d,'card',false);
  upsertTransfer(d,transfer({id:'another',from:'cash'}));
  validate(d);
});

test('invalid account or transfer actions fail without mutating the ledger',()=>{
  const d=fixture(), before=structuredClone(d);
  for (const invalid of [
    account('bank','wallet'),{...account('other','wallet'),name:' bank '},
    account('other','unknown'),account('other','wallet',1.5),
    {...account('bank','bank'),archived:true}
  ]) assert.throws(()=>upsertAccount(d,invalid));
  for (const invalid of [
    {from:'card'},{from:'missing'},{to:'missing'},{amount:'-4'},{amount:0},
    {amount:1.5},{amount:1e20},{date:'2200-01-01'},{date:'2025-02-29'},{note:'長'.repeat(501)}
  ]) assert.throws(()=>upsertTransfer(d,transfer(invalid)));
  assert.deepEqual(d,before);
});

test('v4 backup validation rejects dangling links, invalid amounts, duplicate IDs and invalid icon names',()=>{
  const d=fixture();
  upsertTransfer(d,transfer());
  d.records.push(record({accountId:'card'}));
  d.categories[0].icon='partTime';
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))),d);
  const corruptions=[
    x=>{x.version=3;}, x=>{delete x.accounts;}, x=>{delete x.transfers;},
    x=>{x.accounts.push(x.accounts[0]);}, x=>{x.accounts[0].name='bank';},
    x=>{x.accounts[1].type='__proto__';}, x=>{x.accounts[0].opening='--1';},
    x=>{x.accounts[0].opening=Number.MAX_SAFE_INTEGER+1;},
    x=>{x.accounts.forEach(a=>{a.archived=true;});},
    x=>{x.transfers.push(x.transfers[0]);}, x=>{x.transfers[0].from='card';},
    x=>{x.transfers[0].from='missing';}, x=>{x.transfers[0].amount=0;},
    x=>{x.transfers[0].date='2200-01-01';}, x=>{x.records[0].accountId='missing';},
    x=>{x.categories[0].icon='<svg>';}
  ];
  const storage=memory(d), store=createLedgerStore(storage);
  for (const corrupt of corruptions) {
    const bad=structuredClone(d);
    corrupt(bad);
    assert.throws(()=>store.restore(bad));
    assert.deepEqual(JSON.parse(storage.getItem()),d);
  }
});

test('exports separate spending and transfers, label repayment, quote cells and neutralize formula prefixes',()=>{
  const d=fixture();
  upsertAccount(d,{...account('bank','bank',100000),name:'=銀行'});
  d.records=[record({accountId:'bank'}),record({id:'legacy'})];
  upsertTransfer(d,transfer({note:'+1,"quoted"'}));
  const entries=csv(d), transfers=transferCsv(d);
  assert.ok(entries.startsWith('\ufeff'));
  assert.ok(entries.includes('"帳戶"'));
  assert.ok(entries.includes('"未指定"'));
  assert.ok(entries.includes("'=銀行"));
  assert.equal(entries.includes('信用卡還款'),false);
  assert.ok(transfers.includes('信用卡還款'));
  assert.ok(transfers.includes("'=銀行"));
  assert.ok(transfers.includes("'+1,"));
  assert.ok(transfers.includes('""quoted""'));
  assert.equal(transfers.includes('餐飲'),false);
});

test('demo portfolio contains both transfers and repayments, remains isolated from real storage',()=>{
  const d=demoData();
  validate(d);
  assert.equal(portfolio(d).net,total(d.records).balance+d.accounts.reduce((n,a)=>n+a.opening,0));
  assert.ok(d.transfers.some(t=>t.to==='card'));
  assert.ok(d.transfers.some(t=>t.to==='wallet'));
  const storage=memory(initial()), store=createLedgerStore(storage);
  store.toggleDemo();
  store.mutate(next=>removeTransfer(next,next.transfers[0].id));
  assert.equal(store.getSnapshot().data.transfers.length,1);
  store.toggleDemo();
  assert.deepEqual(store.getSnapshot().data,initial());
  assert.deepEqual(JSON.parse(storage.getItem()),initial());
});
