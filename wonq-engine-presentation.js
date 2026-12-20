/* Presentation adapter for the pinned Wonq engine + AideDD and FX modules.
 * Exact anchors are validated; all numbers come from the already-resolved action.
 */
(function(root){
'use strict';
const edits = [
  [
    "function record(title,text,type='',fxType=type){",
    "let wonqLastStructured=null;\nfunction record(title,text,type='',fxType=type,result=null){"
  ],
  [
    "S.lastResult=title+' · '+text;showRibbon(title,text);if(fxType",
    "S.lastResult=title+' · '+text;showRibbon(title,text);wonqLastStructured=result?{...result,title}:null;if(wonqLastStructured)wonqShowStructured(wonqLastStructured);if(fxType"
  ],
  [
    "record=function(title,text,type='',fxType=type){wonqFxRecordContext={title,text};const result=wonqRecordBase(title,text,type,fxType);",
    "record=function(title,text,type='',fxType=type,structured=null){wonqFxRecordContext={title,text};const result=wonqRecordBase(title,text,type,fxType,structured);"
  ],
  [
    "return{natural:rollMode==='adv'?Math.max(a,b):rollMode==='dis'?Math.min(a,b):a,detail:",
    "return{natural:rollMode==='adv'?Math.max(a,b):rollMode==='dis'?Math.min(a,b):a,dice:rollMode==='normal'?[a]:[a,b],mode:rollMode,detail:"
  ],
  [
    " · aucun dégât`,'fail');return}const crit=",
    " · aucun dégât`,'fail',undefined,{attack:wonqAttackResult(r,data,false)});return}const crit="
  ],
  [
    "${m.total} ${data.type}`,crit?'crit':'physical')}",
    "${m.total} ${data.type}`,crit?'crit':'physical',undefined,{attack:wonqAttackResult(r,data,true),damages:[{type:data.type,amount:m.total,dice:m.rolls,formula:(data.n*(crit?2:1))+'d'+data.s,bonus:data.mod}]})}"
  ],
  [
    "let amount=0;if(d.damage){const roll=",
    "let amount=0,damages=[];if(d.damage){const roll="
  ],
  [
    "S.turnDamage+=amount}text+=' · '+(success?d.onSuccess:d.onFail);record(d.name,text,success&&amount===0?'spirit':d.fx||'psychic')}",
    "S.turnDamage+=amount;const focalizer=d.name==='Moquerie cruelle'||d.name.startsWith('Murmures dissonants');damages=[{type:d.damage.type,amount,dice:focalizer?[...roll.rolls,d.damage.mod]:roll.rolls,formula:d.damage.n+'d'+d.damage.s+(focalizer?' + 1d6 focaliseur':''),bonus:focalizer?undefined:d.damage.mod||0,detail:'JdS '+d.save+' DD '+(d.dc||16)+' · '+(success?(d.half?'réussi · moitié':'réussi · aucun dégât'):'échoué')+' · '+(success?d.onSuccess:d.onFail)}]}text+=' · '+(success?d.onSuccess:d.onFail);record(d.name,text,success&&amount===0?'spirit':d.fx||'psychic',undefined,damages.length?{damages}:{outcomes:[{target:'JdS '+d.save+' · DD '+(d.dc||16),verdict:(success?'Réussi':'Échoué')+' · '+(success?d.onSuccess:d.onFail)}]})}"
  ],
  [
    "record(spell.name,text,'heal');return",
    "record(spell.name,text,'heal',undefined,{heals:[{amount:total,dice:[...r.rolls,focus],formula:(spell.heal.n+(level-spell.base))+'d'+spell.heal.s+' + 1d6 focaliseur',bonus:spell.heal.mod}]});return"
  ],
  [
    "record('Dégâts reçus',`${n} dégâts : ${absorbed} absorbés par les PV temporaires, ${n-absorbed} appliqués aux PV.`,'fail')",
    "record('Dégâts reçus',`${n} dégâts : ${absorbed} absorbés par les PV temporaires, ${n-absorbed} appliqués aux PV.`,'fail',undefined,{damages:[{amount:n,detail:absorbed+' absorbés par les PV temporaires · '+Math.max(0,before.hp-S.hp)+' PV perdus'}]})"
  ],
  [
    "record('Soins reçus',`${S.hp-old} PV récupérés.`,'heal')",
    "record('Soins reçus',`${S.hp-old} PV récupérés.`,'heal',undefined,{heals:[{amount:S.hp-old}]})"
  ],
  [
    "record('Esquive Hadozee',`Réduction de ${r} dégâts (1d6+3) · ${S.dodge}/${S.mrcMax.dodge} restantes.`,'physical')",
    "record('Esquive Hadozee',`Réduction de ${r} dégâts (1d6+3) · ${S.dodge}/${S.mrcMax.dodge} restantes.`,'physical',undefined,{protections:[{label:'RÉDUCTION DE DÉGÂTS',amount:r}]})"
  ],
  [
    "r+' dégâts de force à l’attaquant · la cible dépense sa réaction.','spirit','tale5')",
    "r+' dégâts de force à l’attaquant · la cible dépense sa réaction.','spirit','tale5',{damages:[{type:'force',amount:r,dice:[r],formula:'1d8'}]})"
  ],
  [
    "'+'+r+' dégâts nécrotiques · victime effrayée jusqu’à la fin de son prochain tour.','spirit','tale8')",
    "'+'+r+' dégâts nécrotiques · victime effrayée jusqu’à la fin de son prochain tour.','spirit','tale8',{damages:[{type:'necrotic',amount:r,dice:[r],formula:'1d8',detail:'Victime effrayée'}]})"
  ],
  [
    "r+' PV rendus à chacune des deux cibles.','heal','tale3')",
    "r+' PV rendus à chacune des deux cibles.','heal','tale3',{heals:[{amount:r,formula:'1d8 + 5 · par cible (2 cibles)',dice:[r-5]}]})"
  ],
  [
    "r+' PV temporaires et +3 m de vitesse tant que ces PV temporaires subsistent.','heal','tale6')",
    "r+' PV temporaires et +3 m de vitesse tant que ces PV temporaires subsistent.','heal','tale6',{heals:[{kind:'temporary',amount:r,formula:'1d8 + 8',dice:[r-8]}]})"
  ],
  [
    "function showRibbon(title,text){const r=$('#ribbon');",
    "function wonqAttackResult(r,data,hit){return {total:r.natural+data.bonus,dice:r.dice||[r.natural],mode:r.mode,bonus:data.bonus,critical:hit&&r.natural===20,verdict:hit?(r.natural===20?'Critique':'Touché'):(r.natural===1?'1 naturel · Raté':'Raté')}}\nfunction wonqShowStructured(value){try{const shown=window.CompanionResultFocus?.showStructured(value);if(shown){clearTimeout(ribbonTimer);collapseRibbon()}return shown}catch(e){console.warn('Wonq result focus:',e);return false}}\nfunction showRibbon(title,text){window.CompanionResultFocus?.hide();const replay=title==='Dernier résultat'?wonqLastStructured:null;wonqLastStructured=replay;const r=$('#ribbon');"
  ],
  [
    "function startAttack(data,{spendAction=true}={}){const before=",
    "function startAttack(data,{spendAction=true}={}){window.CompanionResultFocus?.hide();const before="
  ],
  [
    "function startSave(data){const before=",
    "function startSave(data){window.CompanionResultFocus?.hide();const before="
  ],
  [
    "ribbonTimer=setTimeout(collapseRibbon,4200)}function collapseRibbon",
    "ribbonTimer=setTimeout(collapseRibbon,4200);if(replay)wonqShowStructured(replay)}function collapseRibbon"
  ]
];
function patch(html){
 for(const [from,to] of edits){
  const pos=html.indexOf(from);
  if(pos<0||html.indexOf(from,pos+from.length)>=0)throw new Error('Wonq presentation anchor mismatch: '+from.slice(0,75));
  html=html.slice(0,pos)+to+html.slice(pos+from.length);
 }
 return html;
}
const api={patch};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WonqEnginePresentation=api;
})(typeof window!=='undefined'?window:globalThis);
