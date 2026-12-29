// Publish with the maintainer's existing Git remote. Keep the local checkout
// intact, build the Pages commit in a disposable index, and push atomically.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {RELEASE} from '../src/update.js';

const [target,pin,...extra]=process.argv.slice(2);
const live=target==='production';
const need=(ok,why)=>{if(!ok)throw Error(why);};
need(!extra.length&&(live?/^[a-f0-9]{40}$/.test(pin||''):target==='staging'&&!pin),
 '請指定 staging 或 production 加上驗收通過的完整提交 SHA。');
const git=(args,options={})=>execFileSync('git',args,{encoding:'utf8',...options}).trim();
const ref=name=>git(['rev-parse','--verify',name]);
const clean=()=>need(!git(['status','--porcelain']),'請先提交程式與最新 dist，並確認沒有其他修改。');
clean();
need(git(['branch','--show-current'])==='staging','請先切換到 staging 分支。');
git(['fetch','origin','refs/heads/main:refs/remotes/origin/main','refs/heads/staging:refs/remotes/origin/staging','refs/heads/gh-pages:refs/remotes/origin/gh-pages']);
const head=ref('HEAD'),base=ref('origin/main'),pages=ref('origin/gh-pages'),preview=ref('origin/staging');
if(live)need(head===pin&&pin===preview,'驗收版本不符，請重新確認測試版。');
for(const parent of [base,preview])git(['merge-base','--is-ancestor',parent,head]);
const readVersion=path=>JSON.parse(git(['show',pages+':'+path+'version.json']));
const current=readVersion(''),candidate=readVersion('staging/');
need(RELEASE.build>current.build,'正式版建置編號必須遞增。');
if(!live)need(RELEASE.build>candidate.build,'每次送測都需要新的建置編號。');
const marker=JSON.stringify({commit:head,version:RELEASE.version,build:RELEASE.build});
if(live)need(git(['show',pages+':staging/source.json'])===marker,'尚未發布這次提交的測試版。');
const tests=readdirSync('tests').filter(p=>p.endsWith('.test.mjs')).map(p=>'tests/'+p);
execFileSync(process.execPath,['--test',...tests],{stdio:'inherit'});
execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
clean();
need(ref('HEAD')===head,'建置過程中版本已改變。');
const scratch=mkdtempSync(join(tmpdir(),'pocketa-pages-'));
try{
 const env={...process.env,GIT_INDEX_FILE:join(scratch,'index')};
 const run=(args,input)=>git(args,{env,input});
 const files=tree=>new Map(git(['ls-tree','-r',tree]).split('\n').map(line=>{
  const [meta,path]=line.split('\t');
  need(meta.startsWith('100644 blob ')&&/^[a-zA-Z0-9_.\/-]+$/.test(path),'無法驗證網站檔案。');
  return [path,meta.split(' ')[2]];
 }));
 const put=(path,sha)=>run(['update-index','--add','--cacheinfo','100644',sha,path]);
 const hash=bytes=>run(['hash-object','-w','--stdin'],bytes);
 const site=files(pages),previous=files(base+':dist'),next=files(head+':dist');
 for(const [file,sha] of previous)need(site.get(file)===sha,'正式站與 main 不相符，請先核對 '+file);
 // Recreate the complete preview subtree, including the exact source revision.
 run(['read-tree','--empty']);
 for(const file of readdirSync('artifacts/staging',{recursive:true,withFileTypes:true})){
  if(file.isDirectory())continue;
  need(file.isFile(),'測試版只能包含一般檔案。');
  const path=join(file.parentPath,file.name).slice('artifacts/staging/'.length);
  need(next.has(path),'發現非建置檔案 '+path);
  const sha=hash(readFileSync('artifacts/staging/'+path));
  if(path.startsWith('assets/'))need(next.get(path)===sha,'測試與正式資源不相符。');
  put(path,sha);
 }
 put('source.json',hash(marker+'\n'));
 const tree=run(['write-tree']);
 if(live)need(tree===ref(pages+':staging'),'測試站檔案與本次建置不同，已取消發布。');
 run(['read-tree',pages]);
 if(live){
  for(const file of previous.keys())if(!next.has(file))run(['update-index','--force-remove','--',file]);
  for(const [file,sha] of next)put(file,sha);
 }else{
  for(const file of site.keys())if(file.startsWith('staging/'))run(['update-index','--force-remove','--',file]);
  run(['read-tree','--prefix=staging/',tree]);
 }
 const updated=run(['write-tree']);
 const commit=run(['commit-tree',updated,'-p',pages,'-m','Pocketa '+target+' v'+RELEASE.version+' · '+head]);
 const branch=live?'main':'staging';
 git(['push','--atomic','origin',head+':refs/heads/'+branch,commit+':refs/heads/gh-pages'],{stdio:['ignore','pipe','inherit']});
 console.log('已推送 '+target+' 的 '+head+'。請確認 GitHub Pages 部署成功後再驗收。');
}finally{rmSync(scratch,{recursive:true,force:true});}
