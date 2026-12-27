import {validate,today,synchronize} from './core.js';
import {STORAGE_KEY} from './store.js';

export const RECOVERY_KEY='pocketa.drive.recovery.v1';
export const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function decodeBackup(raw){
 let data;
 try{data=validate(JSON.parse(raw));}
 catch{throw Error('備份內容無法驗證，未變更本機帳本。');}
 if(data.records.some(r=>r.date>today()))throw Error('備份含未來的實際收支，請先確認日期。');
 return data;
}

export function checkLocal(store,storage,expected){
 const current=store.getSnapshot();
 if(current.demo||current!==expected||storage.getItem(STORAGE_KEY)!==current.raw)
  throw Error('帳本已變更，請重新確認資料後再試。');
}

// Save a recoverable copy first. If the browser has insufficient space, stop.
export function replaceLocal(store,storage,expected,next){
 checkLocal(store,storage,expected);
 const safe=structuredClone(next);
 synchronize(safe,today());
 validate(safe);
 try{
  // Never replace the last usable undo copy with unreadable data.
  if(expected.raw!==null)storage.setItem(expected.error?'pocketa.drive.damaged.v1':RECOVERY_KEY,expected.raw);
  store.restore(safe,'cloud');
 }catch(e){
  if(e.name==='QuotaExceededError')throw Error('本機空間不足，無法保留還原前的帳本，已取消操作。');
  throw e;
 }
}

// Merge only changes with a shared baseline. An absent array item means deletion.
function pick(base,local,cloud){
 if(equal(local,cloud)||equal(base,cloud))return local;
 if(equal(base,local))return cloud;
 throw Error('雙方都修改了同一筆資料。');
}
function mergeRows(base,local,cloud,key){
 const index=items=>new Map((items||[]).map(row=>[key(row),row]));
 const b=index(base),l=index(local),c=index(cloud);
 const merged=[];
 for(const id of new Set([...l.keys(),...c.keys()])){
  const left=l.get(id),right=c.get(id);
  // Independent devices can generate the same monthly occurrence under two UUIDs.
  if(!b.has(id)&&left?.occurrence&&right?.occurrence&&equal({...left,id:null},{...right,id:null})){
   merged.push(right);
   continue;
  }
  const row=pick(b.get(id),left,right);
  if(row!==undefined)merged.push(row);
 }
 return merged;
}
function creditMembers(data){
 const groups=new Map();
 for(const a of data.accounts||[]){
  if(!a.creditGroupId)continue;
  if(!groups.has(a.creditGroupId))groups.set(a.creditGroupId,[]);
  groups.get(a.creditGroupId).push(a.id);
 }
 for(const ids of groups.values())ids.sort();
 return groups;
}
export function mergeLedgers(base,local,cloud){
 try{
  if(equal(local,cloud)||equal(base,local))return validate(cloud);
  if(equal(base,cloud))return validate(local);
  if(!base)return null;
  const result={...local,version:Math.max(local.version,cloud.version)};
  for(const field of ['categories','records','rules','skipped','accounts','transfers','cardGroups','cardBills']){
   if(!local[field]&&!cloud[field])continue;
   const key=field==='skipped'?v=>v:field==='records'?r=>r.occurrence?'occ:'+r.occurrence:'id:'+r.id:r=>r.id;
   result[field]=mergeRows(base[field],local[field],cloud[field],key);
  }
  // Identical reference balances may have been calculated from different cards.
  // Concurrent changes to the membership of a manually reconciled pool need review.
  const manual=result.cardGroups?.filter(g=>g.shared&&g.available!==null);
  if(manual?.length){
   const [b,l,c]=[base,local,cloud].map(creditMembers);
   for(const {id} of manual)pick(b.get(id),l.get(id),c.get(id));
  }
  if(local.rates||cloud.rates)result.rates=pick(base.rates,local.rates,cloud.rates);
  return validate(result);
 }catch{return null;}
}
