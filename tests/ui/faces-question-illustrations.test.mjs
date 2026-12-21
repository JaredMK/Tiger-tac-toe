import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document','window','navigator','location','history','matchMedia','requestAnimationFrame','cancelAnimationFrame','Element','HTMLElement','CSS','AudioContext','Image','getComputedStyle']) Object.defineProperty(globalThis,k,{value:stub(),configurable:true,writable:true});
globalThis.localStorage = globalThis.sessionStorage = { getItem(){return null;},setItem(){},removeItem(){} };
const E = await import('../../src/core/engine.js');
const R = await import('../../src/games/faces/rules.js');
const V = await import('../../src/games/faces/view.js');
const { state } = await import('../../src/ui/app.js');
const draw = m => V.screen({ mini:m },null,null,m,false,false,null,null,null,null,false,'X');
function mount(seed) {
  const m = E.newMini('faces',E.makeRng(seed));
  Object.assign(state,{ id:seed,screen:'mini',zoom:4,turn:'X',flash:null,done:null,winner:null,online:null });
  state.squares[4]={mini:m,owner:null}; draw(m); return m;
}

test('question categories remain words while every specific value uses matching accessible art', () => {
  const m=mount('illustrated-questions');
  const categories=draw(m);
  for(const [j,t] of R.FACE_TRAITS.entries()) assert.match(categories,new RegExp(`data-trait="${j}"[^>]*>${t.label}</button>`));
  for(const [j,t] of R.FACE_TRAITS.entries()) {
    V.actions['fc-trait']({dataset:{trait:String(j)}});
    const html=draw(m), buttons=[...html.matchAll(/<button class="fcqvalue[^>]*>(.*?)<\/button>/gs)];
    assert.equal(buttons.length,t.values.length);
    buttons.forEach(([button,inside],i)=>{
      assert.ok(button.includes(`aria-label="${t.label}: ${t.values[i]}"`));
      assert.match(inside,new RegExp(`data-trait-art="${j}" data-value-art="${i}"`));
      assert.match(inside,/^<svg[^>]+aria-hidden="true"/);
      assert.equal(inside.replace(/<[^>]*>/g,''),'','the button has no visible word replacing its illustration');
    });
    const q=R.faceQuestions(m,'X').find(q=>q.trait===j);
    V.actions['fc-value']({dataset:{value:String(q.value)}});
    assert.match(draw(m),new RegExp(`class="fcqvalue on"[^>]*data-value="${q.value}"[^>]*aria-pressed="true"`));
    V.actions['fc-trait']({dataset:{trait:'-1'}});
  }
});

test('illustrations reuse portrait parts and reveal no mystery-target information', () => {
  const m=mount('illustration-privacy');
  V.actions['fc-trait']({dataset:{trait:'0'}});
  const before=draw(m), changed=structuredClone(m);
  changed.tg.X=(changed.tg.X+1)%changed.boards.X.length;
  assert.equal(draw(changed),before);
  for(const [j,t] of R.FACE_TRAITS.entries()) for(let v=0;v<t.values.length;v++) {
    const icon=V.questionTraitSvg(j,v);
    assert.ok(icon.includes('viewBox='));
    assert.doesNotMatch(icon,/<text|foreignObject/);
  }
  for(const color of ['#161210','#397cbd','#805aa3']) assert.ok(V.questionTraitSvg(2,['#161210','#397cbd','#805aa3'].indexOf(color)+1).includes(`stroke="${color}"`));
  assert.equal(V.questionTraitSvg(99,0),'');
});
