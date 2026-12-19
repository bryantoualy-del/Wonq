/* RPG Connect: illustrative spell catalogue, preserving the original cast handlers. */
(function(){
  'use strict';
  const art=Object.freeze({
    'Lueurs féeriques':['faerie-fire.webp','#e5b963'],
    'Détection de la magie':['detect-magic.webp','#7acabd'],
    'Suggestion':['suggestion.svg','#e09dce'],
    'Invisibilité':['invisibility.webp','#9f9ee7'],
    'Restauration partielle':['restoration.webp','#77d2a4'],
    'Motif hypnotique':['hypnotic-pattern.webp','#d6a4ed'],
    'Dissipation de la magie':['dispel-magic.svg','#9acde8'],
    'Porte dimensionnelle':['dimension-door.webp','#b4a1ed'],
    'Invisibilité supérieure':['greater-invisibility.webp','#99d4db'],
    'Murmures dissonants':['dissonant-whispers.svg','#d99be3'],
    'Moquerie cruelle':['vicious-mockery.svg','#e5a0ca'],
    'Mot de guérison':['healing-word.svg','#77d2a4']
  });
  function icon(name){
    const pair=art[name];if(!pair)return null;
    const frame=document.createElement('span');frame.className='wonq-spell-art';
    frame.style.setProperty('--spell-accent',pair[1]);
    const img=document.createElement('img');img.src='assets/spells/'+pair[0];img.alt='';img.width=64;img.height=64;img.decoding='async';
    if(pair[0].endsWith('.svg'))frame.classList.add('glyph-art');
    frame.append(img);return frame;
  }
  function decorate(){
    const catalogue=document.querySelector('#spellGroups');
    if(catalogue){
      const cards=[...catalogue.querySelectorAll('.spell')];
      cards.forEach(card=>{
        if(card.classList.contains('wonq-illustrated'))return;
        const h=card.querySelector('h3'),eyebrow=card.querySelector('.eyebrow'),cast=card.querySelector('.spellCast');
        if(!h||!eyebrow||!cast)return;
        const name=h.textContent.trim(),picture=icon(name);
        if(!picture)return;
        const header=document.createElement('div');header.className='wonq-spell-heading';
        const info=document.createElement('div');info.className='wonq-spell-info';
        const level=document.createElement('span');level.className='wonq-spell-level';level.textContent='N'+cast.dataset.level;
        const line=document.createElement('div');line.className='wonq-spell-meta';
        line.append(level,eyebrow);info.append(h,line);header.append(picture,info);
        card.prepend(header);card.style.setProperty('--spell-accent',art[name][1]);
        card.classList.add('wonq-illustrated');
      });
      if(cards.length&&cards.every(card=>card.classList.contains('wonq-illustrated')))catalogue.classList.add('wonq-illustrated-catalogue');
    }
    ['dissonantButtons','mockery','healingButtons'].forEach(id=>{
      const panel=document.getElementById(id)?.closest('.panel'),h=panel?.querySelector('h2');if(!h||panel.classList.contains('wonq-quick-illustrated'))return;
      const name=h.textContent.trim(),picture=icon(name);if(!picture)return;
      const header=document.createElement('div');header.className='wonq-quick-heading';h.before(header);header.append(picture,h);panel.classList.add('wonq-quick-illustrated');
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',decorate,{once:true});else decorate();
  document.querySelectorAll('.nav button').forEach(button=>button.addEventListener('click',()=>window.CompanionResultFocus?.hide()));
})();
