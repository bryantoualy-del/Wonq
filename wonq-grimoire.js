/* RPG Connect — grimoire et illustrations de Wonq. Les commandes restent celles du moteur. */
(function(){
  'use strict';
  const art={
    'Assistance':[0,'#95c9b2'],
    'Main de mage':['mage-hand.webp','#a7d6c6'],
    'Illusion mineure':[1,'#b49bcf'],
    'Moquerie cruelle':['vicious-mockery.svg','#e5a0ca'],
    'Lueurs féeriques':['faerie-fire.webp','#e5b963'],
    'Mot de guérison':['healing-word.svg','#77d2a4'],
    'Murmures dissonants':['dissonant-whispers.svg','#d99be3'],
    'Injonction':[2,'#e1ba7d'],
    'Invisibilité':['invisibility.webp','#9f9ee7'],
    'Aide':[3,'#abd297'],
    'Foulée brumeuse':[4,'#83caba'],
    'Motif hypnotique':['hypnotic-pattern.webp','#d6a4ed'],
    'Dissipation de la magie':['dispel-magic.svg','#9acde8'],
    'Lenteur':['slow.svg','#c3add4'],
    'Image majeure':[5,'#c6aedc'],
    'Porte dimensionnelle':['dimension-door.webp','#b4a1ed'],
    'Invisibilité supérieure':['greater-invisibility.webp','#99d4db'],
    'Chute de plume':[6,'#d7e1ce'],
    'Bourrasque':[7,'#8bd2cc'],
    'Détection de la magie':['detect-magic.webp','#7acabd'],
    'Suggestion':['suggestion.svg','#e09dce'],
    'Restauration partielle':['restoration.webp','#77d2a4']
  };

  function element(tag,className,text){
    const node=document.createElement(tag);
    node.className=className;
    if(text) node.textContent=text;
    return node;
  }

  function icon(name){
    const [image,accent]=art[name];
    const frame=element('span','wonq-spell-art');
    frame.setAttribute('aria-hidden','true');
    frame.style.setProperty('--spell-accent',accent);
    if(typeof image==='number'){
      frame.classList.add('atlas-art');
      frame.style.setProperty('--atlas-x',(image%4)*100/3+'%');
      frame.style.setProperty('--atlas-y',Math.floor(image/4)*100+'%');
      return frame;
    }
    const img=element('img','');
    img.src='assets/spells/'+image;
    img.alt='';
    img.width=64;
    img.height=64;
    img.decoding='async';
    if(image.endsWith('.svg')) frame.classList.add('glyph-art');
    frame.append(img);
    return frame;
  }

  function decorateCard(card){
    const title=card.querySelector('h3');
    const name=title.textContent.trim();
    const eyebrow=card.querySelector('.eyebrow');
    const cast=card.querySelector('.spellCast');
    const badgeText=eyebrow.textContent.split(' · ');
    const [economy,...traits]=badgeText;
    const type={action:'action',bonus:'bonus',reaction:'reaction','action bonus':'bonus','réaction':'reaction'}[economy.toLowerCase()];
    const action=element('span','wonq-cast-time',{action:'Action',bonus:'Action bonus',reaction:'Réaction'}[type]||economy);
    action.dataset.cost=type||'action';

    const header=element('div','wonq-spell-heading');
    const info=element('div','wonq-spell-info');
    const meta=element('div','wonq-spell-meta');
    meta.append(action);
    traits.forEach(trait=>meta.append(element('span','wonq-spell-trait',trait==='concentration'?'Concentration':trait.replace('1 charge(s)','1 charge').replace('2 charge(s)','2 charges'))));
    info.append(title,meta);
    header.append(icon(name),info);
    eyebrow.remove();
    card.prepend(header);
    card.style.setProperty('--spell-accent',art[name][1]);
    card.classList.add('wonq-illustrated');

    const controls=cast.closest('.row')||element('div','');
    controls.classList.add('wonq-spell-controls');
    if(!controls.contains(cast)){
      cast.before(controls);
      controls.append(cast);
    }
    const select=card.querySelector('select');
    if(select) controls.prepend(select);
    controls.setAttribute('role','group');
    controls.setAttribute('aria-label','Lancer '+name);
    return name;
  }

  function decorateCatalogue(catalogue){
    const sections=[...catalogue.querySelectorAll(':scope > .spell-level')];
    const tabs=[
      ['all','Tous'],['0','Tours de magie'],['1','Niv. 1'],['2','Niv. 2'],
      ['3','Niv. 3'],['4','Niv. 4'],['staff','Bâton']
    ];
    const records=sections.map(section=>{
      const key=section.dataset.bookLevel||section.querySelector('.spellCast')?.dataset.level||'other';
      section.dataset.bookLevel=key;
      if(key==='0') section.querySelector('h2').textContent='Tours de magie';
      const cards=[...section.querySelectorAll('.spell')].map(card=>({card,name:decorateCard(card)}));
      return {section,key,cards};
    });

    const tools=element('div','wonq-book-tools');
    const search=element('input','wonq-book-search');
    search.type='search';
    search.placeholder='Rechercher un sort…';
    search.setAttribute('aria-label','Rechercher un sort');
    search.autocomplete='off';
    const nav=element('div','wonq-book-levels');
    nav.setAttribute('role','group');
    nav.setAttribute('aria-label','Filtrer les sorts');
    const buttons=tabs.map(([key,label])=>{
      const button=element('button','ability',label);
      button.type='button';
      button.dataset.level=key;
      nav.append(button);
      return button;
    });
    const empty=element('p','wonq-book-empty','Aucun sort trouvé.');
    empty.setAttribute('role','status');
    tools.append(search,nav);
    catalogue.before(tools);
    catalogue.after(empty);

    const other=records.find(record=>record.key==='other')?.section;
    let active='all';
    let extraOpen=Boolean(other?.open);
    let searching=false;
    const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();

    function applyFilter(){
      const query=normalize(search.value);
      if(other&&query&&!searching) extraOpen=other.open;
      if(other&&!query&&searching) other.open=extraOpen;
      searching=Boolean(query);
      buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.level===active)));
      let matches=0;
      records.forEach(({section,key,cards})=>{
        const showLevel=active==='all'||active===key;
        let sectionMatches=0;
        cards.forEach(({card,name})=>{
          card.hidden=card.dataset.mrcDisabled==='true'||!showLevel||!normalize(name).includes(query);
          if(!card.hidden) sectionMatches++;
        });
        section.hidden=sectionMatches===0;
        if(key==='other'&&query) section.open=sectionMatches>0;
        matches+=sectionMatches;
      });
      empty.hidden=matches!==0;
    }

    buttons.forEach(button=>button.addEventListener('click',()=>{
      active=button.dataset.level;
      applyFilter();
    }));
    search.addEventListener('input',applyFilter);
    window.WonqNativeBookFilter=applyFilter;
    applyFilter();
  }

  function mount(){
    const catalogue=document.querySelector('#spellGroups');
    if(catalogue) decorateCatalogue(catalogue);
    ['dissonantButtons','mockery','healingButtons','commandWord'].forEach(id=>{
      const panel=document.getElementById(id)?.closest('.panel');
      const title=panel?.querySelector('h2');
      if(!title) return;
      const header=element('div','wonq-quick-heading');
      title.before(header);
      header.append(icon(title.textContent.trim()),title);
    });
    document.querySelectorAll('.nav button').forEach(button=>button.addEventListener('click',()=>window.CompanionResultFocus?.hide()));
  }

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
