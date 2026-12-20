import test from 'node:test';
import assert from 'node:assert/strict';
const stub = () => new Proxy(function () {}, { get: (t,k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document','window','navigator','location','history','matchMedia','requestAnimationFrame','cancelAnimationFrame','Element','HTMLElement','CSS','AudioContext','Image','getComputedStyle']) Object.defineProperty(globalThis,k,{value:stub(),configurable:true,writable:true});
globalThis.localStorage = globalThis.sessionStorage = { getItem(){return null},setItem(){},removeItem(){} };
const E = await import('../../src/core/engine.js');
const V = await import('../../src/games/blocks/view.js');
const { state } = await import('../../src/ui/app.js');
const rng = () => E.makeRng('battle-ui');
const draw = (m, f = null, view = false) => V.screen({mini:m},f,null,m,view,!!f,f,false,null,null,false,f?.by || 'X');
test('battle shows both stack heights, junk sent and five remaining pieces without a line goal', () => {
 const m=E.newMini('blocks',rng());m.v=3;m.sent={X:3,O:2};m.grid.O[0][0]=30;
 const h=draw(m);
 assert.match(h,/5 left/);assert.match(h,/Stack/);assert.match(h,/junk sent/);assert.match(h,/bdopponent/);
 assert.doesNotMatch(h,/of \d+ rows cleared|class="pips"|Take it/);
 const tile=V.miniature(m);assert.match(tile,/tbd-battle/);assert.match(tile,/stacks: X 0 high, O 1 high/);assert.doesNotMatch(tile,/tpip/);
});
test('a garbage attack replays the previous opponent stack rising and new junk entering', () => {
 const m=E.newMini('blocks',rng());m.v=3;m.sent={X:1,O:0};
 const was=m.grid.O.map(r=>r.slice());was[0][0]=5;
 const after=m.grid.O.map(r=>r.slice());after[0]=after[0].map((_,i)=>i===2?0:30);after[1][0]=5;m.grid.O=after;
 const bd={battle:true,by:'X',kind:4,was:m.grid.X.map(r=>r.slice()),at:[[1,0]],cleared:[0],over:false,junk:1,enemyWas:was,enemyAfter:after,topped:null,sentFrom:0,sentTo:1,from:0,to:1,left:4};
 const h=draw(m,{by:'X',bd});assert.match(h,/junkin/);assert.match(h,/lift/);assert.match(h,/1 junk row sent/);
 const sounds=[];V.sounds({bd},(...x)=>sounds.push(x));assert(sounds.some(x=>x[0]==='bdClear'));assert(sounds.filter(x=>x[0]==='bdDrop').length>=2);
 const top=draw(m,{by:'X',bd:{...bd,hit:true,topped:'O'}});assert.match(top,/O topped out/);assert.doesNotMatch(top,/−1 row/);
});
test('old line-race squares retain their goal and overflow description', () => {
 const m=E.newMini('blocks',rng());m.v=2;
 assert.match(draw(m),/of \d+ rows cleared/);assert.match(V.miniature(m),/tpip/);
 const f={by:'X',bd:{by:'X',kind:4,was:m.grid.X,at:[],cleared:[],over:true,junk:0,from:0,to:0,left:0}};
 assert.match(draw(m,f),/Board full! −1 row/);
});
test('new battle squares put a hold pocket beside the full-height well and preserve its replay', () => {
 const m=E.newMini('blocks',rng());assert.equal(m.v,4);
 assert.match(draw(m),/battle roomy/);assert.match(draw(m),/data-act="bd-hold"/);assert.match(draw(m),/In hand/);
 assert.doesNotMatch(draw(m),/class="bdc[^\"]* hov/);
 const old=m.current.X;m.held.X=old;m.current.X=(old+1)%7+4;m.holdUsed.X=true;
 const bd={hold:true,battle:true,by:'X',kind:old,currentFrom:old,currentTo:m.current.X,heldFrom:null,heldTo:old,was:m.grid.X,enemyWas:m.grid.O,enemyAfter:m.grid.O,at:[],cleared:[],junk:0,left:5};
 const h=draw(m,{by:'X',bd});assert.match(h,/Piece held/);assert.match(h,/bdpocket swapped/);assert.doesNotMatch(h,/bdc[^\"]* drop/);
 const sounds=[];V.sounds({bd},(...x)=>sounds.push(x));assert.deepEqual(sounds,[['bdTurn',80]]);
 assert.match(V.moveText({bd},'Player'),/held a piece/);
 assert.equal(V.heldSub(m,'X',false), '');
});
