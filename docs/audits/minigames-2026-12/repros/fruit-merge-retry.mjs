// Run from repository root with node /tmp/astra-fmerge-retry.mjs
// Executes actual view.js logic, no network. Mocking a server-bound move without
// a predicted flash (e.g. live Hot Potato elsewhere, src/net/moves.js:57).
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const local=p=>import(pathToFileURL(process.cwd()+'/'+p).href)
const E=await local('src/core/engine.js'), fm=await local('src/games/fmerge/rules.js');
const file='src/games/fmerge/view.js';
const view=readFileSync(file,'utf8').replace(/^import .*$/gm,'').replaceAll('export ','');
const handlers={},noop=()=>{}, sent=[];
const mk=()=>({mini:E.newMini('fmerge',E.makeRng('retry'))});
const state={id:'match1',online:{game:'one',me:'X'},zoom:4,screen:'mini',squares:{4:mk(),5:mk()},turn:'X'};
let wait=false,disconnected=false,t=0;
const env={...fm,app:{addEventListener:(k,f)=>handlers[k]=f,querySelector:()=>null},performance:{now:()=>t},state,runInputAt:()=>true,
attemptMove:m=>{wait=true;sent.push(m);return true},ownPress:noop,haptic:noop,arcTally:noop,lateAt:noop,thumbArt:noop,tokSvg:noop,stage:()=>noop,blocked:()=>wait||disconnected};
vm.runInNewContext(view,env,{filename:file});
const event={target:{closest:()=>null},pointerId:1,preventDefault:noop};
function draw(flash=null){const sq=state.squares[state.zoom];env.screen(sq,flash,null,sq.mini,false,wait||disconnected||!!flash,flash,false,null,null,false,'X')}
function press(label,n){
  handlers.pointerdown(event);handlers.pointerup(event);
  console.log(label,'=> send count',sent.length,'pending',vm.runInNewContext('pend?.sq??null',env));
  assert.equal(sent.length,n)
}
draw();press('First release',1);draw();press('During send',1);
disconnected=true;wait=false;draw();disconnected=false;t=7000;draw();
press('Rejected, reconnected, redrawn after 7 seconds',1);
state.squares[4]=mk();draw();press('Fresh object from same server record',1);
state.screen='board';state.zoom=null; env.miniature(state.squares[4].mini,false);
state.screen='mini';state.zoom=4;draw();press('Close and reopen same square',1);
state.id='match2';state.online.game='two';state.squares[4]=mk();draw();press('Different match, same index',1);
state.zoom=5;draw();press('Open another Fruit Merge index',2);
const flash={by:'X'};const m=state.squares[5].mini;
fm.apply(m,'X',{x:500});fm.moveFlash(null,'X',null,null,m,flash);
wait=false;draw(flash);console.log('Actual drop flash clears pending',vm.runInNewContext('pend===null',env));assert.equal(vm.runInNewContext('pend===null',env),true)
