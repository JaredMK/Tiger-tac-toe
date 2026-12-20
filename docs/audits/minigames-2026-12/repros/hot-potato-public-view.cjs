const E=require(process.cwd()+'/tests/engine.js'),assert=require('node:assert/strict')
for(const game of ['paintball','numbers']){
  const pub=[], choices=[]
  for(const j of [0,1,2,3]){
    const st=E.newMatch(E.makeRng('hp'),{games:['ttt']})
    st.squares[4]={owner:null,mini:E.newMini('hot-potato',E.makeRng('m'))}
    st.turn='X';st.cpu='O';st.cpuLevel='normal'
    st.squares[6].owner=st.squares[7].owner='O'
    let m=st.squares[8].mini=E.newMini(game,E.makeRng('test'))
    if(game==='paintball'){
      assert(E.applyMove(m,'O',{s:0,h:1},()=>.01).ok)
      assert(E.applyMove(m,'X',{s:1,h:j},()=>.01).ok)
    }else{
      const r=require(process.cwd()+'/src/games/numbers/rules.js')
      m.tg.O=r.nsPerms(m.d)[59+j]
      assert.notDeepEqual(m.tg.O,m.tg.X)
    }
    E.playMove(st,4,'toss',()=>.9);E.endFlash(st)
    assert.equal(st.turn,'O')
    pub.push(E.publicMini(m,'O'))
    assert.deepEqual(pub[0],pub[j])
    const b=E.cpuMove(structuredClone(st),E.makeRng('cw'),null,{level:'normal',clock:()=>performance.now(),budget:50,noFing:true})
    choices.push([b.square,b.move])
  }
  console.log(game,'same CPU-visible state. Decisions:',choices)
}
