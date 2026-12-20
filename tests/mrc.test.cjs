const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
class NodeMock {
 constructor(tag='div'){this.tag=tag;this.children=[];this.options=[];this.value='';this.textContent='';this.dataset={};}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(){}
 querySelector(){return this.heading}
 addEventListener(){}
 showModal(){}
}
const nodes=new Map();
const $=q=>{if(!nodes.has(q))nodes.set(q,new NodeMock());return nodes.get(q)};
const card=new NodeMock('article');card.heading=new NodeMock('h3');card.heading.textContent='Assistance';
const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem(k,v){if(this.fail===k)throw Error('Quota test');data.set(k,v)},removeItem:k=>data.delete(k)};
const c={document:{createElement:t=>new NodeMock(t),querySelectorAll:s=>s==='#spellGroups .spell'?[card]:[],getElementById:id=>$('#'+id),body:new NodeMock()},localStorage:storage,window:{},$, $$:()=>[],confirm:()=>true,prompt:()=>null,console};c.globalThis=c;
vm.createContext(c);const run=code=>vm.runInContext(code,c);run(read('mrc-core.js'));
const base=read('pinned-base.html');
run(base.match(/const defaults=.*?;\n/)[0]);
run(base.match(/function normalize\(x\).*?\n/)[0]);
run("const clone=x=>JSON.parse(JSON.stringify(x)); const KEY='wonq-companion-v1'; let S=normalize({hp:42,insp:2,slots:{1:1,2:0},journal:[{title:'historique'}]}); let undoStack=[]; let nativeUndoCalls=0; function render(){} function save(){} function undo(){nativeUndoCalls++}; const spells=[{name:'Assistance',level:0}]; const tales=[null,{name:'Conte'}];");
run(read('wonq-mrc.js'));
const state=()=>JSON.parse(run('JSON.stringify(S)'));
assert.equal(state().hp,42);assert.equal(state().mrcMax.hp,59);assert.equal(state().slots[1],1);assert.equal(state().slots[9],0);
assert.equal(run("window.WonqMRC.set('hp',{max:70})"),true);assert.equal(state().hp,42);assert.equal(state().mrcMax.hp,70);
assert.equal(run("window.WonqMRC.set('hp',{max:35})"),true);assert.equal(state().hp,35);assert.equal(run("window.WonqMRC.set('hp',{max:0})"),false);
assert.equal(run("window.WonqMRC.set('slot9',{max:2})"),true);assert.equal(run("window.WonqMRC.delta('slot9',1)"),true);assert.equal(state().slots[9],1);
assert.equal(run("window.WonqMRC.delta('slot2',-1)"),false);assert.equal(run("window.WonqMRC.set('insp',{current:'2.5'})"),false);
assert.equal(state().journal.length,1);assert.deepEqual(state().econ,{action:0,bonus:0,reaction:0,move:0});
assert.deepEqual(JSON.parse(storage.getItem('wonq-companion-v1')),state());
run("S.pending={kind:'save'}");assert.equal(run("window.WonqMRC.delta('insp',1)"),false);run("S.pending=null");
const before=state(),beforeUndo=storage.getItem('wonq-companion-v1-undo');storage.fail='wonq-companion-v1';
assert.equal(run("window.WonqMRC.delta('insp',1)"),false);assert.deepEqual(state(),before);assert.equal(storage.getItem('wonq-companion-v1-undo'),beforeUndo);storage.fail=null;
run('undo()');assert.equal(state().slots[9],0);run('undoStack=[];undo()');assert.equal(run('nativeUndoCalls'),1);
const persisted=JSON.parse(storage.getItem('wonq-companion-v1'));assert.equal(persisted.mrcMax.slot9,2);
assert.match(read('wonq-grimoire.js'),/card.dataset.mrcDisabled==='true'/);
assert.match(read('rpg-connect.js'),/max:S\.mrcMax\?\.hp/);assert.match(read('rpg-connect.js'),/S\.baseAc\?\?13/);
console.log('PASS: MRC adapter boot (mock DOM), migration, bounded pools, slots N1–9, rejection, neutral state, storage failure rollback, native/manual undo, projection anchors.');
