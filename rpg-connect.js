/* Table Libre V5 adapter, loaded inside Wonq's companion IIFE. */
{
  const characterId = 'wonq';
  const invitationKey = 'wonq.rpg-connect.invitation.v5';
  const capabilities = [
    'table-free-v5', 'hybrid-resolution-v4', 'event-receipts', 'initiative-ack',
    'attack-id-ledger', 'authoritative-save-v1', 'state-revisions', 'condition-revisions'
  ];
  const abilityMods = {FOR:-1, DEX:5, CON:2, INT:0, SAG:1, CHA:8};
  const get = id => document.getElementById(id);
  const load = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  };
  const id = () => globalThis.crypto?.randomUUID?.() || 'wonq-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  let invitation, scope, ws, retryTimer;
  let attempt = 0, connected = false, gmOnline = false, status = 'Hors ligne';
  let epoch = id(), revision = 0, lastState = '';
  let syncEpoch, groupRevision, sessionRevision, session, group, targets, ownId, initiative, turnKey;
  let projectedTurn, lastTarget, expirationTimer;
  const retiredEpochs = new Set();
  const localSave = save;
  const localNextTurn = nextTurn;
  const localDamage = damageWonq;
  const localAttack = startAttack;
  const localSaveAction = startSave;

  function parseInvitation(value) {
    const [prefix, endpoint, room, character, token, ...extra] = value.trim().split('|');
    if (prefix !== 'RPGCONNECT' || character !== characterId || !/^[\w-]{6,32}$/.test(room || '') ||
        !token || extra.length) throw Error('Colle une invitation RPG Connect destinée à Wonq.');
    const url = new URL(endpoint);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash ||
        !(url.protocol === 'wss:' || (url.protocol === 'ws:' && local))) throw Error('Adresse wss:// requise.');
    return {endpoint:url.href, room, token};
  }

  function send(message) {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    try { ws.send(JSON.stringify({v:1, ...message})); return true; }
    catch { return false; }
  }

  function setStatus(text) {
    status = text;
    get('rpgConnectStatus').textContent = 'RPG · ' + (connected ? 'connecté' : invitation ? 'connexion…' : 'hors ligne');
    get('rpgConnectStatus').dataset.rpgStatus = connected ? 'connected' : 'offline';
    get('rpgStatusLine').textContent = status;
  }

  function tacticalState() {
    return {
      characterId, characterName:'Wonq',
      hp:{current:S.hp, max:S.mrcMax?.hp??59, temp:S.thp},
      ac:Math.max(0,(S.baseAc??13)+(S.acBonus??0)),
      statuses:[...new Set(S.conditions)],
      concentration:!!S.concentration,
      turn:{action:!S.econ.action, bonus:!S.econ.bonus, reaction:!S.econ.reaction},
      ...(S.rpgInspiration?.room === scope ? {usedInspiration:S.rpgInspiration.id} : {})
    };
  }

  function sync(force = false) {
    if (!connected) return;
    const state = tacticalState();
    const fingerprint = JSON.stringify(state);
    if (!force && fingerprint === lastState) return;
    if (send({type:'state', state:{...state, stateEpoch:epoch, stateRevision:++revision}})) lastState = fingerprint;
  }

  function getHistory() { return load(scope, {}); }
  function saveReceipt(kind, key, value) {
    const history = getHistory();
    history[kind] = Object.fromEntries(Object.entries({...history[kind], [key]:value}).slice(-60));
    localStorage.setItem(scope, JSON.stringify(history));
  }

  function startSharedTurn() {
    if (!connected || !turnKey || projectedTurn === turnKey || S.pending) return;
    projectedTurn = turnKey;
    if (S.rpgSharedTurn === turnKey || getHistory().turns?.[turnKey]) return;
    S.rpgSharedTurn = turnKey;
    S.turn = S.rpgCombat === session.combatId ? S.turn + 1 : 1;
    S.rpgCombat = session.combatId;
    S.round = session.round;
    S.turnDamage = 0;
    S.econ = {action:0, bonus:0, reaction:0, move:0};
    for (const [name, remaining] of Object.entries(S.rpgConditionTurns || {})) {
      if (remaining > 1) S.rpgConditionTurns[name] = remaining - 1;
      else {
        delete S.rpgConditionTurns[name];
        S.conditions = S.conditions.filter(condition => condition !== name);
      }
    }
    record('Tour de Wonq', 'Action, action bonus, réaction et mouvement restaurés.');
    saveReceipt('turns', turnKey, true);
  }

  save = function() {
    localSave();
    if (!S.concentration && get('rpgConcentrationCheck')) get('rpgConcentrationCheck').hidden = true;
    sync();
    if (connected && turnKey && projectedTurn !== turnKey && !S.pending) queueMicrotask(startSharedTurn);
  };

  function clearSharedState() {
    group = [];
    targets = [];
    session = null;
    ownId = null;
    initiative = null;
    turnKey = null;
    groupRevision = -1;
    sessionRevision = -1;
  }
  clearSharedState();

  function disconnect(text = 'Hors ligne', forget = true) {
    clearTimeout(retryTimer);
    const previous = ws;
    ws = null;
    invitation = null;
    connected = gmOnline = false;
    clearSharedState();
    if (forget) localStorage.removeItem(invitationKey);
    previous?.close();
    setStatus(text);
    renderNetwork();
  }

  function connect(text) {
    const parsed = parseInvitation(text);
    disconnect('Connexion…', false);
    invitation = parsed;
    scope = invitationKey + ':' + parsed.endpoint + '|' + parsed.room;
    localStorage.setItem(invitationKey, JSON.stringify(text.trim()));
    retiredEpochs.clear();
    syncEpoch = null;
    projectedTurn = null;
    lastTarget = null;
    epoch = id();
    revision = attempt = 0;
    open();
  }

  function open() {
    const socket = ws = new WebSocket(invitation.endpoint);
    socket.onopen = () => {
      if (ws !== socket) return;
      send({type:'hello', role:'player', characterId, protocolVersion:1, requiredCapabilities:['table-free-v5'],
        clientCapabilities:capabilities, room:invitation.room, token:invitation.token});
    };
    socket.onmessage = ({data}) => {
      if (ws !== socket) return;
      try { receive(JSON.parse(data)); }
      catch { setStatus('Synchronisation interrompue · vérifie la connexion.'); }
    };
    socket.onclose = ({code}) => {
      if (ws !== socket) return;
      ws = null;
      connected = gmOnline = false;
      clearSharedState();
      if (code >= 4000) return disconnect('Connexion fermée · vérifie l’invitation.');
      setStatus('Connexion perdue · reconnexion automatique.');
      renderNetwork();
      retryTimer = setTimeout(open, Math.min(30000, 1000 * 2 ** Math.min(attempt++, 5)));
    };
  }

  function acknowledge(command, result = 'received') {
    send({type:'command-ack', id:command, result});
  }

  function receive(message) {
    if (message.v !== 1) return;
    if (message.type === 'error') return disconnect(message.message || 'Connexion refusée.');
    if (message.type === 'welcome') {
      if (message.protocolVersion !== 1 || !message.capabilities?.includes('table-free-v5') ||
          message.payload?.sessionMode !== 'table-free') return disconnect('Une salle Table Libre V5 est requise.');
      connected = true;
      attempt = 0;
      setStatus('Session ' + invitation.room + ' · Table Libre');
      sync(true);
    }
    if (!connected || (message.room && message.room !== invitation.room)) return;
    if (message.type === 'table-presence') {
      gmOnline = message.payload?.gmOnline === true;
      setStatus(gmOnline ? 'Session ' + invitation.room + ' · Table Libre' : 'Session ' + invitation.room + ' · attente du MJ');
      if (gmOnline && initiative?.event) send({type:'event', event:initiative.event});
      if (gmOnline) resendTurnEnd();
    }
    if (message.type === 'session-mode' && message.payload?.mode !== 'table-free') return disconnect('La salle a quitté le Mode Table Libre.');
    if (message.type === 'ack') {
      if (initiative?.event?.id === message.id) {
        acknowledge(initiative.command, 'initiative-submitted');
        initiative = null;
        setStatus('Initiative envoyée · validation du MJ');
      }
      const sent = turnKey && getHistory().ends?.[turnKey];
      if (sent?.id === message.id && !sent.acknowledged) {
        saveReceipt('ends', turnKey, {...sent, acknowledged:true});
        setStatus('Fin de tour signalée · le MJ garde la main');
      }
    }
    const event = message.event;
    if (message.type === 'command' && message.characterId === characterId &&
        event?.characterId === characterId && typeof event.id === 'string') {
      applyCommand(event);
    }
    renderNetwork();
  }

  function applyCommand(event) {
    const payload = event.payload || {};
    if (['initiative:request','initiative:retry'].includes(event.type)) {
      if (!payload.requestId || session?.phase === 'fight') return acknowledge(event.id, 'stale');
      if (initiative?.command === event.id) {
        if (initiative.event && gmOnline) send({type:'event', event:initiative.event});
        return;
      }
      if (initiative && initiative.requestId !== payload.requestId) acknowledge(initiative.command, 'superseded');
      initiative = {command:event.id, requestId:payload.requestId, event:getHistory().initiatives?.[event.id]};
      if (initiative.event && gmOnline) send({type:'event', event:initiative.event});
      return;
    }
    if (['state:sync','targets:set','message:gm'].includes(event.type)) {
      const nextEpoch = payload.syncEpoch || payload.session?.syncEpoch;
      if (nextEpoch) {
        if (retiredEpochs.has(nextEpoch)) return acknowledge(event.id, 'stale');
        if (syncEpoch !== nextEpoch) {
          if (syncEpoch) retiredEpochs.add(syncEpoch);
          syncEpoch = nextEpoch;
          const pendingInitiative = initiative;
          clearSharedState();
          initiative = pendingInitiative;
        }
      }
      const gr = payload.groupRevision ?? payload.syncRevision;
      if (Number.isSafeInteger(gr) && gr > groupRevision) {
        groupRevision = gr;
        if (Array.isArray(payload.conditionActors)) group = payload.conditionActors;
        if (Array.isArray(payload.targets)) targets = payload.targets;
        if (payload.healthActorId) ownId = payload.healthActorId;
      }
      const sr = payload.session?.sessionRevision ?? payload.syncRevision;
      if (payload.session && Number.isSafeInteger(sr) && sr > sessionRevision) {
        sessionRevision = sr;
        session = payload.session;
        turnKey = null;
        if (session.phase === 'fight' && initiative) {
          acknowledge(initiative.command, 'initiative-closed-by-gm');
          initiative = null;
        }
        if (session.phase === 'fight' && session.activeCharacterId === characterId && !session.markerOnly &&
            typeof session.combatId === 'string' && session.combatId && typeof session.activeParticipantId === 'string' &&
            Number.isSafeInteger(session.round) && Number.isSafeInteger(session.turnStartRevision)) {
          turnKey = JSON.stringify([session.combatId, session.activeParticipantId, session.turnStartRevision]);
          startSharedTurn();
          resendTurnEnd();
        }
      }
    }
    acknowledge(event.id);
  }

  function sendInitiative(dieValue) {
    if (!gmOnline || !initiative || initiative.event || !Number.isInteger(dieValue) || dieValue < 1 || dieValue > 20) return;
    const bonus = 3;
    const event = {id:id(), characterId, type:'initiative:rolled', timestamp:new Date().toISOString(),
      payload:{requestId:initiative.requestId, dice:[dieValue], chosen:dieValue, bonus, total:dieValue + bonus, mode:'manual'}};
    saveReceipt('initiatives', initiative.command, event);
    initiative.event = event;
    send({type:'event', event});
    showRibbon('Initiative', dieValue + ' + ' + bonus + ' = ' + (dieValue + bonus) + ' · validation du MJ');
    renderNetwork();
  }

  function resendTurnEnd() {
    const event = turnKey && getHistory().ends?.[turnKey];
    if (gmOnline && event && !event.acknowledged) {
      const {acknowledged, ...wireEvent} = event;
      send({type:'event', event:wireEvent});
    }
  }

  nextTurn = function() {
    if (!invitation) return localNextTurn();
    if (!gmOnline || !turnKey || S.pending || getHistory().ends?.[turnKey]) return;
    const event = {id:id(), characterId, type:'turn:end-request', timestamp:new Date().toISOString(),
      combatId:session.combatId, payload:{participantId:session.activeParticipantId, turnStartRevision:session.turnStartRevision}};
    saveReceipt('ends', turnKey, event);
    resendTurnEnd();
    renderNetwork();
  };

  function selfEffects() {
    return group.find(actor => actor.companionId === characterId || actor.id === ownId)?.conditions || [];
  }

  function currentInspiration() {
    return selfEffects().find(effect => effect.origin === 'rpg-table-inspiration' &&
      effect.expiresAt > Date.now() && effect.effectId !== (S.rpgInspiration?.room === scope && S.rpgInspiration?.id) &&
      !getHistory().used?.[effect.effectId]);
  }

  function changeCondition(name, rounds) {
    if (!name || name.length > 80) return;
    snapshot();
    S.rpgConditionTurns ||= {};
    if (rounds === null) {
      S.conditions = S.conditions.filter(value => value !== name);
      delete S.rpgConditionTurns[name];
    } else {
      S.conditions = [...new Set([...S.conditions, name])];
      if (rounds > 0) S.rpgConditionTurns[name] = rounds;
      else delete S.rpgConditionTurns[name];
    }
    record('État · ' + name, rounds === null ? 'Retiré.' : rounds ? rounds + ' tour(s) de Wonq.' : 'Actif jusqu’au retrait.');
    renderNetwork();
  }

  damageWonq = function(amount) {
    const concentration = S.concentration;
    localDamage(amount);
    if (amount > 0 && concentration) {
      const button = get('rpgConcentrationCheck');
      const dc = Math.max(10, Math.floor(amount / 2));
      button.textContent = 'JdS concentration · DD ' + dc;
      button.dataset.dc = dc;
      button.hidden = false;
    }
  };

  function showActionTarget(detail) {
    const target = get('rpgTarget').selectedOptions[0];
    if (connected && target?.value) get(detail).textContent += ' · Cible : ' + target.textContent;
  }

  startAttack = function(...args) {
    const before = S.pending;
    localAttack(...args);
    if (S.pending?.kind === 'attack' && S.pending !== before) showActionTarget('attackDetail');
  };

  startSave = function(...args) {
    const before = S.pending;
    localSaveAction(...args);
    if (S.pending?.kind === 'save' && S.pending !== before) showActionTarget('saveDetail');
  };

  function doSave(form) {
    const modifier = abilityMods[form.ability.value];
    const raw = form.d20.value;
    const mode = form.mode.value;
    const rolls = raw ? [Number(raw)] : mode === 'normal' ? [die(20)] : [die(20), die(20)];
    const natural = mode === 'adv' ? Math.max(...rolls) : Math.min(...rolls);
    const d4 = form.blessing.checked && selfEffects().some(effect => effect.origin === 'rpg-table-blessing') ? die(4) : 0;
    const total = natural + modifier + d4;
    const detail = rolls.join(' / ') + ' · total ' + total + (d4 ? ' (Bénédiction +' + d4 + ')' : '') +
      (form.dc.value ? ' · DD ' + form.dc.value : '') + ' · résultat à valider à la table';
    get('rpgSaveResult').textContent = detail;
    showRibbon('Sauvegarde ' + form.ability.value, detail);
    get('rpgInspirationTotal').value = total;
  }

  function useInspiration() {
    const effect = currentInspiration();
    const totalInput = get('rpgInspirationTotal');
    const manual = get('rpgInspirationDie');
    if (!effect || !totalInput.value || !totalInput.checkValidity() || !manual.checkValidity()) return;
    const bonus = manual.value ? Number(manual.value) : die(10);
    const total = Number(totalInput.value) + bonus;
    S.rpgInspiration = {id:effect.effectId, room:scope};
    saveReceipt('used', effect.effectId, true);
    record('Inspiration de Kobe', 'd10 +' + bonus + ' · total ' + total + ' · annonce le résultat au MJ.');
    totalInput.value = manual.value = '';
    get('rpgSaveResult').textContent = 'Inspiration · total ' + total;
    renderNetwork();
  }

  function renderNetwork() {
    const button = get('nextTurn');
    if (button) {
      const signalling = !!(invitation && turnKey && getHistory().ends?.[turnKey]);
      button.textContent = invitation ? (signalling ? 'Fin de tour signalée' : 'Signaler la fin du tour') : 'Tour suivant';
      button.disabled = !!invitation && (!gmOnline || !turnKey || signalling);
    }
    get('rpgSessionTurn').textContent = session?.activeName ? 'Round ' + session.round + ' · ' + session.activeName : '';
    get('rpgInitiative').hidden = !initiative;
    if (initiative) get('rpgInitiativeButton').disabled = !!initiative.event || !gmOnline;
    get('rpgActingGroup').hidden = !connected;
    const selector = get('rpgTarget');
    const oldTarget = selector.value || lastTarget;
    const available = [...new Map([...group, ...targets].filter(actor => actor.id && actor.companionId !== characterId && actor.id !== ownId)
      .map(actor => [actor.id, actor])).values()];
    const catalog = JSON.stringify(available.map(actor => [actor.id, actor.name]));
    if (selector.dataset.catalog !== catalog) {
      selector.dataset.catalog = catalog;
      selector.replaceChildren(new Option('Choisir une cible', ''), ...available.map(actor => new Option(actor.name, actor.id)));
      selector.value = available.some(actor => actor.id === oldTarget) ? oldTarget : '';
    }
    showTarget();
    const effects = selfEffects();
    const inspiration = currentInspiration();
    const blessing = effects.some(effect => effect.origin === 'rpg-table-blessing');
    get('rpgBlessing').hidden = !blessing;
    get('rpgInspiration').hidden = !inspiration;
    const expiry = inspiration?.expiresAt;
    clearTimeout(expirationTimer);
    if (expiry) expirationTimer = setTimeout(renderNetwork, Math.max(0, expiry - Date.now()));
    const statuses = get('rpgConditions');
    statuses.replaceChildren(...S.conditions.map(name => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ability';
      button.textContent = 'Retirer ' + name;
      button.onclick = () => changeCondition(name, null);
      return button;
    }));
  }

  function showTarget() {
    const value = get('rpgTarget').value;
    if (value) lastTarget = value;
    const actor = group.find(row => row.id === value);
    const effects = (actor?.conditions || []).map(condition => condition.name).filter(Boolean);
    const hp = actor?.health;
    get('rpgTargetInfo').textContent = [
      hp && (hp.current + '/' + hp.max + ' PV' + (hp.temp ? ' · ' + hp.temp + ' temporaires' : '')),
      Number.isFinite(actor?.ac) && 'CA ' + actor.ac,
      ...effects
    ].filter(Boolean).join(' · ');
  }

  function openNetwork() {
    const modal = get('rpgConnectModal');
    renderNetwork();
    if (!modal.open) modal.showModal();
  }

  function install() {
    get('nextTurn').onclick = nextTurn;
    const button = document.createElement('button');
    button.id = 'rpgConnectStatus';
    button.type = 'button';
    button.className = 'state clickable';
    button.onclick = openNetwork;
    const concentrationCheck = document.createElement('button');
    concentrationCheck.id = 'rpgConcentrationCheck';
    concentrationCheck.type = 'button';
    concentrationCheck.className = 'state clickable';
    concentrationCheck.hidden = true;
    concentrationCheck.onclick = () => {
      get('rpgChecks').open = true;
      get('rpgSaveAbility').value = 'CON';
      get('rpgSaveDC').value = concentrationCheck.dataset.dc;
      get('rpgSaveResult').textContent = 'Concentration · valide le résultat avec le MJ.';
      openNetwork();
    };
    document.querySelector('.statebar')?.append(button, concentrationCheck);
    const style = document.createElement('style');
    style.textContent = `
      #rpgConnectModal{width:min(620px,calc(100% - 24px));max-height:88dvh;overflow:auto;box-sizing:border-box;
        border:1px solid #6b5b53;border-radius:16px;background:linear-gradient(145deg,#171418,#0e0e10);color:#f5ead8;padding:16px}
      #rpgConnectModal::backdrop{background:#050507dc}
      #rpgConnectModal h2{color:#dec9e7;margin:0}
      #rpgConnectModal p{margin:8px 0}
      #rpgConnectModal form,#rpgConnectModal details{margin-top:12px}
      #rpgConnectModal input,#rpgConnectModal select{max-width:100%;box-sizing:border-box;color:#f5ead8;background:#0c0a0d;
        border:1px solid #514657;border-radius:9px;padding:8px}
      #rpgInvite{width:100%;margin:5px 0}
      #rpgConnectModal button{min-height:40px}
      #rpgConnectStatus[data-rpg-status="connected"]{border-color:#69a99b}
      #rpgConnectModal [hidden]{display:none}
    `;
    document.head.append(style);
    const modal = document.createElement('dialog');
    modal.id = 'rpgConnectModal';
    modal.setAttribute('aria-labelledby','rpgConnectTitle');
    modal.innerHTML = `
      <div class="row"><h2 id="rpgConnectTitle">RPG Connect</h2><button id="rpgClose" class="ability" type="button">Fermer</button></div>
      <p id="rpgStatusLine" role="status"></p><p id="rpgSessionTurn"></p>
      <form id="rpgInitiative" hidden><label>Initiative (d20)<input id="rpgInitiativeDie" type="number" min="1" max="20" placeholder="Lancer"></label>
        <button id="rpgInitiativeButton" class="primary teal">Envoyer au MJ</button></form>
      <section id="rpgActingGroup" hidden>
        <label>Cible de la table <select id="rpgTarget"></select></label>
        <p id="rpgTargetInfo"></p>
      </section>
      <details id="rpgChecks"><summary>Jets de sauvegarde et états</summary>
        <form id="rpgSaveForm">
          <label>Caractéristique <select name="ability" id="rpgSaveAbility"><option>FOR</option><option>DEX</option><option>CON</option><option>INT</option><option>SAG</option><option>CHA</option></select></label>
          <label>DD <input name="dc" id="rpgSaveDC" type="number" min="1" max="99"></label>
          <label>Jet <select name="mode"><option value="normal">Normal</option><option value="adv">Avantage</option><option value="dis">Désavantage</option></select></label>
          <label>d20 physique <input name="d20" type="number" min="1" max="20"></label>
          <label id="rpgBlessing" hidden><input name="blessing" type="checkbox"> Bénédiction (+1d4)</label>
          <button class="ability">Calculer la sauvegarde</button>
        </form>
        <p id="rpgSaveResult" aria-live="polite"></p>
        <form id="rpgConditionForm">
          <label>État <input name="condition" maxlength="80" required></label>
          <label>Tours de Wonq <input name="duration" type="number" min="1" max="100" placeholder="Indéfini"></label>
          <button class="ability">Ajouter l’état</button>
        </form>
        <p id="rpgConditions"></p>
      </details>
      <form id="rpgInspiration" hidden>
        <p>Inspiration de Kobe · d10 pour une attaque, un test de caractéristique ou une sauvegarde</p>
        <label>Total du jet <input id="rpgInspirationTotal" type="number" step="1" required></label>
        <label>d10 physique <input id="rpgInspirationDie" type="number" min="1" max="10"></label>
        <button class="ability">Utiliser l’inspiration</button>
      </form>
      <details id="rpgConnectionSettings"><summary>Connexion</summary>
        <form id="rpgJoin">
          <label>Invitation personnelle <input id="rpgInvite" type="password" placeholder="RPGCONNECT|…" autocomplete="off" required></label>
          <button class="primary teal">Connecter</button>
          <button id="rpgResync" class="ability" type="button">Resynchroniser</button>
          <button id="rpgDisconnect" class="ability" type="button">Déconnecter</button>
        </form>
      </details>
    `;
    document.body.append(modal);
    get('rpgClose').onclick = () => modal.close();
    get('rpgTarget').onchange = showTarget;
    get('rpgResync').onclick = () => sync(true);
    get('rpgDisconnect').onclick = () => disconnect();
    get('rpgJoin').onsubmit = event => {
      event.preventDefault();
      try { connect(get('rpgInvite').value); get('rpgInvite').value = ''; }
      catch (error) { setStatus(error.message); }
    };
    get('rpgInitiative').onsubmit = event => {
      event.preventDefault();
      const input = get('rpgInitiativeDie');
      sendInitiative(input.value ? Number(input.value) : die(20));
      input.value = '';
    };
    get('rpgSaveForm').onsubmit = event => {
      event.preventDefault();
      doSave(event.currentTarget.elements);
      if (event.currentTarget.elements.ability.value === 'CON' && event.currentTarget.elements.dc.value === concentrationCheck.dataset.dc) {
        concentrationCheck.hidden = true;
      }
    };
    get('rpgInspiration').onsubmit = event => {
      event.preventDefault();
      useInspiration();
    };
    get('rpgConditionForm').onsubmit = event => {
      event.preventDefault();
      const form = event.currentTarget;
      changeCondition(form.elements.condition.value.trim(), Number(form.elements.duration.value));
      form.reset();
    };
    setStatus(status);
    renderNetwork();
  }

  install();
  const saved = load(invitationKey, '');
  get('rpgConnectionSettings').open = !saved;
  if (saved) {
    try { connect(saved); }
    catch (error) { disconnect(error.message); }
  }
}
