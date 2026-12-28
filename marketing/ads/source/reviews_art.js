// The pictures for the friends' texts ad: REPO=<the game's repo> node reviews_art.js (after art.js: it uses rivalry_end.png)
const {chromium}=require('playwright'),{fonts}=require((process.env.REPO||require('path').resolve(__dirname,'../../..'))+'/scripts/make-share-images.js');
const S=require('./reviews.json').scenes,GOLD='#f7c52b',INK='#17130f';
const leaf=(()=>{let g='';for(let i=0;i<9;i++){const a=(100+i*17)*Math.PI/180,x=150+118*Math.cos(a),y=130+118*Math.sin(a),d=100+i*17+90;for(const o of [-38,38])g+=`<ellipse cx="${x}" cy="${y}" rx="20" ry="7.5" transform="rotate(${d+o} ${x} ${y}) translate(16 0)"/>`}return g})();
const laurel=f=>`<svg viewBox="0 0 170 270" style="width:150px;height:238px;flex:none;${f?'transform:scaleX(-1)':''}"><g fill="${GOLD}" stroke="${INK}" stroke-width="7" paint-order="stroke fill">${leaf}</g></svg>`;
const pg=b=>`<!doctype html><meta charset=utf-8><style>${fonts} i{visibility:hidden;font-style:normal} *{box-sizing:border-box;margin:0}body{width:1080px;height:1920px;position:relative;overflow:hidden;background:transparent;text-align:center}
.w{position:absolute;left:0;right:0;top:250px;height:1010px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:58px}
.t{-webkit-text-stroke:12px ${INK};paint-order:stroke fill;font-family:Bangers;color:${GOLD};letter-spacing:5px;line-height:1;white-space:pre-line}
.b{background:#fff8e8;color:${INK};border-radius:64px;padding:48px 56px;max-width:920px;font-family:'Comic Neue';font-weight:700;line-height:1.14;position:relative;text-align:left;text-wrap:balance}
.b svg{position:absolute;left:34px;bottom:-44px;width:80px;height:60px}</style>${b}`;
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1080,height:1920}});
const shot=async(h,f)=>{await p.setContent(pg(h));await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(150);console.log(f,JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('.b,.t')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom].map(Math.round)}))));await p.screenshot({path:f,omitBackground:true})};
for(const [i,s] of S.entries()){
 if(s.q)await shot(`<div class=w><div style="display:flex;align-items:center;justify-content:center;gap:26px">${laurel()}<div class=t style="font-size:${s.top?92:80}px;min-width:300px">${s.top||'A REAL\nTEXT'}</div>${laurel(1)}</div>
 <div class=b style="font-size:${s.s}px">“${s.q[0]}${s.review?'':'”'}<svg viewBox="0 0 80 60"><path d="M14 0 Q18 34 0 56 Q44 50 62 0Z" fill="#fff8e8"/></svg></div><div class=t style="font-size:68px">${s.review?`<span style="font-family:sans-serif;font-size:92px;letter-spacing:12px">${s.q[1]}</span>`:'— '+s.q[1]}</div></div>`,`rv_${i}.png`);
 if(s.o)await shot(`<div class=w><div style="display:flex;align-items:center;justify-content:center;gap:8px"><div style="zoom:1.12;margin-right:-10px;${s.burst?"display:none":""}">${laurel()}</div><div class=t style="font-size:${s.s||246}px;line-height:.98;letter-spacing:4px;color:#fff8e8;-webkit-text-stroke:26px ${INK};paint-order:stroke fill;filter:drop-shadow(9px 11px 0 ${INK})">${s.o}</div><div style="zoom:1.12;margin-left:-10px;${s.burst?"display:none":""}">${laurel(1)}</div></div></div>`,`rv_${i}.png`);
 if(s.p)await shot(`<div class=w><div class=t style="font-size:${s.s||112}px;line-height:1.1;width:920px;color:#fff8e8;letter-spacing:3px;text-wrap:balance">${s.p}</div></div>`,`rv_${i}.png`);}
await shot(`<div class=t style="position:absolute;left:0;right:0;top:262px;font-size:68px;letter-spacing:10px">TIC TAC CHAOS</div>`,'rv_head.png');
await b.close()})();
