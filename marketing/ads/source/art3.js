// Backgrounds (rays turning: 90 frames, one loop), captions and end card layers (1080x1920). node art3.js [bg]
const {chromium}=require('playwright'),{toonX,toonO,svg,chaos,fonts}=require((process.env.REPO||require('path').resolve(__dirname,'../../..'))+'/scripts/make-share-images.js');
const S=require('./ads3.json'),INK='#17130f',RED='#e0312e',YEL='#f7c52b',[x,y,w,h]=S.card,N=90;
const rays=(a=3,c='50% 45%')=>`<div style="position:absolute;inset:-60%;background:repeating-conic-gradient(from ${a}deg at ${c},rgba(255,255,255,.13) 0 7.5deg,transparent 7.5deg 15deg)"></div><div style="position:absolute;inset:0;background:radial-gradient(rgba(22,18,16,.13) 24%,transparent 27%) 0 0/20px 20px"></div>`;
const pg=(b,c='')=>`<!doctype html><meta charset=utf-8><style>${fonts} *{box-sizing:border-box;margin:0}body{width:1080px;height:1920px;overflow:hidden;position:relative;font-family:Bangers;text-align:center;${c}}
.c{position:absolute;left:30px;right:30px;display:flex;align-items:center;justify-content:center;letter-spacing:2px;line-height:1.0;color:${INK};transform:rotate(-2deg);white-space:pre-line}
.c span{display:inline-block;background:#fff8e8;border:9px solid ${INK};box-shadow:12px 12px 0 ${INK};padding:20px 40px 10px;transform:skewX(-4deg)}
svg{width:100%;height:100%;overflow:visible}.ct{font-family:Bangers;fill:${RED};stroke:${INK};stroke-width:7;paint-order:stroke fill;letter-spacing:4px}
.a{position:absolute}.box{display:inline-block;border:8px solid ${INK};box-shadow:10px 10px 0 ${INK};color:${INK};background:${YEL};padding:12px 40px 8px;letter-spacing:2px;transform:skewX(-5deg)}</style>${b}`;
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1080,height:1920}});
const shot=async(html,f,t)=>{await p.setContent(html);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(120);const o=await p.evaluate(()=>[...document.querySelectorAll('.c span,.box,.m')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom].map(Math.round)}));if(o.length)console.log(f,JSON.stringify(o));await p.screenshot({path:'art/'+f,omitBackground:t})};
if(process.argv[2]!=='nobg'){
 await p.setContent(pg(`<div id=r>${rays()}</div><div class=a style="left:${x-9}px;top:${y-9}px;width:${w+18}px;height:${h+18}px;background:${INK};box-shadow:12px 12px 0 ${INK}"></div>`,`background:${RED}`));
 for(let i=0;i<N;i++){await p.evaluate(a=>{document.querySelector('#r div').style.background=`repeating-conic-gradient(from ${a}deg at 50% 45%,rgba(255,255,255,.13) 0 7.5deg,transparent 7.5deg 15deg)`},3+15*i/N);await p.screenshot({path:`art/bg_${String(i).padStart(3,'0')}.png`})}
 const E=`background:linear-gradient(170deg,${RED} 0 58%,#e9a91c 58%)`;
 await p.setContent(pg(`<div id=r>${rays()}</div>`,E));
 for(let i=0;i<N;i++){await p.evaluate(a=>{document.querySelector('#r div').style.background=`repeating-conic-gradient(from ${a}deg at 50% 45%,rgba(255,255,255,.13) 0 7.5deg,transparent 7.5deg 15deg)`},3+15*i/N);await p.screenshot({path:`art/eb_${String(i).padStart(3,'0')}.png`})}
}
for(const [n,A] of Object.entries(S.ads)){
 for(const [i,[t,s]] of A.caps.entries())await shot(pg(`<div class=c style="top:270px;height:${y-270+36}px;font-size:${s}px"><span>${t}</span></div>`,'background:transparent'),`${n}_c${i}.png`,true);
 const T='background:transparent';
 await shot(pg(`<div class="a m" style="left:0;right:0;top:275px;font-size:190px;letter-spacing:8px;line-height:1;color:${YEL};-webkit-text-stroke:22px ${INK};paint-order:stroke fill;transform:rotate(-3deg)">TIC TAC</div>
 <div class=a style="left:215px;top:435px;width:650px;height:325px;transform:rotate(2deg)">${chaos}</div>`,T),n+'_e1.png',true);
 await shot(pg(`<div class=a style="left:95px;top:720px;width:190px;height:190px;transform:rotate(-10deg)">${svg(toonX())}</div><div class=a style="right:95px;top:720px;width:190px;height:190px;transform:rotate(9deg)">${svg(toonO())}</div>
 <div class="a m" style="left:0;right:0;top:${A.end[3]}px;font-size:${A.end[1]}px;line-height:1;letter-spacing:2px;color:#fff;-webkit-text-stroke:18px ${INK};paint-order:stroke fill;white-space:pre-line">${A.end[0]}</div>`,T),n+'_e2.png',true);
 await shot(pg(`<div class=a style="left:0;right:0;top:${A.end[2]}px"><span class=box style="font-size:96px">tictacchaos.com</span></div>
 <div class="a m" style="left:0;right:0;top:${A.end[2]+165}px;font-size:62px;letter-spacing:2px;color:#fff;-webkit-text-stroke:12px ${INK};paint-order:stroke fill">No download needed</div>`,T),n+'_e3.png',true);}
await b.close()})();
