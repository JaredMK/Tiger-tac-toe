// The online presenter keeps done and flash together. A done result must not stop the replay frames.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* below */ }
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

test('Mystery Face questions fit phone screens and animate eliminated cards', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    for (const [width,height,n] of [[360,640,16],[360,640,20],[390,660,16],[430,844,16],[320,568,20]]) {
      const ctx = await browser.newContext({ viewport:{width,height},hasTouch:true,isMobile:true });
      await ctx.route('**/src/env.js', r => r.fulfill({contentType:'application/javascript',body:'window.TTC_ENV={};'}));
      await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
      await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard',JSON.stringify({done:true,quiet:true,n:9,speed:true,seen:{}})));
      const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
      await p.goto(base);await p.waitForSelector('[data-act="cpu-go"]');
      await p.evaluate(async n=>{
        const E=await import('/src/core/engine.js'),A=await import('/src/ui/app.js'),T=await import('/src/ui/turns.js');
        await (await import('/src/ui/views.js')).loadViews(['faces']);T.cpuStop();
        E.setTune('faces',{faces:n});
        const m=E.newMini('faces',E.makeRng('faces-browser'));
        Object.assign(A.state,{id:'faces-ui',screen:'mini',zoom:4,flash:null,done:null,winner:null,online:null,cpu:null,turn:'X',sc:null});
        A.state.squares[4]={mini:m,owner:null};A.state.setup.mode='two';
        (await import('/src/ui/render.js')).render();
      },n);
      await p.waitForSelector('.fcqboard');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(650);
      const measure=await p.evaluate(()=>{
        const g=document.querySelector('.g-fc'),r=g.getBoundingClientRect(),cards=[...document.querySelectorAll('.fcqcard')];
        return {n:cards.length,overflow:document.documentElement.scrollWidth>innerWidth,low:r.bottom>innerHeight+1,board:cards.every(c=>{const b=c.getBoundingClientRect();return b.width>35&&b.height>20}),body:document.querySelector('.scr.mini').scrollHeight>document.querySelector('.scr.mini').clientHeight+1};
      });
      assert.equal(measure.n,n);assert.equal(measure.overflow,false);assert.equal(measure.low,false);assert.equal(measure.body,false);assert.equal(measure.board,true);
      await p.screenshot({path:`/tmp/faces-board-${width}-${n}.png`});
      await p.locator('[data-act="fc-trait"]:not(:disabled)').first().tap();
      await p.locator('[data-act="fc-value"]:not(:disabled)').first().tap();
      assert.equal(await p.locator('[data-act="fc-send"]').isEnabled(),true);
      await p.locator('[data-act="fc-send"]').tap();
      await p.waitForSelector('.fcqcard.folding');
      const pose=()=>p.locator('.fcqcard.folding .fcqfront').first().evaluate(el=>getComputedStyle(el).transform);
      // The answer is a scene first (FACE_ASK): the faces fold only after it, so wait for the fold itself.
      const before=await pose();
      await p.waitForFunction(b=>{const el=document.querySelector('.fcqcard.folding .fcqfront');return el&&getComputedStyle(el).transform!==b;},before,{timeout:8000});
      const after=await pose();
      assert.notEqual(before,after,'card faces visibly fold after the answer');
      assert.match(await p.locator('.fcqans').first().textContent(),/YES!|NO!/);
      assert.deepEqual(errors,[]);
      await p.screenshot({path:`/tmp/faces-answer-${width}-${n}.png`});
      await p.evaluate(async()=>{
        const E=await import('/src/core/engine.js'),A=await import('/src/ui/app.js');
        const m=E.newMini('faces',E.makeRng('faces-guess'));m.tg.X=0;
        Object.assign(A.state,{id:'new-guess',screen:'mini',zoom:4,flash:null,done:null,winner:null,turn:'X',lock:null,lockBy:null});
        A.state.squares[4]={mini:m,owner:null};(await import('/src/ui/render.js')).render();
      });
      await p.locator('[data-act="fc-mode"][data-mode="guess"]').tap();
      await p.locator('[data-act="fc-choose"][data-i="0"]').tap();
      await p.locator('[data-act="fc-send"]').tap();
      assert.equal(await p.evaluate(()=>window.state.squares[4].owner),'X','explicit correct guess claims the square');
      await ctx.close();
    }
  } finally { await browser.close();await new Promise(ok=>srv.close(ok)); }
});
