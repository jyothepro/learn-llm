// Draws every frame of video.html and joins them:  node launch/source/render.mjs
// Needs ffmpeg and Playwright's Chromium. For single pictures, name a folder and times in seconds:  node launch/source/render.mjs /tmp 0 20.5
import {open} from './browser.mjs';import {spawn} from 'node:child_process';import {writeFileSync} from 'node:fs';import {fileURLToPath} from 'node:url';
const here=n=>fileURLToPath(new URL(n,import.meta.url)),b=await open(new URL('video.html',import.meta.url).href),FPS=30;
await b.ev('Promise.all(["600 40px Fredoka","600 36px \\"Nunito Sans\\""].map(f=>document.fonts.load(f))).then(r=>{if(r.some(x=>!x.length))throw Error("fonts missing")})');
const times=process.argv.slice(3).map(Number),frame=async t=>{await b.ev(`render(${t})`);return b.shot(95)};
if(times.length)for(const t of times)writeFileSync(`${process.argv[2]}/f${t}.jpg`,await frame(t));
else{const n=FPS*await b.ev('DUR'),f=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',FPS,'-c:v','mjpeg','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv','-c:v','libx264','-preset','slow','-crf','16','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',here('../tictactoe-vs-glm.mp4')],{stdio:['pipe','inherit','inherit']});
 for(let i=0;i<n;i++)if(!f.stdin.write(await frame(i/FPS)))await new Promise(r=>f.stdin.once('drain',r));f.stdin.end();await new Promise(r=>f.on('close',r))}
b.close();
