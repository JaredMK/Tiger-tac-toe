import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const local=p=>import(pathToFileURL(process.cwd()+'/'+p).href)
const E=await local('src/core/engine.js');
const rng=E.makeRng('audit')
for(const [id,seed] of [['hippo','hp-31'],['shark','sk-31'],['frenzy','ff-31']]) {
 const R=await local('src/games/'+id+'/rules.js');
 const state=E.newState(rng);state.games=['ttt'];state.turn='O';state.screen='mini';state.zoom=4;
 E.setTune(id,id==='frenzy'?{even:'on',target:10}:{balls:3,hazards:0,even:'on',secs:id==='hippo'?45:8})
 const m=state.squares[4].mini=E.newMini(id,E.makeRng(seed))
 const move=(p,i)=>R[id+'Ai'](m,p,E.makeRng('go-'+i),R[id+'Hand'](m,'normal')).move
 if (id==='frenzy'){m.total.X=m.total.O=10;m.tries.X=1;m.final={by:'X',total:10}}
 else E.applyMove(m,'X',move('X',1),rng)
 E.playMove(state,4,id==='frenzy'?{log:'',steps:1,end:'stop',n:0}:move('O',2),rng)
 console.log(id,state.flash.kind,state.flash.drawn.type,state.squares[4].mini.type)
 const file='src/games/'+id+'/view.js'
 const view=readFileSync(file,'utf8').replace(/^import .*$/gm,'').replaceAll('export ','');
 const env={...R,REDUCED:false,makeRound:()=>null,stage:()=>()=>{},state,shownSq:i=>state.squares[i]}
 vm.runInNewContext(view,env,{filename:file})
 try{env.sounds(state.flash,()=>{});console.log('ok')}catch(e){console.log(e.stack.split('\n').slice(0,4).join('\n'))}
 const test2={...env,shownSq:i=>({mini:state.flash.drawn})}
 vm.runInNewContext(view,test2,{filename:file})
 test2.sounds(state.flash,()=>{}); console.log('drawn snapshot succeeded')
}
const R=await local("src/games/roadhop/rules.js")
E.setTune('roadhop',null)
const vals=[.1,27.1/34,27.1/33,20.1/32,20.1/31,25.1/30]
let n=0
const m=E.newMini('roadhop',()=>vals[n++]??rng())
console.log(m.tok,'assessed as open',R.rhOpen(m.lanes,m.tok.X,'X'))
