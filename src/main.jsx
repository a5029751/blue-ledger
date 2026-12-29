import {createRoot} from 'react-dom/client';
import App from './App.jsx';
import './style.css';
import {createJournal,captureErrors} from './journal.js';
import {createReporter,SHARE_KEY} from './reporting.js';
import {declared,matchesChannel,staging} from './channel.js';

const root=document.getElementById('root');
if(!matchesChannel(location.href,declared)){
 root.textContent='頁面與版本不符，已暫停載入帳本。請連上網路並重新整理。';
}else{
 const reporter=!staging&&document.querySelector('meta[name="pocketa-analytics"][content="aggregate-v1"]')
  ?createReporter(localStorage):null;
 if(reporter)window.addEventListener('storage',e=>{if(e.key===SHARE_KEY||e.key===null)reporter.refresh();});
 const journal=createJournal(undefined,reporter);
 captureErrors(window,journal);
 createRoot(root,{onRecoverableError:e=>journal.error('render',e)}).render(<App journal={journal}/>);
}
