// Switching games coalesces seen receipts instead of accumulating retry timers.
import test from 'node:test';
import assert from 'node:assert/strict';
const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document','window','localStorage','sessionStorage','navigator','location','history','matchMedia','requestAnimationFrame','cancelAnimationFrame','Element','HTMLElement','CSS','AudioContext','Image','getComputedStyle']) {
  Object.defineProperty(globalThis, k, {value:stub(),configurable:true,writable:true});
}
const C = await import('../../src/net/connect.js');
const D = await import('../../src/net/daily.js');
const writes = [];
C.setFb({auth:{currentUser:{uid:'accountA'}},db:{},m:{ref:(db,p)=>p,onValue:()=>()=>{},set:async (path,seq)=>{writes.push({path,seq});}}});
test('many snapshots use one throttled queue, keep the newest sequence and discard it on account change', t => {
  let clock = 100000;
  t.mock.method(Date,'now',()=>clock);
  t.mock.timers.enable({apis:['setTimeout']});
  D.dailyReset(); D.listenDaily('accountA');
  D.setDaily({gameA:{seen:0},gameB:{seen:0}});
  D.dailySeen('gameA',1);
  assert.deepEqual(writes,[{path:'daily/accountA/gameA/seen',seq:1}]);
  let timers = 0;
  const setTimer = globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',(...args)=>{timers++;return setTimer(...args);});
  for(let seq=2;seq<=100;seq++) { D.dailySeen('gameA',seq); D.dailySeen('gameB',seq); }
  assert.equal(timers,1,'all snapshots share one retry timer');
  clock+=1000;t.mock.timers.tick(1000);
  assert.deepEqual(writes.at(-1),{path:'daily/accountA/gameA/seen',seq:100});
  clock+=1000;t.mock.timers.tick(1000);
  assert.deepEqual(writes.at(-1),{path:'daily/accountA/gameB/seen',seq:100});
  assert.equal(writes.length,3,'only the highest receipt per game is written');
  D.dailySeen('gameA',101);
  D.dailyReset();D.listenDaily('accountB');D.setDaily({gameA:{seen:0}});
  clock+=10000;t.mock.timers.tick(10000);
  assert.equal(writes.length,3,'old queued receipt never reaches the next account');
  D.dailySeen('gameA',1);
  assert.deepEqual(writes.at(-1),{path:'daily/accountB/gameA/seen',seq:1},'account-local dedupe resets');
  D.dailySeen('gameA',2);
  D.listenDaily('accountC');D.setDaily({gameA:{seen:0}});
  clock+=10000;t.mock.timers.tick(10000);
  assert.equal(writes.length,4,'changing listener accounts also discards pending work');
  D.dailyReset();
});
