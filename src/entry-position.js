// Coordinates are fractions of available travel, excluding the button itself.
const unit=n=>Math.min(1,Math.max(0,n));
export function validPosition(p){
 return p&&[p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1);
}
export function entryHome(center,buttonWidth,range){
 return {x:range.width>0?unit((center-buttonWidth/2)/range.width):0,y:1};
}
export function moveEntry(origin,dx,dy,range){
 return {
  x:range.width>0?unit(origin.x+dx/range.width):origin.x,
  y:range.height>0?unit(origin.y+dy/range.height):origin.y
 };
}
export function dragEntry(start,pointer){
 const dx=pointer.clientX-start.x,dy=pointer.clientY-start.y;
 // Once the threshold is crossed, returning to the origin still counts as a drag.
 if(!start.moved&&Math.hypot(dx,dy)<7)return null;
 return moveEntry(start.origin,dx,dy,start.range);
}
export function droppedPosition(point,home,range){
 // Clearing the override keeps the button aligned with Settings on resize.
 return Math.hypot((point.x-home.x)*range.width,(point.y-home.y)*range.height)<=18?null:point;
}
