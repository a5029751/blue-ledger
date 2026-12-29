import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.json':'application/json'};
createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(path==='/staging'){res.writeHead(302,{Location:'/staging/'});return res.end();}
  const preview=path.startsWith('/staging/');
  const root=resolve(preview?'artifacts/staging':'dist');
  const filename=path.slice(preview?9:1)||'index.html';
  const file=resolve(root,filename);
  if(!file.startsWith(root+sep))throw Error();
  const body=await readFile(file);
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
  res.end(body);
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(4173,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:4173/ and http://127.0.0.1:4173/staging/'));
