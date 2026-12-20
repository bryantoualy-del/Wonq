/* RPG Connect MRC v1.1 — native Wonq adapter. Runs inside the pinned engine. */
(function(){
'use strict';
const core=globalThis.RPGMRC;
const pools={hp:'PV',insp:'Inspiration',dodge:'Esquive Hadozee',memory:'Longue Mémoire',staffCharges:'Bâton du Vagabond Gris',mistyFree:'Foulée gratuite',commandFree:'Injonction gratuite',voice:'Voix parmi plusieurs',hitDice:'Dés de vie',slot1:'Emplacements N1',slot2:'Emplacements N2',slot3:'Emplacements N3',slot4:'Emplacements N4',slot5:'Emplacements N5',slot6:'Emplacements N6',slot7:'Emplacements N7',slot8:'Emplacements N8',slot9:'Emplacements N9'};
const el=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt!==undefined)a.textContent=txt;if(cls)a.className=cls;return a};
const button=(txt,fn)=>{const b=el('button',txt,'ability');b.type='button';b.onclick=fn;return b};
const pool=(state,key)=>({current:key.startsWith('slot')?state.slots[+key.slice(4)]:state[key],max:state.mrcMax[key]});
function patchPool(state,key,patch,clamp=false) {
 if(!Object.hasOwn(pools,key))throw new Error('Ressource inconnue');
 const next=core.updatePool(pool(state,key),patch,{limit:999,clamp});
 if(key==='hp'&&!next.max)throw new RangeError('PV maximum : minimum 1');
 state.mrcMax[key]=next.max;
 if(key.startsWith('slot'))state.slots[+key.slice(4)]=next.current;else state[key]=next.current;
 return next;
}
const panel=el('article',undefined,'panel full mrc-panel');
const title=el('h2','Contrôle manuel des ressources');const status=el('div','','mrc-status');
status.setAttribute('role','status');status.setAttribute('aria-live','polite');
const quick=el('div',undefined,'mrc-grid');const advanced=el('details');advanced.append(el('summary','Tous les compteurs et états'));const deep=el('div',undefined,'mrc-grid');advanced.append(deep);
const bookPanel=el('article',undefined,'panel full mrc-panel');const bookStatus=el('div','','mrc-status');bookStatus.setAttribute('role','status');const book=el('div',undefined,'mrc-grid');bookPanel.append(el('h2','Grimoire personnalisé'),el('p','Les entrées modifiées ou ajoutées sont manuelles : aucune dépense, aucun jet ni effet automatique.','meta'),bookStatus,book);
function notice(msg){status.textContent=msg;bookStatus.textContent=msg;}
function commit(fn) {
 try{
  if(S.pending)throw new Error('Terminez ou annulez la résolution en cours.');
  const draft=clone(S);fn(draft);
  // Keep the manual edit in the native persisted undo history; neutral undo is below.
  const undoNext=[...undoStack,{...clone(S),__mrcUndo:true}].slice(-25);
  const priorUndo=localStorage.getItem(KEY+'-undo');
  localStorage.setItem(KEY+'-undo',JSON.stringify(undoNext));
  try{localStorage.setItem(KEY,JSON.stringify(draft))}catch(e){try{if(priorUndo===null)localStorage.removeItem(KEY+'-undo');else localStorage.setItem(KEY+'-undo',priorUndo)}catch{}throw e}
  S=draft;undoStack=undoNext;
  try{render()}catch(e){notice('Ajustement enregistré ; actualisation impossible. Rechargez la page.');return true}notice('Ajustement manuel enregistré.');return true;
 }catch(e){notice(e.message||'Ajustement impossible.');return false;}
}
function set(key,patch){
 let clamp=false;
 if(Object.hasOwn(patch,'max')&&!Object.hasOwn(patch,'current')&&Number(patch.max)<pool(S,key).current){
  if(!confirm('Réduire le maximum et ramener la valeur courante à ce maximum ?'))return false;clamp=true;
 }
 return commit(d=>patchPool(d,key,patch,clamp));
}
function delta(key,n){return set(key,{current:pool(S,key).current+n})}
function valueField(name,initial,change,min,max){
 const label=el('label',name,'mrc-field'),i=el('input');i.type='number';i.value=initial;i.min=min;i.max=max;i.step='1';
 i.onchange=()=>{change(i.value);refresh()};label.append(i);return label;
}
function poolRow(key,editMax){
 const p=pool(S,key),row=el('div',undefined,'mrc-row'),label=el('b',pools[key]);row.append(label);
 const controls=el('div',undefined,'mrc-controls');const minus=button('−',()=>delta(key,-1)),plus=button('+',()=>delta(key,1));minus.disabled=p.current===0;plus.disabled=p.current===p.max;
 minus.setAttribute('aria-label','Diminuer '+pools[key]);plus.setAttribute('aria-label','Augmenter '+pools[key]);
 controls.append(minus,valueField('Courant',p.current,v=>set(key,{current:v}),0,p.max),plus);
 if(editMax)controls.append(valueField('Maximum',p.max,v=>set(key,{max:v}),key==='hp'?1:0,999));
 else controls.append(el('span',' / '+p.max,'meta'));
 row.append(controls);return row;
}
function simple(key,name,min,max){return valueField(name,S[key],v=>commit(d=>{d[key]=core.bounded(v,min,max,name)}),min,max)}
function manualText(name,initial,apply){const l=el('label',name,'mrc-field'),i=el('input');i.type='text';i.maxLength=180;i.value=initial||'';i.onchange=()=>apply(i.value);l.append(i);return l}
function selectField(name,value,opts,fn){const l=el('label',name,'mrc-field'),s=el('select');for(const [v,t] of opts){const o=el('option',t);o.value=v;s.append(o)}s.value=value;s.onchange=()=>fn(s.value);l.append(s);return l}
const nativeCards=new Map([...document.querySelectorAll('#spellGroups .spell')].map(c=>[c.querySelector('h3').textContent,c]));
const nativeSpells=new Map(spells.map(s=>[s.name,s]));
const nativeId=n=>'native:'+n;
function override(name){return S.mrcBook[nativeId(name)]}
function refreshBook(){
 book.replaceChildren();
 for(const [name,card] of nativeCards){
  const o=override(name);card.dataset.mrcDisabled=o?'true':'false';if(!window.WonqNativeBookFilter)card.hidden=!!o;
  if(!o){const s=nativeSpells.get(name)||{level:0},r=el('div',undefined,'mrc-row');
   r.append(el('b',name),el('span','N'+s.level,'meta'),button('Modifier',()=>editSpell(nativeId(name),{name,level:s.level,effect:s.effect||s.summary||'',cost:s.cost||'',concentration:s.concentration?'Oui':'Non',source:s.source||''})),button('Retirer',()=>{if(confirm('Retirer '+name+' du grimoire et des raccourcis ? Une concentration déjà active reste inchangée.'))commit(d=>{d.mrcBook[nativeId(name)]={removed:true,name}})}));book.append(r);
  }
 }
 for(const [id,s] of Object.entries(S.mrcBook)){
  if(!s||typeof s!=='object')continue;
  const r=el('div',undefined,'mrc-row');
  if(s.removed){r.append(el('b',s.name+' · retiré'),button('Restaurer',()=>commit(d=>{delete d.mrcBook[id]})));}
  else{r.append(el('b',s.name+' · N'+s.level),el('span',[s.cost,s.school,s.range,s.components,s.duration,s.targets,s.concentration,s.effect,s.notes,s.source].filter(Boolean).join(' · '),'meta'),button('Modifier',()=>editSpell(id,s)),button('Retirer',()=>{if(confirm('Retirer cette entrée ?'))commit(d=>{if(id.startsWith('native:'))d.mrcBook[id]={removed:true,name:id.slice(7)};else delete d.mrcBook[id]})}));if(id.startsWith('native:'))r.append(button('Restaurer la fiche native',()=>commit(d=>{delete d.mrcBook[id]})))}
  book.append(r);
 }
 window.WonqNativeBookFilter?.();
 book.append(button('Ajouter un sort',()=>editSpell('custom:'+Date.now(),{name:'',level:0,effect:'',cost:'',source:''})));
 for(const [name,ids] of Object.entries({'Murmures dissonants':['dissonantButtons'],'Moquerie cruelle':['mockery'],'Mot de guérison':['healingButtons'],'Injonction':['commandFree','commandSlot'],'Foulée brumeuse':['quickMisty','mistyFree','mistySlot']})){
  for(const id of ids){const n=document.getElementById(id);if(n)n.hidden=!!override(name);}
 }
}
function editSpell(id,entry){
 const dialog=el('dialog',undefined,'mrc-dialog');let fields={...entry};
 const form=el('form');form.append(el('h2','Fiche de sort manuelle'),el('p','Une concentration déjà active reste inchangée.','meta'));
 for(const [key,label] of [['name','Nom'],['cost','Économie / coût'],['school','École / type'],['range','Portée'],['components','Composantes'],['duration','Durée'],['targets','Cibles'],['concentration','Concentration'],['effect','Description et effets'],['notes','Notes de résolution'],['source','Source']]){
  const l=el('label',label,'mrc-field'),i=el(key==='effect'?'textarea':'input');i.value=fields[key]||'';i.maxLength=key==='effect'?4000:180;i.oninput=()=>fields[key]=i.value;l.append(i);form.append(l);
 }
 const l=el('label','Niveau','mrc-field'),i=el('input');i.type='number';i.min=0;i.max=9;i.value=fields.level;i.oninput=()=>fields.level=i.value;l.append(i);form.append(l);
 const warning=el('p','','meta');form.append(warning,button('Enregistrer',()=>{
  try{const name=String(fields.name).trim();if(!name)throw new Error('Nom obligatoire');const level=core.bounded(fields.level,0,9,'Niveau');
  if(commit(d=>{d.mrcBook[id]={name,level,...Object.fromEntries(['cost','school','range','components','duration','targets','concentration','effect','notes','source'].map(k=>[k,String(fields[k]||'')]))};}))dialog.close();else warning.textContent=status.textContent;
  }catch(e){warning.textContent=e.message}
 }),button('Annuler',()=>dialog.close()));dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();
}
function refresh(){
 $('#hp').max=S.mrcMax.hp;$('#hp').title='PV maximum : '+S.mrcMax.hp;$('#mrc-ac').textContent=S.baseAc+S.acBonus;
 quick.replaceChildren(...['hp','insp','dodge','memory','staffCharges','mistyFree','commandFree','slot1','slot2','slot3','slot4'].map(k=>poolRow(k,false)));
 deep.replaceChildren(...Object.keys(pools).map(k=>poolRow(k,true)),simple('thp','PV temporaires',0,9999),simple('baseAc','CA de base',0,99),simple('acBonus','Modificateur CA',-99,99),simple('deathSuccess','Sauvegardes mort réussies',0,3),simple('deathFail','Sauvegardes mort ratées',0,3),simple('fatigue','Fatigue',0,6));
 deep.append(manualText('Concentration',S.concentration,v=>commit(d=>{d.concentration=v.trim()||null})),selectField('Conte mémorisé',S.tale||'', [['','Aucun'],...Object.entries(tales).filter(([,t])=>t).map(([v,t])=>[v,t.name])],v=>commit(d=>{d.tale=v?+v:null;d.taleChoices=null;})),selectField('Sort de séance',S.sessionSpell,[['','Aucun'],...[...$('#sessionSpell').options].filter(o=>o.value).map(o=>[o.value,o.textContent])],v=>commit(d=>{d.sessionSpell=v})));
 for(const k of Object.keys(S.econ))deep.append(selectField(k,S.econ[k]?'1':'0',[['0','Disponible'],['1','Utilisé']],v=>commit(d=>{d.econ[k]=+v})));
 deep.append(manualText('États (séparés par virgules)',S.conditions.join(', '),v=>commit(d=>{d.conditions=v.split(',').map(x=>x.trim()).filter(Boolean);d.cortege=d.conditions.includes('Cortège actif')})));
 for(const r of S.mrcCustom){const wrap=el('div',undefined,'mrc-row');wrap.append(el('b',r.name),valueField('Courant',r.current,v=>commit(d=>{const a=d.mrcCustom.find(x=>x.id===r.id);Object.assign(a,core.updatePool(a,{current:v},{limit:999}))}),0,r.max),valueField('Maximum',r.max,v=>{const clamp=Number(v)<r.current&&confirm('Ramener la valeur courante au maximum ?');commit(d=>{const a=d.mrcCustom.find(x=>x.id===r.id);Object.assign(a,core.updatePool(a,{max:v},{limit:999,clamp}))})},0,999),button('Retirer',()=>{if(confirm('Retirer cette ressource ?'))commit(d=>{d.mrcCustom=d.mrcCustom.filter(x=>x.id!==r.id)})}));deep.append(wrap)}
 deep.append(button('Ajouter une ressource / quantité',()=>{const name=prompt('Nom de la ressource');if(name&&name.trim())commit(d=>{d.mrcCustom.push({id:'mrc:'+Date.now(),name:name.trim().slice(0,100),current:0,max:1})})}));
 refreshBook();
}
panel.append(title,status,quick,advanced);$('#combat .grid').append(panel);$('#spells .grid').append(bookPanel);
const nativeRender=render;render=function(){nativeRender();refresh()};
$('#hp').onchange=e=>{set('hp',{current:e.target.value});refresh()};$('#thp').onchange=e=>{commit(d=>{d.thp=core.bounded(e.target.value,0,9999,'PV temporaires')});refresh()};
$('#saveSessionSpell').onclick=()=>commit(d=>{d.sessionSpell=$('#sessionSpell').value});
$('#concState').onclick=()=>{if(S.concentration)commit(d=>{d.concentration=null})};
for(const b of $$('.condition'))b.onclick=()=>commit(d=>{const c=b.dataset.condition;d.conditions=d.conditions.includes(c)?d.conditions.filter(x=>x!==c):[...d.conditions,c];d.cortege=d.conditions.includes('Cortège actif')});
for(const b of $$('[data-econ]'))b.onclick=()=>commit(d=>{const k=b.dataset.econ;d.econ[k]=d.econ[k]?0:1});
const nativeUndo=undo;undo=function(){if(S.pending)return notice('Terminez ou annulez la résolution en cours.');if(!undoStack.at(-1)?.__mrcUndo)return nativeUndo();const previous=undoStack.pop();delete previous.__mrcUndo;S=normalize(previous);S.pending=null;save();render();notice('État précédent restauré.');};
$('#undo').onclick=$('#undo2').onclick=undo;
window.WonqMRC={set,delta,patchPool,pool,pools};
refresh();
})();
