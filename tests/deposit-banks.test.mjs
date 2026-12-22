import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,validate,today,csv,accountLabel,validAccount} from '../src/core.js';
import {accountsOf,portfolio,upsertAccount,upsertTransfer,transferCsv,setArchived} from '../src/accounts.js';
import {decodeBackup,mergeLedgers} from '../src/drive-ledger.js';
import {bankAccountName,bankOptionLabel,DEPOSIT_BANKS} from '../src/deposit-banks.js';

const bank='玉山銀行';
const deposit=(id,name=id)=>({id,name,type:'bank',opening:0,bankName:bank});
test('deposit list uses unique three-digit codes and excludes card-only institutions',()=>{
 const codes=new Map(DEPOSIT_BANKS);
 assert.equal(codes.size,DEPOSIT_BANKS.length);
 assert.equal(new Set(codes.values()).size,codes.size);
 assert.ok([...codes].every(([code,name])=>/^\d{3}$/.test(code)&&name.length<=40));
 assert.equal(codes.get('808'),bank);
 assert.equal(codes.get('700'),'中華郵政');
 assert.equal(codes.get('824'),'連線銀行');
 assert.equal(codes.get('826'),'樂天國際銀行');
 assert.ok(![...codes.values()].some(n=>n==='台灣樂天信用卡'||n==='美國運通'));
});

test('all bank labels keep three fixed-width code cells, including leading zeros and aliases',()=>{
 for(const [code,name,alias] of DEPOSIT_BANKS){
  const label=bankOptionLabel(code,name,alias);
  assert.match(label,/^[０-９]{3}\u2002/);
  assert.equal(label.slice(0,3).normalize('NFKC'),code);
  assert.equal(label.slice(4),name+(alias?'（'+alias+'）':''));
 }
});

test('automatic deposit names are unique even for archived accounts and long custom institutions',()=>{
 const d=initial();
 const first=upsertAccount(d,deposit('first',bankAccountName(bank,accountsOf(d))));
 assert.equal(first.name,bank);
 setArchived(d,'first',true);
 const second=upsertAccount(d,deposit('second',bankAccountName(bank,d.accounts)));
 assert.equal(second.name,bank+' 2');
 assert.equal(bankAccountName(bank,d.accounts,'first'),bank);
 assert.equal(bankAccountName(bank,d.accounts),bank+' 3');
 assert.equal(accountLabel(second),bank+' 2');
 const long='甲'.repeat(37)+'🌱銀';
 const next=bankAccountName(long,[{name:long}]);
 assert.ok(next.length<=40&&next.endsWith(' 2')&&!next.includes('\ud83c'));
});

test('bank labels survive backup, optional edits, and clearing without affecting balances',()=>{
 const d=initial();
 const old=upsertAccount(d,{id:'s',type:'bank',name:'薪轉',opening:6000});
 assert.equal(accountLabel(old),'薪轉');
 const net=portfolio(d).net;
 upsertAccount(d,{...old,bankName:bank});
 assert.equal(d.version,4);
 const restored=decodeBackup(JSON.stringify(d));
 assert.equal(accountLabel(restored.accounts[1]),'玉山銀行 · 薪轉');
 const renamed=upsertAccount(restored,{...old,name:'薪資'});
 assert.equal(renamed.bankName,bank);
 upsertAccount(restored,{...renamed,bankName:''});
 assert.equal('bankName' in restored.accounts[1],false);
 assert.equal(portfolio(validate(restored)).net,net);
});

test('bank metadata belongs only to bank accounts and validates before restore',()=>{
 const d=initial();upsertAccount(d,deposit('a'));
 for(const value of [false,1,[],null,{},'','  ',' a ','a'.repeat(41),':custom:']){
  const next=structuredClone(d);next.accounts[1].bankName=value;
  assert.throws(()=>validate(next));
 }
 assert.equal(validAccount({...d.accounts[0],bankName:bank}),false);
 assert.throws(()=>upsertAccount(d,{...deposit('wrong'),type:'wallet'}));
 assert.equal(d.accounts.length,2);
});

test('same-bank accounts have independent transfers and matching statement and record exports',()=>{
 const d=initial();
 upsertAccount(d,{...deposit('a','薪轉'),opening:100000});upsertAccount(d,deposit('b','儲蓄'));
 upsertTransfer(d,{from:'a',to:'b',amount:15000,date:today()});
 d.records.push({id:'i',type:'income',accountId:'b',category:'income-0',date:today(),name:'薪資',amount:50000,note:'',method:''});
 const balances=portfolio(validate(d));
 assert.deepEqual(balances.accounts.map(a=>a.balance),[0,85000,65000]);
 assert.equal(balances.net,150000);
 assert.match(transferCsv(d),/"玉山銀行 · 薪轉","玉山銀行 · 儲蓄"/);
 assert.match(csv(d),/"玉山銀行 · 儲蓄"/);
});

test('different-device changes preserve custom institutions and flag conflicting bank edits',()=>{
 const d=initial();upsertAccount(d,deposit('first'));
 const l=structuredClone(d),c=structuredClone(d);
 l.accounts[1].bankName='海風信用合作社';
 upsertAccount(c,deposit('other'));
 const merged=mergeLedgers(d,l,c);
 assert.equal(merged.accounts[1].bankName,'海風信用合作社');
 assert.equal(merged.accounts[2].bankName,bank);
 c.accounts[1].bankName='華南銀行';
 assert.equal(mergeLedgers(d,l,c),null);
});
