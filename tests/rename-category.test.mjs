import test from 'node:test';
import assert from 'node:assert/strict';
import {createLedgerStore,STORAGE_KEY} from '../src/store.js';
import {renameCategory} from '../src/rename-category.js';

function fixture(){
 const values=new Map();
 const storage={getItem:key=>values.get(key)??null,setItem:(k,v)=>values.set(k,v)};
 const store=createLedgerStore(storage);
 const data=()=>store.getSnapshot().data;
 const first=()=>data().categories[0];
 return {values,storage,store,data,first};
}
test('rename persists after reopening and preserves the icon, type and archive state',()=>{
 const {store,storage,first}=fixture();
 store.mutate(d=>{d.categories[0].archived=true;d.categories[0].icon='bus';});
 const before=first();
 renameCategory(store,before,'  外食  ');
 assert.deepEqual(createLedgerStore(storage).getSnapshot().data.categories[0],{...before,name:'外食'});
});
test('demo transactions and fixed rules stay linked and no demo data is written',()=>{
 const {store,values,data}=fixture();
 store.toggleDemo();
 const expected=structuredClone(data());
 for(const [id,name] of [['expense-0','早餐'],['income-0','工作收入']]){
  renameCategory(store,data().categories.find(c=>c.id===id),name);
  expected.categories.find(c=>c.id===id).name=name;
 }
 assert.deepEqual(data(),expected);
 assert.equal(values.size,0);
 store.toggleDemo();
 assert.equal(data().categories[0].name,'餐飲');
});
test('reject invalid names and trim before checking duplicates without writing',()=>{
 const {store,values,first}=fixture();
 for(const name of ['','   ','字'.repeat(41),' 交通 '])
  assert.throws(()=>renameCategory(store,first(),name));
 renameCategory(store,first(),' 餐飲 ');
 assert.equal(values.size,0);
 assert.equal(first().name,'餐飲');
});
test('different types may have the same name and 40 characters are accepted',()=>{
 const {store,first}=fixture();
 renameCategory(store,first(),'薪資');
 assert.equal(first().name,'薪資');
 renameCategory(store,first(),'名'.repeat(40));
 assert.equal(first().name.length,40);
});
test('an outdated editor and another tab cannot overwrite the latest value',()=>{
 const {store,values,first}=fixture();
 const previous=first();
 renameCategory(store,previous,'外食');
 assert.throws(()=>renameCategory(store,previous,'舊資料'),/分類已變更/);
 values.set(STORAGE_KEY,'external');
 assert.throws(()=>renameCategory(store,first(),'午餐'),/其他分頁/);
 assert.equal(first().name,'外食');
 assert.equal(values.get(STORAGE_KEY),'external');
});
test('a storage error is propagated so the draft can be corrected or retried',()=>{
 const {store,storage,first}=fixture();
 storage.setItem=()=>{throw Error('儲存空間不足');};
 assert.throws(()=>renameCategory(store,first(),'外食'),/儲存空間不足/);
 assert.equal(first().name,'餐飲');
});
