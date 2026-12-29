import {channel} from './channel.js';
// The journal never shares the ledger's localStorage quota. Each operation reads
// the current preference and writes in one transaction, including across tabs.
export function journalDatabase(){
 let connection;
 function connect(){
  if(!connection)connection=new Promise((resolve,reject)=>{
   const request=indexedDB.open(channel.journal,1);
   request.onupgradeneeded=()=>request.result.createObjectStore('groups');
   request.onerror=()=>reject(request.error);
   request.onblocked=()=>reject(Error('journal blocked'));
   request.onsuccess=()=>{
    const db=request.result;
    db.onversionchange=()=>{db.close();connection=null;};
    db.onclose=()=>{connection=null;};
    resolve(db);
   };
  });
  return connection;
 }
 return async function access(key,change){
  const db=await connect();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('groups',change?'readwrite':'readonly');
   const table=tx.objectStore('groups'),request=table.get(key);
   let group;
   tx.oncomplete=()=>resolve(group);
   tx.onabort=()=>reject(tx.error||Error('journal aborted'));
   request.onsuccess=()=>{
    try{
     group=request.result||{enabled:key!=='changes',rows:[]};
     if(!Array.isArray(group.rows)||typeof group.enabled!=='boolean')throw Error('invalid journal');
     if(change&&change(group))table.put(group,key);
    }catch(e){tx.abort();reject(e);}
   };
  });
 };
}
