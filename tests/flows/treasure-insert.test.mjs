// Real CSS and touch regression for the Playtest controls on flipped cards.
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

test('Treasure key tips enter the lock and the inserted shaft passes behind its face', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    for (const width of [360,390,430]) {
      const ctx = await browser.newContext({ viewport:{ width, height:844 }, isMobile:true, hasTouch:true });
      await ctx.route('**/src/env.js', r => r.fulfill({ contentType:'application/javascript', body:'window.TTC_ENV={};' }));
      await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
      await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({done:true,quiet:true,n:9,speed:true,seen:{}})));
      const p = await ctx.newPage();
      await p.goto(base); await p.waitForSelector('[data-act="cpu-go"]');
      for (const key of [4,5,11]) {
        const result = await p.evaluate(async key => {
          const E=await import('/src/core/engine.js'), V=await import('/src/games/treasure/view.js');
          const m=E.newMini('treasure',E.makeRng('insert-check'));
          m.order=[0,1,2,3,4,5,6,7,8,9,10,11]; m.answer=key;
          E.applyMove(m,'X',key,E.makeRng('hit'));
          const f={treasure:m.last};
          document.querySelector('#app').innerHTML='<main class="scr mini"><div class="gwrap" style="--gw:calc(100vw - 30px);--gh:620px">'+V.screen({},f,null,m,false,true,f,null,null,null,null,'X')+'</div></main>';
          const animations=document.getAnimations(); for(const a of animations){a.pause();a.currentTime=420;}
          const tip=document.querySelector('.tkattempt-advance > g > svg > g'), rim=document.querySelector('.tkinsertion-rim');
          const position=()=>({ tip:new DOMPoint(0,83).matrixTransform(tip.getScreenCTM()).x, hole:new DOMPoint(0,0).matrixTransform(rim.getScreenCTM()).x });
          const before=position();
          for(const a of animations)a.currentTime=600;
          const seated=position(), clip=document.querySelector('.tkattempt clipPath rect');
          return {before,seated,clipRight:+clip.getAttribute('x') + +clip.getAttribute('width'),advance:getComputedStyle(document.querySelector('.tkattempt-advance')).transform};
        },key);
        assert.ok(result.before.tip < result.before.hole-1, `${width}px key${key} starts outside`);
        assert.ok(result.seated.tip > result.seated.hole+1, `${width}px key${key} enters the lock`);
        assert.equal(result.clipRight,0,'the inserted shaft is occluded at the fixed lock plane');
      }
      // Automatic last-key opens use the same insertion with their own delayed timeline.
      const automatic = await p.evaluate(async () => {
        const E=await import('/src/core/engine.js'), V=await import('/src/games/treasure/view.js');
        const m=E.newMini('treasure',E.makeRng('last')); m.order=[0,1,2,3];
        const l={by:'X',key:2,auto:3,wrong:'clunk',prize:'steak',t:{insert:600,result:1600,open:3400,end:6000}};
        return V.screen({}, {treasure:l},null,m,false,true,{treasure:l},null,null,null,null,'X');
      });
      assert.match(automatic,/tkattempt auto/);
      await ctx.close();
    }
  } finally { await browser.close(); await new Promise(ok=>srv.close(ok)); }
});
