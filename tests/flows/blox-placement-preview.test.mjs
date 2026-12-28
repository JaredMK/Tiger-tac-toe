// A real filled anchor, local-only preview, and complete clear highlighting on both board sizes.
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
  const server = http.createServer((q,r) => { let p = decodeURIComponent(new URL(q.url,'http://x').pathname); if(p === '/') p = '/index.html'; const f = path.join(ROOT,p); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();} r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r); });
  await new Promise(ok => server.listen(0,'127.0.0.1',ok)); return server;
}
test('Blocks previews every L orientation from a filled marked block and confirms only with Place', { skip: !chromium && 'Playwright is not installed' }, async () => {
  const server = await serve(), browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath:process.env.PW_CHROMIUM } : {});
  try {
    for (const [width,height] of [[320,568],[390,660]]) {
      const ctx = await browser.newContext({ viewport:{width,height}, hasTouch:true, isMobile:true });
      await ctx.route('**/src/env.js',r=>r.fulfill({contentType:'application/javascript',body:'window.TTC_ENV={};'}));
      await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/,r=>r.abort());
      await ctx.addInitScript(()=>localStorage.setItem('tiger-tac-toe.v4.onboard',JSON.stringify({done:true,quiet:true,n:9,speed:true,seen:{}})));
      const p = await ctx.newPage(), errors=[]; p.on('pageerror',e=>errors.push(e.message));
      await p.goto(`http://127.0.0.1:${server.address().port}`); await p.waitForSelector('[data-act="cpu-go"]');
      await p.tap('[data-act="cpu-go"]');await p.tap('[data-act="start"]');await p.waitForFunction(()=>window.state.screen==='board'&&!document.querySelector('.vsintro'));
      const install = async (n, rotation = 0, clear = false) => p.evaluate(async ({n,rotation,clear}) => {
        const E=await import('/src/core/engine.js'), R=await import('/src/games/blox/rules.js');
        await(await import('/src/ui/views.js')).loadViews(['blox']);
        E.setTune('blox',{board:n,maxSize:clear?1:3});const mini=E.newMini('blox',E.makeRng('preview-'+n));E.setTune('blox',null);mini.cells.fill(null);
        const shape=clear?R.SHAPES[0]:R.SHAPES.filter(s=>s.fam===3)[rotation];
        let k=-1;for(let seed=0;seed<10000;seed++){mini.seed=seed;const offer=R.bloxOffer(mini);k=offer.indexOf(shape.id);if(k>=0)break;}
        if(k<0)throw Error('No fixture offer');
        if(clear)for(const cell of new Set(['r','c','b'].flatMap(kind=>R.bloxLine(kind,0,n))))if(cell!==0)mini.cells[cell]='N';
        Object.assign(window.state,{screen:'mini',zoom:4,turn:'X',cpu:null,flash:null,done:null,spot:null,lock:null,winner:null,id:'preview-'+n+'-'+rotation+'-'+clear});
        window.state.squares[4]={mini,owner:null};window.render();return k;
      },{n,rotation,clear});
      for (const n of [6,9]) for (let rotation=0;rotation<4;rotation++) {
        const k=await install(n,rotation);await p.waitForTimeout(120);await p.tap(`[data-act="bx-pick"][data-k="${k}"]`);
        const emptyColors=await p.locator('.bxc:not(.f)').evaluateAll(es=>[...new Set(es.map(e=>getComputedStyle(e).backgroundColor))]);
        assert.equal(emptyColors.length,1,'every empty cell is one color (pale glass since the 28 December 2026 design pass; white before): '+emptyColors.join(' | '));
        const center=Math.floor(n/2)*n+Math.floor(n/2), before=await p.evaluate(()=>window.state.moves);
        await p.tap(`.bxc[data-i="${center}"]`);
        assert.equal(await p.locator(`.bxc[data-i="${center}"].gh.anchor`).count(),1,`${n}/${rotation}: touched square is an actual block`);
        assert.equal(await p.locator('.bxc.gh').count(),3);
        assert.equal(await p.locator('.bxc.gh.bad').count(),0);
        assert.equal(await p.evaluate(()=>window.state.squares[4].mini.cells.some(Boolean)),false,'preview does not place blocks');
        assert.equal(await p.evaluate(()=>window.state.moves),before);
        if(rotation===0){
          const from=await p.locator(`.bxc[data-i="${center}"]`).boundingBox(), to=await p.locator(`.bxc[data-i="${center+1}"]`).boundingBox();
          await p.mouse.move(from.x+from.width/2,from.y+from.height/2);await p.mouse.down();await p.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:6});await p.mouse.up();
          assert.equal(await p.locator(`.bxc[data-i="${center+1}"].gh.anchor`).count(),1,'drag follows the marked block');
        }
        await p.tap('.bxc[data-i="0"]');
        assert.equal(await p.locator('.bxc.gh').count(),3,'edge clamp retains the entire piece');
        assert.equal(await p.locator('.bxc.gh.anchor').count(),1);
        const landing=await p.locator('.bxc.gh').evaluateAll(es=>es.map(e=>Number(e.dataset.i)).sort((a,b)=>a-b));
        await p.evaluate(cell=>{window.state.squares[4].mini.cells[cell]='N';window.render();},landing[0]);
        assert.equal(await p.locator('.bxc.gh.bad').count(),3);
        assert.equal(await p.locator('.bxgo').isDisabled(),true);
        await p.evaluate(cell=>{window.state.squares[4].mini.cells[cell]=null;window.render();},landing[0]);
        assert.equal(await p.locator('.bxgo').isEnabled(),true);
        if(width===390&&n===9&&rotation===3)await p.screenshot({path:'/tmp/blox-filled-anchor.png'});
        await p.tap('.bxgo');await p.waitForFunction(before=>window.state.moves===before+1,before);
        const placed=await p.evaluate(()=>window.state.squares[4].mini.cells.flatMap((v,i)=>v==='X'?[i]:[]));
        assert.deepEqual(placed,landing,'Place commits exactly the preview');
      }
      for (const n of [6,9]) {
        await install(n,0,true);await p.tap('.bxc[data-i="0"]');
        const result=await p.evaluate(async()=>{const R=await import('/src/games/blox/rules.js'),n=R.bloxCfg(window.state.squares[4].mini).n;return {expected:[...new Set(['r','c','b'].flatMap(k=>R.bloxLine(k,0,n)))].sort((a,b)=>a-b),actual:[...document.querySelectorAll('.bxc.will')].map(e=>Number(e.dataset.i)).sort((a,b)=>a-b),colors:[...new Set([...document.querySelectorAll('.bxc.will')].map(e=>getComputedStyle(e).backgroundColor))],ghost:document.querySelector('.bxc[data-i="0"]').className,bottom:document.querySelector('.bxgo').getBoundingClientRect().bottom,scroll:document.documentElement.scrollWidth>innerWidth};});
        assert.deepEqual(result.actual,result.expected);assert.match(result.ghost,/gh.*will/);assert.equal(result.colors.length,1,'occupied cells and incoming ghost share the full green clear preview');assert.equal(result.scroll,false);assert.ok(result.bottom<=height+1);
        if(width===390&&n===9)await p.screenshot({path:'/tmp/blox-full-green-preview.png'});
      }
      assert.deepEqual(errors,[]);await ctx.close();
    }
  } finally { await browser.close();await new Promise(ok=>server.close(ok)); }
});
