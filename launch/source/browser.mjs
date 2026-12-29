import {spawn} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
export async function open(url,w=1080,h=1080){
 const root=os.homedir()+'/Library/Caches/ms-playwright/chromium_headless_shell-1254/';
 const dir=root+'chrome-headless-shell-mac-arm64',bin=dir+'/chrome-headless-shell';
 const prof=fs.mkdtempSync(path.join(os.tmpdir(),'cdp-'));
 const p=spawn(bin,['--remote-debugging-port=0','--user-data-dir='+prof,'--hide-scrollbars','--allow-file-access-from-files',`--window-size=${w},${h}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
 const ws=await new Promise(r=>{let s='';p.stderr.on('data',d=>{s+=d;const m=s.match(/ws:\/\/\S+/);if(m)r(m[0])})});
 const port=new URL(ws).port,t=(await(await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x=>x.type==='page');
 const k=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>k.onopen=r);let id=0;const q=new Map();
 k.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){q.get(m.id)(m);q.delete(m.id)}};
 const send=(method,params={})=>new Promise((r,j)=>{q.set(++id,m=>m.error?j(new Error(JSON.stringify(m.error))):r(m.result));k.send(JSON.stringify({id,method,params}))});
 const ev=async x=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails).slice(0,800));return r.result.value};
 await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url});await new Promise(r=>setTimeout(r,1500));
 const shot=async(q=92)=>Buffer.from((await send('Page.captureScreenshot',{format:'jpeg',quality:q})).data,'base64');
 return{send,ev,shot,close:()=>p.kill()};
}
