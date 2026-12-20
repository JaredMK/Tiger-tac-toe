const E=require(process.cwd()+'/tests/engine.js'), A=require('node:assert/strict')
const st=E.newMatch(E.makeRng('board'),{games:['roads','ttt']}); st.turn='X'
const rng=E.makeRng('fixture7')
st.squares[4].mini=E.newMini('roads',rng)
st.squares[0].mini=E.newMini('ttt',rng)
const m=st.squares[4].mini
for(let i=0;i<14;i++){
 const p=st.turn,v=E.randomLegalMove(m,p,rng), r=E.playMove(st,4,v,rng)
 A.ok(r.ok); console.log(i+1,p,v,m.last.block,r.flash.note,r.flash.winner,r.flash.counts)
 E.settleTurn(st)
}
console.log('owner',st.squares[4].owner)
console.log('X elsewhere',E.playMove(st,0,4,rng))
E.settleTurn(st)
console.log('O action in Roads',E.playMove(st,4,18,rng))
console.log('O if left open',E.applyMove(structuredClone(m),'O',18,rng))
