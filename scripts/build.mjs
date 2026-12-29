import {build} from 'vite';
import {readFile,writeFile,readdir,copyFile,cp,rm} from 'node:fs/promises';
import {RELEASE} from '../src/update.js';
import {offlineWorker} from './offline.mjs';

await build();
const html=await readFile('dist/index.html','utf8');
const pkg=JSON.parse(await readFile('package.json','utf8'));
if(!html.includes(`name="pocketa-build" content="${RELEASE.build}"`)||
   !html.includes('name="pocketa-channel" content="production"')||pkg.version!==RELEASE.version)
 throw Error('Version, HTML build and release channel must match');

// One Vite build. The tested application bundles are byte-identical on promotion.
const modules=['fx.js','amounts.js','core.js','update.js'];
for(const file of modules)await copyFile('src/'+file,'dist/'+file);
const assets=(await readdir('dist/assets')).sort().map(x=>'assets/'+x);
const files=['','index.html',...modules,'icon.svg','manifest.webmanifest',...assets].map(x=>'./'+x);
const preview='artifacts/staging';
await rm(preview,{force:true,recursive:true});
await cp('dist',preview,{recursive:true});
await writeFile('dist/.nojekyll','');
await writeFile(preview+'/index.html',html
 .replace('name="pocketa-channel" content="production"','name="pocketa-channel" content="staging"')
 .replace('<title>Pocketa｜','<meta name="robots" content="noindex,nofollow"><title>Pocketa 測試版｜')
 .replace('#dce8f7','#ffe7af'));
const manifest=JSON.parse(await readFile('public/manifest.webmanifest','utf8'));
await writeFile(preview+'/manifest.webmanifest',JSON.stringify({
 ...manifest,name:'Pocketa 測試版',short_name:'測試版',theme_color:'#ffe7af'
})+'\n');
const icon=await readFile('public/icon.svg','utf8');
await writeFile(preview+'/icon.svg',icon.replace('#dbe9fb','#ffe1a3').replace('#102a56','#643900'));
for(const [dir,channel] of [['dist','production'],[preview,'staging']]){
 await writeFile(dir+'/version.json',JSON.stringify({...RELEASE,channel})+'\n');
 await writeFile(dir+'/sw.js',offlineWorker(files,RELEASE.build,channel==='staging'));
}
