import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document','window','navigator','location','history','matchMedia','requestAnimationFrame','cancelAnimationFrame','Element','HTMLElement','CSS','AudioContext','Image','getComputedStyle']) Object.defineProperty(globalThis,k,{value:stub(),configurable:true,writable:true});
globalThis.localStorage = globalThis.sessionStorage = { getItem(){return null;},setItem(){},removeItem(){} };
const E = await import('../../src/core/engine.js');
const R = await import('../../src/games/faces/rules.js');
const V = await import('../../src/games/faces/view.js');
const { state } = await import('../../src/ui/app.js');
const game = () => E.newMini('faces',E.makeRng('question-ui'));
const draw = (m,p='X',f=null,view=false) => V.screen({mini:m},f,null,m,view,!!f,f,null,null,null,null,p);
function mount(m) { state.screen='mini';state.zoom=4;state.turn='X';state.flash=state.done=state.winner=state.online=null;state.squares[4]={mini:m,owner:null};draw(m); }

test('question boards show every face, explicit Ask and Guess choices and no target knowledge', () => {
  const m=game(), n=structuredClone(m);n.tg.X=(m.tg.X+1)%m.boards.X.length;
  const h=draw(m);
  assert.equal((h.match(/data-act="fc-choose"/g)||[]).length,16);
  assert.match(h,/Ask a question/);assert.match(h,/Guess a face/);assert.match(h,/Question categories/);
  assert.equal(h,draw(n),'changing the hidden target changes no question or artwork');
  assert.doesNotMatch(h,/Known so far|data-act="move"/);
  assert.notDeepEqual(R.faceBoard(m,'X'),R.faceBoard(m,'O'));
});

test('an answered question replays elimination folds while keeping the whole board', () => {
  const m=game(), q=R.faceQuestions(m,'X')[0];
  assert.ok(E.applyMove(m,'X',{ask:{trait:q.trait,value:q.value}},E.makeRng('answer')).ok);
  const f={type:'faces',by:'X',fc:{...m.last,v:2}};
  const h=draw(m,'O',f);
  assert.equal((h.match(/data-act="fc-choose"/g)||[]).length,16);
  assert.equal((h.match(/fcqcard down folding/g)||[]).length,m.last.removed.length);
  assert.match(h,/class="fcqstage/,'the question is asked in place of the controls');
  assert.doesNotMatch(h,/fcqcontrols|data-act="fc-send"/);
  assert.match(h,m.last.answer?/YES!/:/NO!/);
  assert.match(h,new RegExp(`--t:${R.FACE_ASK.sort}ms`),'the first face falls only after the answer');
  assert.doesNotMatch(h,/fcqcard selected/);
  const out=[];V.sounds(f,(s,at)=>out.push([s,at]));
  assert.ok(out.some(([s,at])=>s===(m.last.answer?'ding':'fcNo')&&at===R.FACE_ASK.answer));
  const falls=out.filter(([s])=>s==='flipDown');
  assert.ok(falls.length&&falls.every(([,at])=>at>=R.FACE_ASK.sort));
  assert.ok(R.flashMs(f)>=R.faceAskTimes(m.last).end,'the move lasts until the last face is down');
});

test('guessing requires choosing a face and a separate confirmation', () => {
  const m=game();mount(m);
  V.actions['fc-mode']({dataset:{mode:'guess'}});
  let h=draw(m);
  assert.match(h,/Choose a face<\/button>/);
  V.actions['fc-choose']({dataset:{i:'3'}});
  h=draw(m);
  assert.match(h,/fcqcard selected/);
  assert.ok(h.includes(`data-act="fc-send">Guess ${V.faceNames(m,'X')[3]}</button>`));
  const other=game();state.id='new-match';mount(other);
  assert.doesNotMatch(draw(other),/fcqcard selected/,'a selection cannot follow into another match');
});

test('miniatures show both face boards and standing counts without showing a hidden target', () => {
  const m=game(), n=structuredClone(m);n.tg.O=(n.tg.O+1)%16;
  assert.equal(V.miniature(m),V.miniature(n));
  assert.match(V.miniature(m),/X 16, O 16 standing/);
  assert.equal((V.miniature(m).match(/fcqportrait/g)||[]).length,8);
});

test('legacy face snapshots still render the prior guess-and-clue flow', () => {
  const m={type:'faces',v:1,sep:true,clue:'which',faces:[[0,0,0,0,0],[1,1,1,1,1]],g:{X:[],O:[]},last:null};
  const h=draw(m);
  assert.match(h,/fcknown/);assert.match(h,/data-act="move"/);
  assert.doesNotMatch(h,/fcqmodes/);
});

test('every face has a name of its own, the same on both phones, and guesses speak by name', () => {
  assert.equal(new Set(V.FACE_NAMES).size,V.FACE_NAMES.length);
  assert.ok(V.FACE_NAMES.length>=40&&V.FACE_NAMES.every(n=>n.length<=5),'two boards of 20, each name fitting its card');
  const m=game(), X=V.faceNames(m,'X'), O=V.faceNames(m,'O');
  assert.equal(new Set(X.concat(O)).size,32);
  assert.deepEqual(V.faceNames(structuredClone(R.publicView(m)),'X'),X,'worked out from the public boards alone');
  const h=draw(m);X.forEach(n=>assert.ok(h.includes(`<span class="fcqname">${n}</span>`)));
  assert.doesNotMatch(h,/[Ff]ace \d/);
  const hit=structuredClone(m), t=m.tg.X, miss=(t+1)%16;
  E.applyMove(m,'X',{guess:miss},E.makeRng('g'));
  const a=draw(m,'O',{type:'faces',by:'X',fc:{...m.last,v:2}});
  assert.ok(a.includes(`Is it ${X[miss]}?`)&&a.includes(`Not ${X[miss]} · 15 left`));
  E.applyMove(hit,'X',{guess:t},E.makeRng('g'));
  assert.ok(draw(hit,'X',{type:'faces',by:'X',fc:{...hit.last,v:2}}).includes(`It's ${X[t]}!`));
});
