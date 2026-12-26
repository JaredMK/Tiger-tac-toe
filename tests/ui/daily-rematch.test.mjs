// Rematch on the page: Active Games at once, then the server's answer (its game, a line where it differs, or why not).
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t,k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document','window','localStorage','sessionStorage','navigator','location','history','matchMedia','requestAnimationFrame','cancelAnimationFrame','Element','HTMLElement','CSS','AudioContext','Image','getComputedStyle']) Object.defineProperty(globalThis,k,{value:stub(),configurable:true,writable:true});
const A=await import('../../src/net/accounts.js'), S=await import('../../src/net/social.js'), C=await import('../../src/net/connect.js'), D=await import('../../src/net/daily.js');
const {renderGames}=await import('../../src/ui/screens/games.js');
const {state}=await import('../../src/ui/app.js');
(await import('../../src/ui/onboard.js')).obState.done=true;
const deep=()=>new Proxy(function(){},{get:(t,k)=>k==='then'?undefined:deep(),apply:()=>deep()});
const tick=()=>new Promise(ok=>setTimeout(ok,5));
function seed() {
 A.setAcct({user:{uid:'me'},profile:{username:'Jared'},ready:true});
 C.setFb({uid:'me',auth:{currentUser:{uid:'me'}},m:deep(),db:{}});
 Object.assign(state,{screen:'win',winner:'X',online:{kind:'mm',mode:'daily',game:'finished01',me:'X'},setup:{...state.setup,mode:'two'}});
 S.socialReset(); D.dailyReset();
}

test('rematch enters the accepted game directly from the server answer',async()=>{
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

test('Active Games and "sent" show on the tap, before the server answers',async()=>{
 seed();let release;C.setCall(()=>new Promise(ok=>{release=ok;}));
 const p=S.dailyRematch('friend','Alex',['ttt']);
 assert.equal(state.screen,'games');assert.equal(state.online,null);
 assert.equal(S.note,'Daily challenge sent to Alex.');
 assert.ok(S.dailyPending('friend'),'listed as sent');
 assert.match(renderGames(),/data-act="so-cancel" data-id="~friend" disabled/,'nothing to cancel until the server has it');
 await tick();release({ok:true,id:'challenge01'});await p;
 assert.equal(S.note,'Daily challenge sent to Alex.');
});

test('a game under way with them does not stand in for the new one; their waiting challenge is never called sent',async()=>{
 seed();D.setDaily({going00001:{opp:'friend',name:'Alex',side:'O',turn:'them',upd:1,dl:Date.now()+9e6,seq:1}});
 let n=0;C.setCall(async()=>{n++;return {ok:true,id:'new01'};});
 await S.dailyRematch('friend','Alex',['ttt']);
 assert.equal(n,1);assert.equal(state.online,null);assert.equal(state.screen,'games');assert.match(S.note,/Daily challenge sent to Alex/);
 seed();S.setSocial({chIn:{c1:{from:'friend',name:'Alex',kind:'daily',exp:Date.now()+9e6}}});
 C.setCall(async()=>({ok:true,game:'accepted01',side:'O'}));
 const p=S.dailyRematch('friend','Alex',['ttt']);
 assert.equal(state.screen,'games');assert.match(S.note,/Starting your rematch with Alex/);assert.ok(!S.dailyPending('friend'));
 await p;assert.equal(state.online.game,'accepted01');
});

test('a game made after the player has moved on never pulls them in',async()=>{
 seed();let release;C.setCall(()=>new Promise(ok=>{release=ok;}));
 const p=S.dailyRematch('friend','Alex',['ttt']);await tick();
 state.screen='menu';release({ok:true,game:'existing01',side:'O'});await p;
 assert.equal(state.screen,'menu');assert.equal(state.online,null);assert.ok(!S.dailyPending('friend'));
});

test('a refusal or a lost connection takes the challenge back and says why; a retry goes through',async()=>{
 for(const [result,line] of [[{ok:false,reason:'blocked'},/Alex isn't taking challenges/],[{ok:false,reason:'busy'},/to Alex wasn't sent/],[new Error('offline'),/No connection: .*Alex wasn't sent/]]){
  seed();C.setCall(async()=>{if(result instanceof Error)throw result;return result;});
  await S.dailyRematch('friend','Alex',['ttt']);
  assert.equal(state.screen,'games');assert.match(S.note,line);assert.ok(!S.dailyPending('friend'));
 }
 seed();C.setCall(async()=>({ok:true,id:'new01'}));
 await S.dailyRematch('friend','Alex',['ttt']);assert.match(S.note,/sent to Alex/);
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

test('a rematch adds the games released since the finished match, less any turned off',async()=>{
 const R=await import('../../src/net/releases.js');
 const old=R.friendTypes().filter(t=>!['gems','bunch','barrel'].includes(t)).slice(0,10);
 R.setReleases({...Object.fromEntries(old.map(t=>[t,true])),gems:true,bunch:true,barrel:false,ttt:true});
 R.setReleaseAt({gems:5,bunch:6,barrel:7});
 state.setup={...state.setup,foff:['bunch']};
 const nine=old.slice(0,9);
 assert.deepEqual(R.rematchPick(nine),[...nine,'gems'],'the new game; not the one turned off, the unreleased one, or one left out from before release moments');
 assert.deepEqual(R.rematchPick([...nine,'gems']),[...nine,'gems'],'never twice');
 assert.equal(R.rematchPick(['ttt']),null,'too short: the friend set');
 assert.equal(R.rematchPick(undefined),null);
});

test('the result screen and Game History both send that list',async()=>{
 const src=(await import('node:fs')).readFileSync(new URL('../../src/ui/input.js',import.meta.url),'utf8');
 assert.match(src,/dailyRematch\(g\.opp, g\.oppName, rematchPick\(state\.games\)\)/);
 assert.match(src,/dailyRematch\(el\.dataset\.uid, el\.dataset\.name, rematchPick\(g\)\)/);
});
