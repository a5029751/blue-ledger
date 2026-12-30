import test from 'node:test';
import assert from 'node:assert/strict';
import {tabSwipeHandlers} from '../src/tab-swipe.js';

function setup(options={}){
 const gesture={current:null},steps=[];
 const render=(changes={})=>tabSwipeHandlers(gesture,{page:'overview',disabled:false,
  onStep:step=>steps.push(step),...options,...changes});
 const target={closest:()=>null,setPointerCapture(){}};
 const pointer=(clientX,clientY=0,props={})=>({target,pointerId:1,pointerType:'touch',
  button:0,isPrimary:true,clientX,clientY,...props});
 const h=render();
 function click(detail=1){
  let prevented=false,stopped=false;
  h.onClickCapture({detail,preventDefault(){prevented=true;},stopPropagation(){stopped=true;}});
  assert.equal(prevented,stopped);
  return stopped;
 }
 return {h,pointer,steps,click,render};
}
test('finger right advances once, finger left goes back, including fast swipes',()=>{
 const {h,pointer,steps,click}=setup();
 h.onPointerDown(pointer(30));
 h.onPointerMove(pointer(97,5));
 h.onPointerMove(pointer(210,9));
 assert.deepEqual(steps,[]);
 h.onPointerUp(pointer(340,18));
 h.onLostPointerCapture(pointer(340,18));
 assert.equal(click(),true);
 h.onPointerDown(pointer(180));
 h.onPointerUp(pointer(120,4));
 assert.deepEqual(steps,[1,-1]);
});
test('a tap survives jitter, short drags do not click, keyboard clicks still work',()=>{
 const {h,pointer,steps,click}=setup();
 h.onPointerDown(pointer(70));
 h.onPointerUp(pointer(75,3));
 assert.equal(click(),false);
 h.onPointerDown(pointer(70));
 h.onPointerUp(pointer(99,3));
 assert.equal(click(),true);
 h.onPointerDown(pointer(70));
 h.onPointerMove(pointer(130));
 h.onPointerUp(pointer(71));
 assert.equal(click(0),false);
 h.onPointerDown(pointer(10));
 h.onPointerUp(pointer(10));
 assert.equal(click(),false);
 assert.deepEqual(steps,[]);
});
test('vertical, diagonal, cancelled, multi-touch and interrupted drags never navigate',()=>{
 const {h,pointer,steps,render}=setup();
 for(const interrupt of [
  ()=>h.onPointerMove(pointer(4,30)),
  ()=>h.onPointerCancel(pointer(80)),
  ()=>h.onLostPointerCapture(pointer(80)),
  ()=>h.onPointerDown(pointer(90,0,{isPrimary:false,pointerId:2}))
 ]){
  h.onPointerDown(pointer(0));
  interrupt();
  h.onPointerUp(pointer(100,40));
 }
 h.onPointerDown(pointer(0));
 h.onPointerUp(pointer(70,66));
 for(const change of [{disabled:true},{page:'ledger'}]){
  h.onPointerDown(pointer(0));
  render(change).onPointerUp(pointer(110));
 }
 assert.deepEqual(steps,[]);
});
test('input controls, secondary buttons, unrelated pointers and disabled navigation are ignored',()=>{
 const {h,pointer,steps,render,click}=setup();
 for(const props of [{target:{closest:()=>true}},{button:2},{isPrimary:false}]){
  h.onPointerDown(pointer(0,0,props));
  h.onPointerUp(pointer(100));
  assert.equal(click(),false);
 }
 render({disabled:true}).onPointerDown(pointer(0));
 h.onPointerUp(pointer(100));
 h.onPointerDown(pointer(0));
 h.onPointerUp(pointer(120,0,{pointerId:2}));
 assert.deepEqual(steps,[]);
});
