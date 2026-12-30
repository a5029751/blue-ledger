import {useLayoutEffect,useRef,useState} from 'react';
import {LineIcon} from './CategoryIcon.jsx';
import {dragEntry,droppedPosition,entryHome,moveEntry,validPosition} from './entry-position.js';

const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
export default function FloatingEntry({settingsButton,position,onMove,onOpen,disabled}){
 const pad=useRef(null),button=useRef(null),gesture=useRef(null),blockClick=useRef(false);
 const [home,setHome]=useState({x:1,y:1}),[preview,setPreview]=useState(null);
 const point=preview||(validPosition(position)?position:home);
 function range(){
  return {
   width:Math.max(0,pad.current.clientWidth-button.current.offsetWidth),
   height:Math.max(0,pad.current.clientHeight-button.current.offsetHeight)
  };
 }
 useLayoutEffect(()=>{
  if(!settingsButton)return;
  function align(){
   const settings=settingsButton.getBoundingClientRect();
   const center=settings.left+settings.width/2-pad.current.getBoundingClientRect().left;
   setHome(entryHome(center,button.current.offsetWidth,range()));
  }
  align();
  const observer=new ResizeObserver(align);
  for(const node of [pad.current,button.current,settingsButton])observer.observe(node);
  window.addEventListener('resize',align);
  return ()=>{observer.disconnect();window.removeEventListener('resize',align);};
 },[settingsButton]);
 function start(e){
  if(!e.isPrimary||e.button!==0||gesture.current||disabled)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  blockClick.current=false;
  gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,origin:point,range:range(),moved:false};
 }
 function move(e){
  const g=gesture.current;
  if(!g||g.id!==e.pointerId)return;
  const next=dragEntry(g,e);
  if(!next)return;
  g.moved=true;
  blockClick.current=true;
  setPreview(next);
 }
 function finish(e){
  const g=gesture.current;
  if(!g||g.id!==e.pointerId)return;
  gesture.current=null;
  setPreview(null);
  if(e.type!=='pointerup'||disabled){blockClick.current=true;return;}
  const next=dragEntry(g,e);
  if(!next)return;
  blockClick.current=true;
  onMove(droppedPosition(next,home,range()));
 }
 function click(e){
  // Some browsers dispatch a synthetic click immediately after pointerup.
  if(blockClick.current&&(e.detail>0||e.nativeEvent.pointerType))return;
  onOpen();
 }
 function keyDown(e){
  if(gesture.current||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='Home'){e.preventDefault();onMove(null);return;}
  const delta=arrows[e.key];
  if(!delta)return;
  e.preventDefault();
  const step=e.shiftKey?40:12;
  onMove(moveEntry(point,delta[0]*step,delta[1]*step,range()));
 }
 const x=point.x*100+'%',y=point.y*100+'%';
 return <div className="entry-pad" ref={pad}>
  <button type="button" className={'entry-plus'+(preview?' dragging':'')} ref={button}
   style={{left:x,top:y,transform:'translate(-'+x+',-'+y+')'}} disabled={disabled}
   aria-label="記一筆" aria-haspopup="dialog" aria-describedby="entry-move-help"
   onPointerDown={start} onPointerMove={move} onPointerUp={finish}
   onPointerCancel={finish} onLostPointerCapture={finish} onClick={click} onKeyDown={keyDown}
   onContextMenu={e=>e.preventDefault()}>
   <LineIcon path="M5 12h14M12 5v14" size={34}/>
  </button>
  <span id="entry-move-help" hidden>點一下新增收支。拖曳或用方向鍵移動，拖回設定上方或按 Home 歸位。</span>
 </div>;
}
