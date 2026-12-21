// The specific question choices are pictures of the board's own traits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const require=createRequire(import.meta.url), ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'../..');
let chromium;try{({chromium}=require('playwright'));}catch{/* skipped below */}
const MIME={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
async function serve(){const server=http.createServer((q,r)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p==='/')p='/index.html';const f=path.join(ROOT,p);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));return server;}

test('Mystery Face illustrated specifics keep text categories, fit phones and submit the selected question', {skip:!chromium&&'Playwright is not installed'}, async()=>{
 const server=await serve(), browser=await chromium.launch(process.env.PW_CHROMIUM?{executablePath:process.env.PW_CHROMIUM}:{});
 try{for(const [width,height] of [[320,568],[390,660],[430,932]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true});
  await ctx.route('**/src/env.js',r=>r.fulfill({contentType:'application/javascript',body:'window.TTC_ENV={};'}));await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/,r=>r.abort());
  await ctx.addInitScript(()=>localStorage.setItem('tiger-tac-toe.v4.onboard',JSON.stringify({done:true,quiet:true,n:9,speed:true,seen:{}})));
  const p=await ctx.newPage(), errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(`http://127.0.0.1:${server.address().port}`);await p.waitForSelector('[data-act="cpu-go"]');await p.tap('[data-act="cpu-go"]');await p.tap('[data-act="start"]');await p.waitForFunction(()=>window.state.screen==='board'&&!document.querySelector('.vsintro'));
  for(const faces of [9,16,20]){
   await p.evaluate(async faces=>{
    const E=await import('/src/core/engine.js');await(await import('/src/ui/views.js')).loadViews(['faces']);
    E.setTune('faces',{faces});const mini=E.newMini('faces',E.makeRng('illustrations-'+faces));E.setTune('faces',null);
    Object.assign(window.state,{id:'icons-'+faces,screen:'mini',zoom:4,turn:'X',cpu:null,flash:null,done:null,spot:null,lock:null,winner:null});window.state.squares[4]={mini,owner:null};window.render();
   },faces);
   await p.waitForTimeout(400);
   const controls=await p.locator('.fcqcontrols').boundingBox();
   assert.equal(await p.locator('.fcqoptions [data-act="fc-trait"]').count(),6);
   for(let trait=0;trait<6;trait++){
    await p.locator(`[data-act="fc-trait"][data-trait="${trait}"]`).tap();
    const buttons=p.locator('[data-act="fc-value"]');assert.equal(await buttons.count(),4);
    assert.equal(await buttons.locator('svg.fcqtraitart').count(),4);
    const layout=await buttons.evaluateAll(els=>els.map(e=>({text:e.textContent.trim(),label:e.getAttribute('aria-label'),r:e.getBoundingClientRect().toJSON(),svg:e.querySelector('svg').getBoundingClientRect().toJSON()})));
    for(const item of layout){assert.equal(item.text,'');assert.ok(item.label);assert.ok(item.r.height>=43.9,JSON.stringify(item));assert.ok(item.r.width>=44);assert.ok(item.r.bottom<=height+1);assert.ok(item.svg.x>=item.r.x&&item.svg.right<=item.r.right+1);assert.ok(item.svg.y>=item.r.y&&item.svg.bottom<=item.r.bottom+1);}
    const now=await p.locator('.fcqcontrols').boundingBox();assert.ok(Math.abs(now.y-controls.y)<1&&Math.abs(now.height-controls.height)<1,'specific pictures do not move the board');
    if(width===390&&faces===16)await p.screenshot({path:`/tmp/faces-question-trait-${trait}.png`});
    await p.locator('[data-act="fc-trait"][data-trait="-1"]').tap();
   }
   const fit=await p.evaluate(()=>({horizontal:document.documentElement.scrollWidth>innerWidth,game:document.querySelector('.g-fc').getBoundingClientRect().bottom,area:document.querySelector('.gwrap').getBoundingClientRect().bottom}));assert.equal(fit.horizontal,false);assert.ok(fit.game<=height+1&&fit.game<=fit.area+1,JSON.stringify(fit));
   await p.locator('[data-act="fc-trait"][data-trait="1"]').tap();const selected=p.locator('[data-act="fc-value"]:not(:disabled)').first();const value=Number(await selected.getAttribute('data-value'));const moves=await p.evaluate(()=>window.state.moves);
   await selected.tap();assert.equal(await selected.getAttribute('aria-pressed'),'true');assert.equal(await p.evaluate(()=>window.state.moves),moves,'previewing the illustrated question costs no turn');
   await p.locator('[data-act="fc-send"]').tap();await p.waitForFunction(moves=>window.state.moves===moves+1,moves);
   const result=await p.evaluate(()=>window.state.squares[4].mini.last);assert.equal(result.kind,'ask');assert.equal(result.trait,1);assert.equal(result.value,value);
   await p.evaluate(()=>{window.state.flash=null;window.state.done=null;});
  }
  assert.deepEqual(errors,[]);await ctx.close();
 }}finally{await browser.close();await new Promise(ok=>server.close(ok));}
});
