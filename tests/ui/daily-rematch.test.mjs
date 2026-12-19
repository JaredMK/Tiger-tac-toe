// Rematch resolution on the page keeps failures in place and enters the server-selected game.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t,k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document','window','localStorage','sessionStorage','navigator','location','history','matchMedia','requestAnimationFrame','cancelAnimationFrame','Element','HTMLElement','CSS','AudioContext','Image','getComputedStyle']) Object.defineProperty(globalThis,k,{value:stub(),configurable:true,writable:true});
const A=await import('../../src/net/accounts.js'), S=await import('../../src/net/social.js'), C=await import('../../src/net/connect.js'), D=await import('../../src/net/daily.js');
const {state}=await import('../../src/ui/app.js');
(await import('../../src/ui/onboard.js')).obState.done=true;
const deep=()=>new Proxy(function(){},{get:(t,k)=>k==='then'?undefined:deep(),apply:()=>deep()});
const tick=()=>new Promise(ok=>setTimeout(ok,5));
function seed() {
 A.setAcct({user:{uid:'me'},profile:{username:'Jared'},ready:true});
 C.setFb({uid:'me',auth:{currentUser:{uid:'me'}},m:deep(),db:{}});
 Object.assign(state,{screen:'win',winner:'X',online:{kind:'mm',mode:'daily',game:'finished01',me:'X'},setup:{...state.setup,mode:'two'}});
 S.setNote(''); D.dailyReset();
}

test('rematch enters an existing or accepted game directly from the server answer',async()=>{
 seed(); const calls=[];
 C.setCall(async(name,data)=>{calls.push([name,data]);return {ok:true,game:'existing01',side:'O'};});
 await S.dailyRematch('friend','Alex',['ttt']);
 assert.deepEqual(calls,[['dailyRematch',{uid:'friend',pick:'ttt'}]]);
 assert.equal(state.online.game,'existing01');assert.equal(state.online.me,'O');
 assert.equal(state.online.mode,'daily');
});

test('new and already pending rematches return to Active Games with the matching status',async()=>{
 for(const again of [false,true]){
  seed();C.setCall(async()=>({ok:true,id:'challenge01',again}));
  await S.dailyRematch('friend','Alex',['ttt']);
  assert.equal(state.screen,'games');assert.equal(state.online,null);
  assert.match(S.note,again ? /already waiting/ : /Daily challenge sent to Alex/);
 }
});

test('rematch refusal and connection errors preserve the finished game and allow retry',async()=>{
 for(const result of [{ok:false,reason:'blocked'},new Error('offline')]){
  seed();C.setCall(async()=>{if(result instanceof Error)throw result;return result;});
  await S.dailyRematch('friend','Alex',['ttt']);
  assert.equal(state.screen,'win');assert.equal(state.online.game,'finished01');
  assert.match(S.note,/Try again/);
 }
 seed();C.setCall(async()=>({ok:true,id:'new01'}));
 await S.dailyRematch('friend','Alex',['ttt']);assert.equal(state.screen,'games');
});

test('repeated rematch taps share one in-flight request and an account switch ignores its reply',async()=>{
 seed();let release;let n=0;
 C.setCall(()=>{n++;return new Promise(ok=>{release=ok;});});
 const first=S.dailyRematch('friend','Alex',['ttt']);await tick();
 await S.dailyRematch('friend','Alex',['ttt']);assert.equal(n,1);
 A.setAcct({user:{uid:'someoneElse'},profile:{username:'Other'},ready:true});
 state.screen='menu';state.online=null;
 release({ok:true,game:'existing01',side:'O'});await first;
 assert.equal(state.screen,'menu');assert.equal(state.online,null);
});
