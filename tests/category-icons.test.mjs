import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,validate} from '../src/core.js';
import {CATEGORY_ICONS,categoryIconKey,categoryPath} from '../src/categoryIcons.js';

test('all built-in categories have distinct line art which survives renaming',()=>{
 const categories=initial().categories;
 assert.equal(new Set(categories.map(c=>categoryPath(c))).size,22);
 assert.equal(Object.keys(CATEGORY_ICONS).length,32);
 for(const c of categories){
  assert.equal(CATEGORY_ICONS[categoryIconKey(c)],c.name);
  assert.equal(categoryIconKey({...c,name:'變更名稱'}),categoryIconKey(c));
 }
 assert.equal(categoryIconKey('餐飲'),'food');
});

test('custom icon choices round-trip and unrecognized keys never supply SVG paths',()=>{
 const d=initial(),c={id:'custom',name:'寵物',type:'expense',archived:false};
 assert.equal(categoryIconKey(c),'pet');
 d.categories.push({...c,icon:'coffee'});
 const chosen=validate(JSON.parse(JSON.stringify(d))).categories.at(-1);
 assert.equal(categoryIconKey(chosen),'coffee');
 assert.equal(categoryPath({...c,icon:'constructor'}),categoryPath('寵物'));
 assert.equal(categoryIconKey({name:'自訂',icon:'random'}),'tag');
 for(const icon of Object.keys(CATEGORY_ICONS))assert.match(categoryPath(null,icon),/^M[0-9A-Za-z., -]+$/);
});
