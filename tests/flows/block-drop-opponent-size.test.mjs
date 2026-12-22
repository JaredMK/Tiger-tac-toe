// Battle controls and the opponent's rising garbage in a real phone browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let chromium; try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }
const MIME = { '.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml' };
async function serve() {
 const server=http.createServer((q,r)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p==='/')p='/index.html';const f=path.join(ROOT,p);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));return server;
}
test('Block Drop gives the opponent a larger square-cell board with tight labels and reachable controls', { skip: !chromium && 'Playwright is not installed' }, async () => {
 const server=await serve(), browser=await chromium.launch(process.env.PW_CHROMIUM?{executablePath:process.env.PW_CHROMIUM}:{});
 try {
  for (const [width,height] of [[320,568],[360,640],[390,660],[390,844],[430,932]]) {
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true});
   await ctx.route('**/src/env.js',r=>r.fulfill({contentType:'application/javascript',body:'window.TTC_ENV={};'}));
   await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/,r=>r.abort());
   await ctx.addInitScript(()=>localStorage.setItem('tiger-tac-toe.v4.onboard',JSON.stringify({done:true,quiet:true,n:9,speed:true,seen:{}})));
   const p=await ctx.newPage();await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForSelector('[data-act="cpu-go"]');await p.tap('[data-act="cpu-go"]');await p.tap('[data-act="start"]');await p.waitForFunction(()=>window.state.screen==='board'&&!document.querySelector('.vsintro'));
   for (const [cols,rows] of [[6,14],[4,20],[8,8]]) {
    await p.evaluate(async ([cols,rows])=>{
     const E=await import('/src/core/engine.js');await(await import('/src/ui/views.js')).loadViews(['blocks']);
     E.setTune('blocks',{battleCols:cols,battleRows:rows});const mini=E.newMini('blocks',E.makeRng('opponent-size'));E.setTune('blocks',null);
     const s=window.state;s.squares[4]={mini,owner:null};Object.assign(s,{screen:'mini',zoom:4,turn:'X',cpu:null,flash:null,done:null,spot:null});s.names={X:'You',O:'Computer'};window.render();
    },[cols,rows]);
    await p.waitForTimeout(650);
    const layout=await p.evaluate(()=>{
     const rail=document.querySelector('.bdopponent'), well=rail.querySelector('.bdopwell'), name=rail.querySelector(':scope > b'), label=rail.querySelector(':scope > small');
     const r=e=>e.getBoundingClientRect().toJSON(), style=getComputedStyle(well);
     return {main:r(document.querySelector('.bdwell')),rail:r(rail),well:r(well),name:r(name),label:r(label),contentW:parseFloat(style.width),contentH:parseFloat(style.height),children:[...rail.children].map(r),controls:[...document.querySelectorAll('.bdctl.battle > button')].map(e=>({act:e.dataset.act,wide:e.scrollWidth>e.clientWidth+1,...r(e)})),frame:r(document.querySelector('.gwrap')),hold:r(document.querySelector('[data-act="bd-hold"]')),drop:r(document.querySelector('[data-act="bd-drop"]')),scroll:document.documentElement.scrollWidth>innerWidth};
    });
    assert.ok(layout.well.width<=layout.rail.width+1,'opponent board stays inside its rail');
    assert.ok(layout.main.right<=layout.rail.x+1,'opponent rail does not overlap the active board');
    assert.ok(layout.name.height>=12,`opponent name stays visible ${width} ${cols}x${rows}`);
    assert.ok(Math.abs(layout.well.y-layout.name.bottom-3)<1,'name is just above the board');
    assert.ok(Math.abs(layout.label.y-layout.well.bottom-3)<1,'Opponent label is just below the board');
    assert.ok(Math.abs(layout.contentW/cols-layout.contentH/rows)<.03,'opponent cells stay square');
    assert.equal(layout.scroll,false);
    assert.ok(layout.drop.bottom<=height+1);
    assert.ok(layout.hold.width>=44&&layout.hold.height>=44);
    assert.deepEqual(layout.controls.map(c=>c.act),['bd-hold','bd-left','bd-turn','bd-right','bd-drop'],'the controls share one row, Hold first and Drop last');
    for(const c of layout.controls){
     assert.ok(Math.abs(c.width-layout.drop.width)<1&&Math.abs(c.height-layout.drop.height)<1&&Math.abs(c.y-layout.drop.y)<1,`${c.act} is the same size as Drop and on its line`);
     assert.ok(!c.wide,`${c.act}'s words fit in it at ${width}`);
     assert.ok(c.x>=layout.frame.x&&c.right<=layout.frame.right,'inside the frame');
    }
    for(let i=0;i<layout.children.length;i++){
     assert.ok(layout.children[i].bottom<=layout.rail.bottom+1,'right-rail controls stay in their allotted area');
     if(i)assert.ok(layout.children[i].y>=layout.children[i-1].bottom,'right-rail items do not overlap');
    }
    if(cols===6&&rows===14){
     const minimum=height===568?85:height===640?155:height===660?175:190;
     assert.ok(layout.well.height>=minimum,`larger opponent preview at ${width}x${height}: ${layout.well.height}`);
     console.log('opponent board',width,height,layout.well.width.toFixed(1)+'x'+layout.well.height.toFixed(1),'label gaps 3px');
     await p.screenshot({path:`/tmp/block-drop-opponent-${width}-${height}.png`});
    }
   }
   await ctx.close();
  }
 } finally {await browser.close();await new Promise(ok=>server.close(ok));}
});
