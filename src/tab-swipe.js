// Keep one gesture across renders and share it between the page and the tab bar.
const excluded='a,form,input,textarea,select,label,[contenteditable],[role="slider"],.table-wrap';
const slop=10, distance=48;

export function tabSwipeHandlers(gesture,{page,disabled,onStep}){
 function start(e){
  gesture.current=null;
  if(disabled||!e.isPrimary||e.button!==0||e.target.closest(excluded))return;
  // Capture on the original target so a tap still activates its button.
  e.target.setPointerCapture(e.pointerId);
  gesture.current={id:e.pointerId,page,x:e.clientX,y:e.clientY};
 }
 function move(e){
  const g=gesture.current;
  if(g?.id!==e.pointerId||g.axis)return;
  const dx=Math.abs(e.clientX-g.x),dy=Math.abs(e.clientY-g.y);
  if(Math.max(dx,dy)<slop)return;
  // Never turn a vertical scroll into a swipe if the finger later drifts.
  g.axis=dx>dy*1.3?'x':'y';
 }
 function cancel(e){
  if(gesture.current?.id===e.pointerId)gesture.current=null;
 }
 function finish(e){
  const g=gesture.current;
  if(g?.id!==e.pointerId)return;
  move(e);
  // A drag must not also click the button underneath, even at either end.
  gesture.current=g.axis?{blockClick:true}:null;
  if(disabled||g.page!==page||g.axis!=='x')return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(Math.abs(dx)<distance||Math.abs(dx)<Math.abs(dy)*1.5)return;
  if(e.pointerType==='mouse'&&e.currentTarget.ownerDocument.getSelection()?.isCollapsed===false)return;
  onStep(Math.sign(dx));
 }
 function click(e){
  if(!gesture.current?.blockClick||e.detail===0)return;
  gesture.current=null;
  e.preventDefault();
  e.stopPropagation();
 }
 return {onPointerDown:start,onPointerMove:move,onPointerUp:finish,
  onPointerCancel:cancel,onLostPointerCapture:cancel,onClickCapture:click};
}
