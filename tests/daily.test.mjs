import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,occurrences,upcoming,synchronize,validate,removeRecord,total} from '../src/core.js';
import {createLedgerStore} from '../src/store.js';
import {upsertAccount} from '../src/accounts.js';
import {fullMoney,cents} from '../src/amounts.js';

const yearly={id:'fee',day:29,annualMonth:2,start:'2023-01-01',end:'',status:'active',
 type:'expense',category:'expense-0',amount:123400,note:'',method:'',name:'年費',processedThrough:''};

test('annual fees skip other months and respect start, end and leap days',()=>{
 assert.deepEqual(occurrences(yearly,'2023-01-01','2025-03-31'),['2023-02-28','2024-02-29','2025-02-28']);
 assert.deepEqual(occurrences({...yearly,start:'2023-03-01',end:'2025-01-31'},'2022-01-01','2025-03-31'),['2024-02-29']);
 const {annualMonth,...monthly}=yearly;
 assert.deepEqual(occurrences(monthly,'2024-01-01','2024-03-31'),['2024-01-29','2024-02-29','2024-03-29']);
});
test('pending, paid and removed annual occurrences are never counted twice',()=>{
 const d=initial();d.rules.push({...yearly});
 assert.equal(upcoming(d,'2024-01','2023-12-31').length,0);
 assert.equal(upcoming(d,'2024-02','2024-02-28').length,1);
 assert.equal(synchronize(d,'2024-02-28'),1);
 assert.equal(total(d.records).expense,123400);
 assert.equal(synchronize(d,'2024-02-29'),1);
 assert.equal(synchronize(d,'2024-12-31'),0);
 removeRecord(d,d.records[0].id);d.rules[0].processedThrough='';
 assert.equal(synchronize(d,'2024-12-31'),0);
 assert.equal(total(d.records).expense,123400);
});
test('an annual rule opts into v5 and account edits preserve its schedule',()=>{
 let raw=JSON.stringify(initial());
 const store=createLedgerStore({getItem:()=>raw,setItem:(_,s)=>{raw=s;}});
 store.mutate(d=>d.rules.push({...yearly}));
 assert.equal(JSON.parse(raw).version,5);
 store.mutate(d=>upsertAccount(d,{name:'銀行',type:'bank',opening:0}));
 const d=validate(JSON.parse(raw));
 assert.equal(d.version,5);assert.equal(d.rules[0].annualMonth,2);
 assert.throws(()=>validate({...d,version:4}));
 for(const annualMonth of [0,13,null,'2',1.25])assert.throws(()=>validate({...d,rules:[{...yearly,annualMonth}]}));
});
test('full display retains cents, grouping, negative signs and arbitrary precision',()=>{
 assert.equal(fullMoney(0),'$0');
 assert.equal(fullMoney(4375000),'$43,750');
 assert.equal(fullMoney(-1610),'−$16.10');
 assert.equal(fullMoney(cents('12345678901234567890.01')),'$12,345,678,901,234,567,890.01');
});
