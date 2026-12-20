const assert=require('node:assert/strict'), E=require(process.cwd()+'/tests/engine.js');
const rng=E.makeRng('solo-war'),s=E.newMatch(rng,{games:['war']});s.turn='X';
const sq=s.squares[4];sq.mini=E.newMini('wtiles',E.makeRng('word-swap'));
const play=(p,i,m)=>{assert.equal(s.turn,p);const r=E.playMove(s,i,m,rng);assert.ok(r.ok,r.reason);console.log(p,i,r.flash.note,sq.mini.swaps,sq.mini.score,sq.mini.plays,sq.owner);E.endFlash(s);};
play('X',4,[[60,'A'],[61,'N'],[62,'T'],[63,'A'],[64,'E']]);
for(let i=0;i<4;i++){play('O',i,'flip');play('X',4,'swap')}
assert.equal(sq.owner,'X');assert.equal(sq.mini.plays.O,0)
