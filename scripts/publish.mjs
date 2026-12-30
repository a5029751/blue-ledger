// A preview is always built locally. Only the explicit production command
// can access a remote, and it promotes one reviewed commit with its dist.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {RELEASE} from '../src/update.js';

const [target,pin,...extra]=process.argv.slice(2);
const live=target==='production';
const need=(ok,why)=>{if(!ok)throw Error(why);};
need(!extra.length&&(live?/^[a-f0-9]{40}$/.test(pin||''):['develop','staging'].includes(target)&&!pin),
 '請指定 develop 或 production 加上驗收通過的完整提交 SHA。');
const git=(args,options={})=>execFileSync('git',args,{encoding:'utf8',...options}).trim();
const ref=name=>git(['rev-parse','--verify',name]);
const clean=()=>need(!git(['status','--porcelain']),'請先提交程式與最新 dist，並確認沒有其他修改。');
clean();
need(git(['branch','--show-current'])==='develop','請先切換至私人 develop 分支。');
const head=ref('HEAD'),stable=ref('refs/heads/master');
need(!git(['worktree','list','--porcelain']).split('\n').includes('branch refs/heads/master'),'請先關閉使用 master 的其他工作樹。');
git(['merge-base','--is-ancestor',stable,head]);
need(!git(['diff','--name-only',stable,head,'--','.openai','artifacts','staging']),'不可混入私人站台設定或測試包。');
const receipt='refs/pocketa/test-candidate';
if(live)need(head===pin&&ref(receipt)===pin,'請指定在此送測並驗收通過的完整提交。');
const tests=readdirSync('tests').filter(p=>p.endsWith('.test.mjs')).map(p=>'tests/'+p);
execFileSync(process.execPath,['--test',...tests],{stdio:'inherit'});
execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
clean();
need(ref('HEAD')===head&&ref('refs/heads/master')===stable,'建置過程中版本已改變。');
const local='artifacts/staging/';
const meta=JSON.parse(readFileSync(local+'version.json','utf8'));
need(meta.channel==='staging'&&meta.build===RELEASE.build&&!existsSync(local+'sw.js')&&
 !existsSync(local+'manifest.webmanifest'),'測試版建置或離線設定異常。');
for(const name of readdirSync('dist/assets')){
 need(readFileSync('dist/assets/'+name).equals(readFileSync(local+'assets/'+name)),'兩版資源不一致。');
}
if(!live){
 writeFileSync(local+'source.json',JSON.stringify({commit:head,...RELEASE})+'\n');
 git(['update-ref',receipt,head]);
 console.log('已備妥本機測試包 '+local+'，尚未上傳。僅部署到限擁有者存取的私人站。提交 '+head);
 process.exit(0);
}
git(['fetch','origin','refs/heads/master:refs/remotes/origin/master','refs/heads/gh-pages:refs/remotes/origin/gh-pages']);
const base=ref('origin/master'),pages=ref('origin/gh-pages');
// Local snapshots and GitHub can have different histories. Their stable trees
// must match exactly. Only a fresh, single-parent snapshot may leave this repo.
need(ref(base+'^{tree}')===ref(stable+'^{tree}'),'本機 master 與公開 master 內容不同，請先核對。');
need(RELEASE.build>JSON.parse(git(['show',pages+':version.json'])).build,'正式版建置編號必須遞增。');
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
 const site=files(pages),previous=files(base+':dist'),next=files(head+':dist');
 for(const [file,sha] of previous)need(site.get(file)===sha,'正式站與 master 不相符，請先核對 '+file);
 need(![...next.keys()].some(p=>p.startsWith('staging/')),'不允許把測試包放在正式站。');
 need(![...site.keys()].some(p=>p.startsWith('staging/')&&!['staging/index.html','staging/sw.js'].includes(p)),'請先移除公開測試包。');
 run(['read-tree',pages]);
 for(const file of previous.keys())if(!next.has(file))run(['update-index','--force-remove','--',file]);
 for(const [file,sha] of next)put(file,sha);
 const updated=run(['write-tree']);
 const tree=ref(head+'^{tree}');
 const release=run(['commit-tree',tree,'-p',base,'-m','Pocketa v'+RELEASE.version]);
 const commit=run(['commit-tree',updated,'-p',pages,'-m','Deploy Pocketa v'+RELEASE.version+' · '+release]);
 const synced=run(['commit-tree',tree,'-p',head,'-p',release,'-m','Sync released master into develop']);
 clean();
 need(ref('refs/heads/develop')===head&&ref('refs/heads/master')===stable,'分支已變更，已停止發布。');
 git(['push','--atomic','origin',release+':refs/heads/master',commit+':refs/heads/gh-pages'],{stdio:['ignore','pipe','inherit']});
 console.log('已推送 master 與 gh-pages。正式提交 '+release+'。請確認 Pages 部署成功。');
 // Both new local branch tips have the reviewed tree, so no checkout is needed.
 git(['update-ref','--stdin'],{input:[
  'update refs/heads/master '+release+' '+stable,
  'update refs/heads/develop '+synced+' '+head,''
 ].join('\n')});
}finally{rmSync(scratch,{recursive:true,force:true});}
