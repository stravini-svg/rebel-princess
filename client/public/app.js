import { Game, Player, PRINCESSES } from './engine.js';

const $ = (sel) => document.querySelector(sel);
const app = $('#app');
const statusEl = $('#status');

const STATE_KEY = 'rp_mobile_state_v3';

function setStatus(txt) { statusEl.textContent = txt; }

function clearSave() { localStorage.removeItem(STATE_KEY); }

function serialize(game) {
  return {
    numPlayers: game.numPlayers,
    aiLevel: game.aiLevel || 'medium',
    aiPersonality: game.aiPersonality || 'conservative',
    difficulty: game.difficulty,
    round: game.round,
    leaderIndex: game.leaderIndex,
    princesInfiltrated: game.princesInfiltrated,
    roundCardKey: game.roundCard ? game.roundCard.letter : null,
    logs: game.logs,
    players: game.players.map(p => ({
      name: p.name,
      isHuman: p.isHuman,
      aiLevel: p.aiLevel || null,
      personality: p.personality || null,
      totalPoints: p.totalPoints,
      roundPoints: p.roundPoints,
      pointsByRound: p.pointsByRound,
      powerUsed: p.powerUsed,
      princessName: p.princess ? p.princess.name : null,
      hand: p.hand.map(c => ({ suit: c.suit, rank: c.rank, id: c.id })),
      tricksWon: p.tricksWon.map(c => ({ suit: c.suit, rank: c.rank, id: c.id })),
      revealed: Array.from(p.revealed),
      halfHands: p._halfHands || null
    })),
    savedCards: game.savedCards ? Array.from(game.savedCards.entries()).map(([p, c]) => ({ playerName: p.name, card: { suit: c.suit, rank: c.rank, id: c.id } })) : null,
    extra: { _cabrapassed: game._cabrapassed || false },
    turnPos: game._turnPos,
    turnPass: game._turnPass,
    passes: game._passes,
    lastTrickPublic: game._lastTrickPublic,
    lastTrickState: game.lastTrickState,
    trickCtx: game._trickCtx ? {
      trick: game._trickCtx.trick.map(t => ({
        playerIndex: game.players.indexOf(t.player),
        card: { suit: t.card.suit, rank: t.card.rank, id: t.card.id }
      })),
      order: game._trickCtx.order,
      trickFlags: game._trickCtx.trickFlags,
      justPlayedCardId: game._trickCtx.justPlayedCard ? game._trickCtx.justPlayedCard.id : null,
      recomputeOrder: game._trickCtx.recomputeOrder,
      justWon: game._trickCtx.justWon,
      cancelTrickWin: game._trickCtx.cancelTrickWin,
      postTrickSwap: game._trickCtx.postTrickSwap ? {
        winnerIndex: game.players.indexOf(game._trickCtx.postTrickSwap.winner),
        fromTrickCardId: game._trickCtx.postTrickSwap.fromTrick.id,
        fromHandCardId: game._trickCtx.postTrickSwap.fromHand.id
      } : null,
      currentPlayerIndex: game._trickCtx.currentPlayer ? game.players.indexOf(game._trickCtx.currentPlayer) : null,
      engineTurn: game._trickCtx.engineTurn
    } : null
  };
}

function reviveCard(obj) {
  return {
    suit: obj.suit,
    rank: obj.rank,
    id: obj.id,
    isFrog: (obj.suit === 'Mascotes' && obj.rank === 8),
    label() {
      if (this.isFrog) return '🐸 Sapo (8)';
      const icon = { 'Rainhas': '👑', 'Fadas': '🧚', 'Mascotes': '🐾', 'Príncipes': '🤴' }[this.suit] || '';
      return `${icon} ${this.suit} ${this.rank}`;
    }
  };
}

function restore(snapshot) {
  const players = snapshot.players.map(p => {
    const pl = new Player(p.name, p.isHuman, p.aiLevel || snapshot.aiLevel || 'medium', p.personality || snapshot.aiPersonality || 'conservative');
    pl.totalPoints = p.totalPoints || 0;
    pl.roundPoints = p.roundPoints || 0;
    pl.pointsByRound = p.pointsByRound || {};
    pl.powerUsed = !!p.powerUsed;
    pl.hand = (p.hand || []).map(reviveCard);
    pl.tricksWon = (p.tricksWon || []).map(reviveCard);
    pl.revealed = new Set(p.revealed || []);
    pl._halfHands = p.halfHands || null;
    if (p.princessName && PRINCESSES[p.princessName]) {
      const P = PRINCESSES[p.princessName];
      pl.princess = new P();
      pl.princess.owner = pl;
    }
    return pl;
  });
  const g = new Game({ numPlayers: snapshot.numPlayers, difficulty: snapshot.difficulty || 2, players });
  g.aiLevel = snapshot.aiLevel || 'medium';
  g.aiPersonality = snapshot.aiPersonality || 'conservative';
  g.round = snapshot.round;
  g.leaderIndex = snapshot.leaderIndex;
  g.princesInfiltrated = snapshot.princesInfiltrated;
  g.logs = snapshot.logs || [];
  g._cabrapassed = snapshot.extra ? snapshot.extra._cabrapassed : false;
  g._turnPos = snapshot.turnPos || 0;
  g._turnPass = snapshot.turnPass || 0;
  g._passes = snapshot.passes || 1;
  g._lastTrickPublic = snapshot.lastTrickPublic || [];
  g.lastTrickState = snapshot.lastTrickState || null;
  if (snapshot.trickCtx) {
    const t = snapshot.trickCtx;
    const trick = t.trick.map(entry => ({
      player: g.players[entry.playerIndex],
      card: reviveCard(entry.card)
    }));
    const justPlayedCard = t.justPlayedCardId ? trick.find(e => e.card.id === t.justPlayedCardId) : null;
    const postTrickSwap = t.postTrickSwap ? {
      winner: g.players[t.postTrickSwap.winnerIndex],
      fromTrick: reviveCard({ id: t.postTrickSwap.fromTrickCardId }), // simplificado; na prática precisamos do objeto completo
      fromHand: reviveCard({ id: t.postTrickSwap.fromHandCardId })
    } : null;
    const currentPlayer = t.currentPlayerIndex !== null ? g.players[t.currentPlayerIndex] : null;
    g._trickCtx = {
      trick,
      order: t.order,
      trickFlags: t.trickFlags,
      justPlayedCard: justPlayedCard ? justPlayedCard.card : null,
      recomputeOrder: t.recomputeOrder,
      justWon: t.justWon,
      cancelTrickWin: t.cancelTrickWin,
      postTrickSwap,
      currentPlayer,
      engineTurn: t.engineTurn,
      replaceLastPlayed: (newCard) => {
        const lastIdx = g._trickCtx.trick.map(x => x.player).lastIndexOf(g._trickCtx.currentPlayer);
        if (lastIdx >= 0) g._trickCtx.trick[lastIdx].card = newCard;
      }
    };
  }
  return g;
}

function save(game) {
  localStorage.setItem(STATE_KEY, JSON.stringify(serialize(game)));
}

function load() {
  const raw = localStorage.getItem(STATE_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function renderSetup() {
  app.innerHTML = `
    <div class="card">
      <h2>Rebel Princess (Mobile)</h2>
      <p>Versão completa (Princesas + Cartas de Rodada + Pontuação).</p>
      <label>Número de jogadores</label>
      <select id="numPlayers">
        <option value="3">3</option>
        <option value="4">4</option>
      </select>
      <label>Nível da IA</label>
      <select id="aiLevel">
        <option value="easy">Fácil (aleatória)</option>
        <option value="medium" selected>Média (heurísticas)</option>
        <option value="hard">Difícil (Monte Carlo leve)</option>
      </select>
      <label>Personalidade dos bots</label>
      <select id="aiPersonality">
        <option value="conservative" selected>Conservadora (evita pontos)</option>
        <option value="aggressive">Agressiva (busca controle quando baixo risco)</option>
        <option value="chaotic">Caótica (imprevisível)</option>
        <option value="random">Aleatória (mistura)</option>
      </select>
      <label>Seu nome</label>
      <input id="humanName" placeholder="Você" value="Você"/>
      <label>Sua princesa</label>
      <select id="humanPrincess"></select>
      <div style="display:flex; gap:10px; margin-top:12px;">
        <button id="startBtn">Começar</button>
        <button id="resumeBtn">Retomar</button>
        <button id="clearBtn" class="secondary">Limpar Save</button>
      </div>
    </div>
  `;
  const princessSelect = $('#humanPrincess');
  const names = Object.keys(PRINCESSES);
  princessSelect.innerHTML = names.map(n => `<option value="${n}">${n}</option>`).join('');
  $('#resumeBtn').onclick = () => {
    const snap = load();
    if (!snap) { setStatus('Sem partida salva.'); return; }
    game = restore(snap);
    renderGame();
  };
  $('#clearBtn').onclick = () => { clearSave(); setStatus('Save limpo.'); };
  $('#startBtn').onclick = () => {
    const numPlayers = parseInt($('#numPlayers').value, 10);
    const aiLevel = $('#aiLevel').value;
    const aiPersonality = $('#aiPersonality').value;
    const humanName = ($('#humanName').value || 'Você').trim();
    const humanPrincessName = $('#humanPrincess').value;
    const players = [];
    players.push(new Player(humanName, true));
    for (let i = 1; i < numPlayers; i++) players.push(new Player(`Computador ${i}`, false, aiLevel, aiPersonality));
    const remaining = Object.keys(PRINCESSES).slice();
    const take = (name) => {
      const idx = remaining.indexOf(name);
      if (idx >= 0) remaining.splice(idx, 1);
      const P = PRINCESSES[name];
      const pr = new P();
      pr.owner = null;
      return pr;
    };
    players[0].princess = take(humanPrincessName);
    players[0].princess.owner = players[0];
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }
    for (let i = 1; i < players.length; i++) {
      const name = remaining.shift();
      const pr = take(name);
      pr.owner = players[i];
      players[i].princess = pr;
    }
    game = new Game({ numPlayers, difficulty: 2, players });
    game.aiLevel = aiLevel;
    game.aiPersonality = aiPersonality;
    game.startGame();
    stopAutoBots();
    game.startRound();
    renderGame();
  };
}

function renderPrompt() {
  if (!game.request) return '';
  const req = game.request;
  const opts = req.options.map(o => `<button class="choice" data-id="${o.id}">${o.label}</button>`).join('');
  return `
    <div class="overlay">
      <div class="modal">
        <h3>${req.player.name}</h3>
        <p>${req.message}</p>
        <div class="choices">${opts}</div>
      </div>
    </div>
  `;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function computeSeats(players) {
  const n = players.length;
  if (n === 2) return ['bottom', 'top'];
  if (n === 3) return ['bottom', 'left', 'top'];
  if (n === 4) return ['bottom', 'left', 'top', 'right'];
  return ['bottom', 'left', 'top', 'right', 'top2'];
}

function renderFlipCard(label, hidden) {
  const flipped = !hidden;
  return `
    <div class="flipCard ${flipped ? 'flipped' : ''}">
      <div class="flipInner">
        <div class="flipFace flipFront"><div class="cardInner">${escapeHtml(label)}</div></div>
        <div class="flipFace flipBack"><div class="cardInner">🂠</div></div>
      </div>
    </div>
  `;
}

function isCardPlayable(player, card) {
  if (game.request) {
    return game.request.options.some(o => o.id === card.id);
  }
  return true;
}

function animateTrick() {
  window.__rp_ui = window.__rp_ui || {};
  const st = game.lastTrickState;
  if (!st || !st.trickPublic || st.trickPublic.length === 0) {
    window.__rp_ui.revealMasked = false;
    renderGame();
    return;
  }
  const masked = !!(st.flags && st.flags.masked);
  const trickEnded = !!st.winnerName;
  if (masked && trickEnded) {
    if (!window.__rp_ui.revealMasked) {
      window.__rp_ui.revealMasked = true;
    }
  } else {
    window.__rp_ui.revealMasked = false;
  }
  renderGame();
}

function renderHelpOverlay() {
  if (!window.__rp_ui || !window.__rp_ui.showHelp) return '';
  return `
    <div class="overlay">
      <div class="modal">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
          <div>
            <div style="font-weight:900;font-size:14px">Regras rápidas</div>
            <div class="muted" style="margin-top:4px">Objetivo: terminar com a menor pontuação ("propostas").</div>
          </div>
          <button class="btn small" id="closeHelp">Fechar</button>
        </div>
        <div class="muted" style="margin-top:10px;line-height:1.4">
          • Cada rodada tem uma Carta de Rodada que muda regras.<br/>
          • Em cada vaza, siga o naipe líder se puder (salvo efeitos).<br/>
          • Pontos: Príncipe = 1, Sapo (Mascotes 8) = 5.<br/>
          • Rebelde do Baile: se você pegar TODOS os Príncipes e pelo menos 1 Sapo na rodada, faz -10 na rodada.<br/>
          • Algumas Princesas podem ser ativadas uma vez por rodada (você será perguntada).<br/>
        </div>
      </div>
    </div>
  `;
}

function renderGame() {
  const human = game.players.find(p => p.isHuman);
  const roundCardTxt = game.roundCard ? `${game.roundCard.toString()} — ${game.roundCard.desc}` : '—';
  const scoreboard = game.players.map(p => `<tr><td>${p.name}${p.isHuman ? ' (você)' : ''}</td><td>${p.princess ? p.princess.name : '-'}</td><td>${p.totalPoints}</td></tr>`).join('');
  const trick = (game.lastTrickState && game.lastTrickState.trickPublic) || [];
  const shown = trick;
  const masked = !!(game.lastTrickState && game.lastTrickState.flags && game.lastTrickState.flags.masked);
  const leaderName = game.players[game.leaderIndex].name;
  const revealMasked = !!(window.__rp_ui && window.__rp_ui.revealMasked);
  const seatMap = computeSeats(game.players);
  const tablePlayersHtml = game.players.map((p, idx) => {
    const seat = seatMap[idx];
    const played = shown.find(x => x.player === p.name);
    let cardFace = '';
    if (played) {
      const shouldHide = masked && (played.player !== leaderName) && !revealMasked && (!game.lastTrickState || !game.lastTrickState.winnerName);
      const faceLabel = `${played.card.suit} ${played.card.rank}`;
      cardFace = renderFlipCard(faceLabel, shouldHide);
    }
    const leader = idx === game.leaderIndex ? 'leader' : '';
    const win = (game.lastTrickState && game.lastTrickState.winnerName === p.name) ? 'winner' : '';
    return `
      <div class="seat ${seat} ${leader} ${win}">
        <div class="seatName">${p.name}</div>
        <div class="seatMeta">${p.princess ? p.princess.name : ''}</div>
        <div class="seatCard">${cardFace}</div>
        <div class="seatCount">${p.hand.length} cartas</div>
      </div>
    `;
  }).join('');
  const leadSuit = (game.lastTrickState && game.lastTrickState.leadSuit) ? game.lastTrickState.leadSuit : '—';
  const centerInfo = `
    <div class="centerInfo">
      <div class="pill"><b>Rodada</b> ${game.round}/5</div>
      <div class="pill"><b>Naipe líder</b> ${leadSuit}</div>
      <div class="pill"><b>Líder</b> ${game.players[game.leaderIndex].name}</div>
      <div class="pill"><b>Carta da Rodada</b> ${game.roundCard ? game.roundCard.letter : '—'}</div>
    </div>
  `;
  const handCards = human.hand.map(c => {
    const playable = isCardPlayable(human, c);
    return `
      <button class="handCard ${playable ? 'playable' : ''}" data-card="${c.id}">
        ${renderFlipCard(c.label(), false)}
      </button>
    `;
  }).join('');
  const logLines = (window.__rp_ui && window.__rp_ui.showDebug ? game.logs.slice(-40) : game.logs.slice(-8))
    .map(l => `<div class="logline">${escapeHtml(l)}</div>`).join('');
  app.innerHTML = `
    <div class="hud">
      <div class="hudLeft">
        <div class="bigTitle">Mesa</div>
        <div class="muted">${roundCardTxt}</div>
      </div>
      <div class="hudRight">
        <button class="btn small" id="toggleMotion">${(window.__rp_ui && window.__rp_ui.reduceMotion) ? 'Animações: OFF' : 'Animações: ON'}</button>
        <button class="btn small" id="saveBtn">Salvar</button>
        <button class="btn small danger" id="resetBtn">Reiniciar</button>
      </div>
    </div>
    <div class="tableWrap">
      <div class="table">
        ${tablePlayersHtml}
        ${centerInfo}
      </div>
    </div>
    <div class="handWrap">
      <div class="handHeader">
        <div><b>Sua mão</b> <span class="muted">(${human.hand.length})</span></div>
        <div class="handActions">
          <button class="btn primary" id="nextBtn">${game.request ? 'Escolha uma carta' : 'Próximo turno'}</button>
          <button class="btn" id="autoBotsBtn">${(window.__rp_ui && window.__rp_ui.autoBots) ? 'Auto (bots): ON' : 'Auto (bots): OFF'}</button>
          <button class="btn" id="newRoundBtn">Nova rodada</button>
        </div>
      </div>
      <div class="handScroller" id="handScroller">
        ${handCards || '<div class="muted">Sem cartas.</div>'}
      </div>
    </div>
    <div class="panels grid2">
      <div class="panel">
        <h2>Placar</h2>
        <table class="tableScore"><thead><tr><th>Jogador</th><th>Princesa</th><th>Total</th></tr></thead><tbody>${scoreboard}</tbody></table>
      </div>
      <div class="panel">
        <h2>Histórico</h2>
        <div class="log ${(window.__rp_ui && window.__rp_ui.showDebug) ? 'debug' : ''}">${logLines || '<span class="muted">—</span>'}</div>
      </div>
    </div>
    ${renderPrompt()}${renderHelpOverlay()}
  `;
  $('#toggleMotion').onclick = () => {
    if (!window.__rp_ui) window.__rp_ui = {};
    window.__rp_ui.reduceMotion = !window.__rp_ui.reduceMotion;
    renderGame();
  };
  $('#saveBtn').onclick = () => { save(game); setStatus('Salvo.'); };
  $('#resetBtn').onclick = () => {
    stopAutoBots();
    clearSave();
    location.reload();
  };
  $('#newRoundBtn').onclick = () => {
    if (game.round >= 5) { setStatus('Jogo já terminou.'); return; }
    game.startRound();
    if (!window.__rp_ui) window.__rp_ui = {};
    window.__rp_ui.revealMasked = false;
    renderGame();
  };
  $('#nextBtn').onclick = () => {
    if (game.request) {
      setStatus('Escolha uma opção na janela.');
      return;
    }
    stepGame();
    animateTrick();
  };
  $('#autoBotsBtn').onclick = () => {
    if (!window.__rp_ui) window.__rp_ui = {};
    if (window.__rp_ui.autoBots) {
      stopAutoBots();
    } else {
      startAutoBots();
    }
    renderGame();
  };
  const ch = document.getElementById('closeHelp');
  if (ch) ch.onclick = () => { if (window.__rp_ui) window.__rp_ui.showHelp = false; renderGame(); };
  const overlay = document.querySelector('.overlay');
  if (overlay) {
    overlay.addEventListener('click', (e) => {
      const btn = e.target.closest('button.choice');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      game.resolveChoice(id);
      stepGame(true);
      animateTrick();
    });
  }
  app.querySelectorAll('button.handCard').forEach(b => {
    b.onclick = () => {
      const id = b.getAttribute('data-card');
      if (game.request && game.request.options.some(o => o.id === id)) {
        game.resolveChoice(id);
        stepGame(true);
        animateTrick();
      } else {
        setStatus('Para jogar cartas, avance com “Próximo turno”. Se houver escolha de carta, toque nela.');
      }
    };
  });
}

let __autoBotsTimer = null;

function stopAutoBots() {
  if (!window.__rp_ui) window.__rp_ui = {};
  window.__rp_ui.autoBots = false;
  if (__autoBotsTimer) {
    clearTimeout(__autoBotsTimer);
    __autoBotsTimer = null;
  }
}

function startAutoBots() {
  if (!window.__rp_ui) window.__rp_ui = {};
  window.__rp_ui.autoBots = true;
  const loop = () => {
    if (!window.__rp_ui.autoBots) return;
    if (game.request) {
      stopAutoBots();
      renderGame();
      return;
    }
    const nextP = game.getNextTurnPlayer();
    if (nextP && nextP.isHuman) {
      stopAutoBots();
      renderGame();
      return;
    }
    if (!nextP) {
      stopAutoBots();
      renderGame();
      return;
    }
    stepGame(true);
    animateTrick();
    const base = (window.__rp_ui && window.__rp_ui.reduceMotion) ? 250 : 650;
    __autoBotsTimer = setTimeout(loop, base);
  };
  loop();
}

function stepGame(auto = false) {
  if (game.request) return;
  const result = game.playNextTurn();
  if (result && result.doneRound) {
    if (game.round >= 5) {
      const sorted = [...game.players].slice().sort((a, b) => a.totalPoints - b.totalPoints);
      game.log(`🏁 Fim do jogo! Vencedora: ${sorted[0].name} (${sorted[0].totalPoints} propostas)`);
    } else {
      game.log(`✅ Rodada ${game.round} concluída. Você pode iniciar a próxima rodada.`);
    }
  }
}

function wireFooter() {
  const h = document.getElementById('btnHelp');
  const d = document.getElementById('btnDebug');
  if (h) {
    h.onclick = () => {
      if (!window.__rp_ui) window.__rp_ui = {};
      window.__rp_ui.showHelp = !window.__rp_ui.showHelp;
      if (game) renderGame(); else renderSetup();
    };
  }
  if (d) {
    d.onclick = () => {
      if (!window.__rp_ui) window.__rp_ui = {};
      window.__rp_ui.showDebug = !window.__rp_ui.showDebug;
      if (game) renderGame(); else renderSetup();
    };
  }
}

let game = null;

(function init() {
  const snap = load();
  window.__rp_ui = window.__rp_ui || { showDebug: false, showHelp: false, reduceMotion: false, revealMasked: false };
  wireFooter();
  if (snap) {
    game = restore(snap);
    renderGame();
    setStatus('Partida retomada.');
  } else {
    renderSetup();
    setStatus('Pronto.');
  }
})();