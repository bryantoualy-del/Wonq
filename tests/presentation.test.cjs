/* Run from repo: node tests/presentation.test.cjs PATH_TO_PINNED_BASE */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const repo=path.join(__dirname,'..'),base=process.argv[2];if(!base)throw new Error('Provide pinned HTML');
const read=f=>fs.readFileSync(path.join(repo,f),'utf8');
const loader=read('index.html');
const adapter=require('../wonq-engine-presentation.js');
let html='';
const window={WonqEnginePresentation:adapter};
const ctx={window,fetch:async(url)=>({text:async()=>url.startsWith('https:')?fs.readFileSync(base,'utf8'):read(url.split('?')[0])}),document:{open(){},write(value){html=value},close(){},body:{innerHTML:''}}};
(async()=>{
const code=[...loader.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
await vm.runInNewContext(code,ctx);
assert.ok(html.includes('wonqShowStructured'),ctx.document.body.innerHTML||'Boot failed');
for(const m of html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g))if(m[1].trim())new vm.Script(m[1]);
assert.ok(html.includes('wonq-grimoire.js?v=1'));
assert.ok(html.includes('companion-result-card.js?v=1'));
assert.ok(html.includes('sources:[]'));
assert.ok(html.includes('wonqRecordBase(title,text,type,fxType,structured)'));
const lines=html.split('\n');
const fn=(name)=>{const start=html.indexOf('function '+name+'(');return start<0?null:html.slice(start).split('\n')[0]};
const calls=[];
const c={S:{pending:null,turnDamage:0,hp:59,thp:3,journal:[]},record:(...args)=>calls.push(args),collapseModal(){},dice:(n,s,mod=0)=>({rolls:Array(n).fill(3),total:n*3+mod}),die:()=>4,beginTransaction:()=>({...c.S}),spendE:()=>true,spendSlot:()=>true,setConcentration:()=>true,window:{CompanionResultFocus:{hide(){}}}};
const exec=s=>vm.runInNewContext(s,c);
for(const n of ['wonqAttackResult','resolveAttack','resolveSave','castDirect','damageWonq']){assert.ok(fn(n),n);exec(fn(n))}
const check=(condition,message)=>assert.ok(condition,message);
function attack(natural,hit){c.S.pending={kind:'attack',data:{name:'Bâton',bonus:9,n:1,s:6,mod:6,type:'contondants'},r:{natural,dice:[natural]}};c.resolveAttack(hit);return calls.at(-1)[4]}
let r=attack(12,true);check(r.attack.total===21&&r.damages[0].amount===9&&c.S.turnDamage===9,'normal attack');
r=attack(1,false);check(r.attack.verdict.includes('Raté')&&!r.damages&&c.S.turnDamage===9,'miss must not create damage');
r=attack(20,true);check(r.attack.critical&&r.damages[0].dice.length===2&&r.damages[0].amount===12&&c.S.turnDamage===21,'critical');
function save(success,half){c.S.pending={kind:'save',data:{name:'Sort',save:'SAG',dc:16,damage:{n:3,s:6,mod:4,type:'psychiques'},half,onSuccess:'réussi',onFail:'échoué'}};c.resolveSave(success);return calls.at(-1)[4]}
r=save(false,true);check(r.damages[0].amount===13,'failed save');
r=save(true,true);check(r.damages[0].amount===6,'rounded half damage');
r=save(true,false);check(r.damages[0].amount===0,'successful negating save');
c.S.pending={kind:'save',data:{name:'Moquerie cruelle',save:'SAG',dc:16,damage:{n:2,s:4,mod:5,type:'psychiques'},half:false,onSuccess:'aucun effet',onFail:'désavantage'}};c.resolveSave(false);r=calls.at(-1)[4];check(r.damages[0].amount===11&&r.damages[0].dice.join(',')==='3,3,5'&&r.damages[0].formula.includes('1d6 focaliseur')&&r.damages[0].bonus===undefined,'actual focalizer dice included once');
c.S.pending={kind:'save',data:{name:'Suggestion',save:'SAG',onSuccess:'aucun effet',onFail:'suggestion suivie'}};c.resolveSave(false);check(calls.at(-1)[4].outcomes[0].verdict.includes('Échoué'),'save without damage');
c.castDirect({name:'Mot de guérison',cost:'bonus',heal:{n:1,s:4,mod:5},base:1},2);r=calls.at(-1)[4];check(r.heals[0].amount===15&&r.heals[0].dice.length===3&&c.S.hp===59,'healing + focus, no automatic own HP');
c.damageWonq(10);r=calls.at(-1)[4];check(c.S.hp===52&&c.S.thp===0&&r.damages[0].amount===10&&r.damages[0].detail.includes('7 PV perdus'),'incoming damage + temp HP');
c.healWonq(3);check(c.S.hp===55&&calls.at(-1)[4].heals[0].amount===3,'own healing');
console.log('PASS: complete generated HTML syntax; boot; normal / miss / critical; failed / half / zero / effect-only save; healing and focus; incoming damage/THP; own healing.');
})().catch(err=>{console.error(err);process.exitCode=1});
