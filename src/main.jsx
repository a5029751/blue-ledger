import {createRoot} from 'react-dom/client';
import App from './App.jsx';
import './style.css';
import {createJournal,captureErrors} from './journal.js';
import {createReporter,SHARE_KEY} from './reporting.js';
const reporter=document.querySelector('meta[name="pocketa-analytics"][content="aggregate-v1"]')
 ?createReporter(localStorage):null;
window.addEventListener('storage',e=>{if(e.key===SHARE_KEY||e.key===null)reporter?.refresh();});
const journal=createJournal(undefined,reporter);
captureErrors(window,journal);
createRoot(document.getElementById('root'),{
 onRecoverableError:e=>journal.error('render',e)
}).render(<App journal={journal}/>);
