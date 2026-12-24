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
test('battle controls fit phones and garbage visibly rises before the top-out result', { skip: !chromium && 'Playwright is not installed' }, async()=>{
 const server=await serve(),base='http://127.0.0.1:'+server.address().port,b=await chromium.launch(process.env.PW_CHROMIUM?{executablePath:process.env.PW_CHROMIUM}:{});
 try{for(const [width,height] of [[320,568],[390,660],[390,844]]){
  const ctx=await b.newContext({viewport:{width,height},hasTouch:true,isMobile:true});
  await ctx.route('**/src/env.js',r=>r.fulfill({contentType:'application/javascript',body:'window.TTC_ENV={};'}));await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/,r=>r.abort());
  await ctx.addInitScript(()=>localStorage.setItem('tiger-tac-toe.v4.onboard',JSON.stringify({done:true,quiet:true,n:9,speed:true,seen:{}})));
  const p=await ctx.newPage();await p.goto(base);await p.waitForSelector('[data-act="cpu-go"]');await p.tap('[data-act="cpu-go"]');await p.tap('[data-act="start"]');await p.waitForFunction(()=>window.state.screen==='board'&&!document.querySelector('.vsintro'));
  await p.evaluate(async()=>{await(await import('/src/ui/views.js')).loadViews(['blocks']);const s=window.state;s.squares[4]={mini:window.newMini('blocks',window.makeRng('battle-ui')),owner:null};s.screen='mini';s.zoom=4;s.turn='X';s.cpu=null;s.flash=null;s.done=null;s.spot=null;window.render()});
  await p.waitForSelector('.g-bd.battle');await p.waitForFunction(()=>{const e=document.querySelector('.bdopwell');return Math.abs(e.getBoundingClientRect().width-e.offsetWidth)<1});
  await p.waitForTimeout(700);
  const oldWell=await p.evaluate(()=>{const m=window.state.squares[4].mini;m.v=3;window.render();return document.querySelector('.bdwell').getBoundingClientRect().toJSON()});
  await p.evaluate(()=>{window.state.squares[4].mini.v=4;window.render()});await p.waitForTimeout(200);
  const layout=await p.evaluate(()=>({scroll:document.documentElement.scrollWidth>innerWidth,drop:document.querySelector('[data-act="bd-drop"]').getBoundingClientRect().bottom,buttons:[...document.querySelectorAll('.bdctl.battle button')].map(e=>[e.offsetWidth,e.offsetHeight]),count:document.querySelector('.bdnx').textContent,well:document.querySelector('.bdwell').getBoundingClientRect().toJSON(),hold:document.querySelector('[data-act="bd-hold"]').getBoundingClientRect().toJSON()}));
  assert.equal(layout.scroll,false);assert.ok(layout.drop<=height+2);assert.ok(layout.buttons.every(([w,h])=>w>=44&&h>=44));assert.match(layout.count,/3 left/);
  assert.ok(layout.hold.width>=44&&layout.hold.height>=44);
  console.log('Block Drop active well',width,height,'before',oldWell.width,oldWell.height,'after',layout.well.width,layout.well.height);
  assert.ok(layout.well.width>=oldWell.width*1.25,'active board should become substantially larger');
  await p.screenshot({path:`/tmp/blocks-hold-${width}-${height}.png`});
  await p.tap('[data-act="bd-hold"]');await p.waitForFunction(()=>window.state.squares[4].mini.held.X!=null&&!window.state.flash);
  assert.equal(await p.evaluate(()=>window.state.squares[4].mini.k.X),0);assert.match(await p.locator('.bdnx').textContent(),/3 left/);assert.equal(await p.locator('[data-act="bd-hold"]').isEnabled(),false);
  const col=()=>p.evaluate(()=>Number(document.querySelector('.bdc.ghost').style.getPropertyValue('--x')));
  const before=await col();await p.tap('[data-act="bd-left"]');assert.ok(await col()<=before);await p.tap('[data-act="bd-right"]');assert.equal(await col(),before);
  await p.tap('[data-act="bd-drop"]');await p.waitForFunction(()=>window.state.squares[4].mini.k.X===1&&!window.state.flash);
  assert.equal(await p.locator('[data-act="bd-hold"]').isEnabled(),true);
  assert.match(await p.locator('.bdnx').textContent(),/2 left/);assert.equal(await p.locator('[data-act="bd-end"]').count(),0,'no End turn: every piece is dropped');
  const pocket=await p.evaluate(()=>{const m=window.state.squares[4].mini;return {current:m.current.X,held:m.held.X}});
  await p.tap('[data-act="bd-hold"]');await p.waitForSelector('.bdpocket.swapped');
  assert.match(await p.locator('.bdline').textContent(),/Pieces swapped/);
  await p.waitForFunction(()=>!window.state.flash);
  assert.deepEqual(await p.evaluate(()=>{const m=window.state.squares[4].mini;return {current:m.current.X,held:m.held.X,k:m.k.X,left:m.run.left}}),{current:pocket.held,held:pocket.current,k:1,left:2});
  // The landing outline is whole and clear of the frame on the floor; a drop that fills a row says so, theirs shows the junk; the last piece says it is the last.
  const hints=await p.evaluate(()=>{const s=window.state,m=s.squares[4].mini,keep=JSON.stringify(m),look=()=>({line:document.querySelector('.bdline').textContent,full:document.querySelectorAll('.bdfull').length,soon:document.querySelector('.bdsoon')?.style.getPropertyValue('--n')||'',next:document.querySelector('.bdnx').textContent});
   m.current.X=4;m.grid.X=m.grid.X.map((r,y)=>r.map((_,x)=>y<1&&x>3?5:0));m.run={by:'X',left:2};window.render();document.querySelector('.bdcol[data-c="0"]').click();
   const on=look(),well=document.querySelector('.bdwell').getBoundingClientRect(),g=[...document.querySelectorAll('.bdc.ghost')],low=Math.max(...g.map(e=>e.getBoundingClientRect().bottom)),floor=g.every(e=>parseFloat(getComputedStyle(e).borderBottomWidth)>=2);
   m.grid.X[0][6]=0;m.run.left=1;window.render();const off=look();s.squares[4].mini=JSON.parse(keep);window.render();return {on,off,clear:well.bottom-low,floor}});
  assert.match(hints.on.line,/Clears 1 row, sends 2 junk!/);assert.equal(hints.on.full,1);assert.equal(hints.on.soon,'2');assert.match(hints.on.next,/2 left/);
  assert.equal(hints.off.line,'');assert.equal(hints.off.full,0);assert.equal(hints.off.soon,'');assert.match(hints.off.next,/Last\s*piece/);
  assert.ok(hints.clear>=3.5,'the outline stands clear of the floor');assert.ok(hints.floor,'its bottom side is drawn');
  // Still held to the square with pieces left; the two still owed (the hold used up none) end the turn.
  await p.tap('[data-act="bd-drop"]');await p.waitForFunction(()=>window.state.squares[4].mini.k.X===2&&!window.state.flash);
  assert.deepEqual(await p.evaluate(()=>{const m=window.state.squares[4].mini;return [window.state.turn,m.run.by,m.run.left]}),['X','X',1]);
  await p.tap('[data-act="bd-drop"]');await p.waitForFunction(()=>window.state.turn==='O'&&!window.state.squares[4].mini.run&&!window.state.flash);
  // Replay a recorded attack while the engine also holds a completed result.
  await p.evaluate(async()=>{const s=window.state;s.screen='mini';s.zoom=4;s.turn='X';const m=s.squares[4].mini,was=m.grid.O.map(r=>r.slice());was[0][0]=5;const after=was.map(r=>r.slice());after.pop();after.pop();after.unshift(after[0].map((_,i)=>i===2?0:30),after[0].map((_,i)=>i===3?0:30));m.grid.O=after;m.sent.X=2;const bd={battle:true,by:'X',kind:4,was:m.grid.X.map(r=>r.slice()),at:[[0,0]],cleared:[0],over:false,junk:2,enemyWas:was,enemyAfter:after,topped:null,sentFrom:0,sentTo:2,from:0,to:1,left:4};s.flash={kind:'move',type:'blocks',square:4,by:'X',bd};s.done={};(await import('/src/ui/fx.js')).startFx('move',s.flash);window.render()});
  await p.waitForSelector('.bdopwell .lift');const first=await p.locator('.bdopwell .lift').first().evaluate(e=>getComputedStyle(e).transform);
  await p.waitForTimeout(1000);const last=await p.locator('.bdopwell .lift').first().evaluate(e=>getComputedStyle(e).transform);assert.notEqual(first,last);
  await p.evaluate(async()=>{const f=window.state.flash;f.bd.hit=true;f.bd.topped='O';(await import('/src/ui/fx.js')).startFx('move',f);window.render()});
  assert.match(await p.locator('.bdline').textContent(),/O topped out/);assert.equal(await p.locator('.bdopwell.topped').count(),1);assert.equal(await p.locator('.bdc.bust').count(),0);
  await ctx.close();
 }}finally{await b.close();await new Promise(ok=>server.close(ok))}
});
