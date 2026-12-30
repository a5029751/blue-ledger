import test from 'node:test';
import assert from 'node:assert/strict';
import {dragEntry,droppedPosition,entryHome,moveEntry,validPosition} from '../src/entry-position.js';

const room={width:310,height:590};
const home=entryHome(330,56,room);
const start={x:330,y:616,range:room,origin:home,moved:false};

test('initial placement centers above Settings and stays clear of viewport edges',()=>{
 assert.equal(home.x*room.width+28,330);
 assert.equal(home.y,1);
 assert.deepEqual(entryHome(475,56,room),{x:1,y:1});
 assert.deepEqual(entryHome(4,56,room),{x:0,y:1});
});
test('a short tap with finger jitter is distinct from dragging away and back',()=>{
 assert.equal(dragEntry(start,{clientX:326,clientY:612}),null);
 assert.ok(dragEntry(start,{clientX:323,clientY:616}));
 assert.deepEqual(dragEntry({...start,moved:true},{clientX:start.x,clientY:start.y}),home);
});
test('drag follows both axes and clamps at each edge',()=>{
 const p=dragEntry(start,{clientX:230,clientY:416});
 assert.ok(Math.abs(p.x*room.width-202)<.001);
 assert.ok(Math.abs(p.y*room.height-390)<.001);
 assert.deepEqual(moveEntry(p,-5000,-5000,room),{x:0,y:0});
 assert.deepEqual(moveEntry(p,5000,5000,room),{x:1,y:1});
 assert.deepEqual(moveEntry(p,80,90,{width:0,height:0}),p);
});
test('only a drop near Settings restores the automatic alignment',()=>{
 assert.equal(droppedPosition(moveEntry(home,-8,-12,room),home,room),null);
 const moved=moveEntry(home,-50,-50,room);
 assert.deepEqual(droppedPosition(moved,home,room),moved);
});
test('only usable stored positions are restored when the window resizes',()=>{
 for(const p of [null,{},[],0,{x:Infinity,y:0},{x:-1,y:1},{x:0,y:1.01},{x:'0.75',y:0}])assert.ok(!validPosition(p));
 for(const p of [{x:0,y:0},{x:1,y:1},home])assert.ok(validPosition(JSON.parse(JSON.stringify(p))));
});
