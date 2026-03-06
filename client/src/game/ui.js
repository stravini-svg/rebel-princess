import { SUITS, SUIT_ICONS, shuffle, escapeHtml } from './constants.js';
import { Player } from './player.js';
import { PRINCESSES } from './princesses.js';
import { Game } from './game.js';

const $ = (sel) => document.querySelector(sel);
const app = $('#app');
const statusEl = $('#status');

const SUIT_ORDER = { 'Rainhas': 0, 'Fadas': 1, 'Mascotes': 2, 'Príncipes': 3 };
function sortHand(hand) {
    return hand.slice().sort((a, b) => {
        const sa = SUIT_ORDER[a.suit] ?? 99;
        const sb = SUIT_ORDER[b.suit] ?? 99;
        if (sa !== sb) return sa - sb;
        return a.rank - b.rank;
    });
}

function setStatus(txt) { statusEl.textContent = txt; }

let game = null;
let autoBotsTimer = null;
const uiState = { showDebug: false, showHelp: false, reduceMotion: false, revealMasked: false, autoBots: false, showPowers: false };
let botNotification = null;
let botNotifTimer = null;
const activityFeed = [];
const MAX_FEED_ITEMS = 8;
let powerPauseActive = false;

const PRINCESS_ICONS = {
    'Cinderela': '👠', 'Mulan': '⚔️', 'Pequena Sereia': '🧜‍♀️', 'Pocahontas': '🏹',
    'Polegarzinha': '🧚', 'Princesa da Ervilha': '🫛', 'Princesa do Gelo': '❄️',
    'Rapunzel': '🪢', 'Bela Adormecida': '😴', 'Alice': '🌀',
    'Branca de Neve': '🍎', 'Sherazade': '📜',
};

function addToFeed(text, isPower = false) {
    let princessName = null;
    if (isPower) {
        for (const name of Object.keys(PRINCESS_ICONS)) {
            if (text.includes(name)) { princessName = name; break; }
        }
    }
    activityFeed.unshift({ text, isPower, princessName, time: Date.now() });
    if (activityFeed.length > MAX_FEED_ITEMS) activityFeed.length = MAX_FEED_ITEMS;
}

function showBotNotif(text, isPower = false) {
    if (botNotifTimer) clearTimeout(botNotifTimer);
    let princessName = null;
    if (isPower) {
        for (const name of Object.keys(PRINCESS_ICONS)) {
            if (text.includes(name)) { princessName = name; break; }
        }
    }
    botNotification = { text, isPower, princessName };
    addToFeed(text, isPower);
    if (isPower) {
        powerPauseActive = true;
        renderGame();
        return;
    }
    botNotifTimer = setTimeout(() => { botNotification = null; renderGame(); }, 2000);
}

function resumeFromPowerPause() {
    powerPauseActive = false;
    botNotification = null;
    renderGame();
    const next = game.getNextTurnPlayer();
    if (next && !next.isHuman && !game._awaitingPower && !game.request) {
        scheduleNextBotStep(800);
    }
}

function renderActivityFeed() {
    if (activityFeed.length === 0) return '';
    const items = activityFeed.slice(0, 5).map((item, i) => {
        const opacity = i === 0 ? 1 : Math.max(0.4, 1 - i * 0.15);
        const icon = item.isPower ? (PRINCESS_ICONS[item.princessName] || '✨') : '🃏';
        const cls = item.isPower ? 'feedItemPower' : 'feedItem';
        return `<div class="${cls}" style="opacity:${opacity};" data-testid="feed-item-${i}">${icon} ${escapeHtml(item.text)}</div>`;
    }).join('');
    return `
        <div class="activityFeed" data-testid="activity-feed">
            <div class="feedHeader">📋 Atividade recente</div>
            ${items}
        </div>
    `;
}

function renderSetup() {
    const momentLabels = { pre: 'Antes da vaza', play: 'Antes de jogar', post: 'Após jogar', win: 'Ao vencer' };
    const momentColors = { pre: '#7c3aed', play: '#2563eb', post: '#059669', win: '#d97706' };
    const princessGuide = Object.entries(PRINCESSES).map(([name, Cls]) => {
        const inst = new Cls();
        const moments = ['pre','play','post','win'];
        const timing = moments.find(m => inst.canTrigger(null, {hand:[], powerUsed:false}, m, {trick:[], justPlayedCard:{}, justWon:true})) || '?';
        const label = momentLabels[timing] || timing;
        const color = momentColors[timing] || '#64748b';
        return `<div class="princessGuideItem" data-testid="guide-${name}">
            <div class="princessGuideName">${name}</div>
            <span class="princessGuideTiming" style="background:${color};">${label}</span>
            <div class="princessGuideDesc">${inst.desc}</div>
        </div>`;
    }).join('');

    app.innerHTML = `
        <div class="card">
            <h2>⚙️ Configurar Partida</h2>
            <label>Número de jogadores</label>
            <select id="numPlayers" data-testid="select-num-players">
                <option value="3">3</option>
                <option value="4">4</option>
                <option value="5">5</option>
                <option value="6">6</option>
            </select>
            <label>Nível da IA</label>
            <select id="aiLevel" data-testid="select-ai-level">
                <option value="easy">Fácil</option>
                <option value="medium" selected>Médio</option>
                <option value="hard">Difícil</option>
            </select>
            <label>Personalidade dos bots</label>
            <select id="aiPersonality" data-testid="select-ai-personality">
                <option value="conservative" selected>Conservadora</option>
                <option value="aggressive">Agressiva</option>
                <option value="chaotic">Caótica</option>
                <option value="random">Aleatória</option>
            </select>
            <label>Seu nome</label>
            <input id="humanName" placeholder="Você" value="Você" data-testid="input-human-name" />
            <label>Sua princesa</label>
            <select id="humanPrincess" data-testid="select-princess">
                <option value="random">🎲 Aleatória</option>
                ${Object.keys(PRINCESSES).map(n => `<option value="${n}">${n}</option>`).join('')}
            </select>
            <div style="display:flex; gap:10px; margin-top:20px;">
                <button class="btn primary" id="startBtn" data-testid="button-start">Começar</button>
                <button class="btn" id="resumeBtn" data-testid="button-resume">Retomar</button>
                <button class="btn danger" id="clearBtn" data-testid="button-clear-save">Limpar Save</button>
            </div>
        </div>
        <div class="card" style="margin-top:16px;">
            <h2>👑 Guia de Princesas</h2>
            <div class="princessGuideGrid" data-testid="princess-guide">
                ${princessGuide}
            </div>
        </div>
    `;
    $('#startBtn').onclick = () => {
        const numPlayers = parseInt($('#numPlayers').value, 10);
        const aiLevel = $('#aiLevel').value;
        const aiPersonality = $('#aiPersonality').value;
        const humanName = $('#humanName').value.trim() || 'Você';
        let humanPrincessName = $('#humanPrincess').value;

        const BOT_NAMES = ['Luna', 'Estrela', 'Aurora', 'Iris', 'Flora'];
        const PERSONALITIES = ['conservative', 'aggressive', 'chaotic'];
        const players = [];
        players.push(new Player(humanName, true));
        for (let i = 1; i < numPlayers; i++) {
            const botName = BOT_NAMES[(i - 1) % BOT_NAMES.length];
            let pers = aiPersonality;
            if (pers === 'random') {
                pers = PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)];
            }
            players.push(new Player(botName, false, aiLevel, pers));
        }

        const remaining = Object.keys(PRINCESSES).slice();
        if (humanPrincessName === 'random') {
            shuffle(remaining);
            humanPrincessName = remaining[0];
        }
        const take = (name) => {
            const idx = remaining.indexOf(name);
            if (idx >= 0) remaining.splice(idx, 1);
            const P = PRINCESSES[name];
            return new P();
        };
        players[0].princess = take(humanPrincessName);
        players[0].princess.owner = players[0];
        shuffle(remaining);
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
        game.startRound();
        stopAutoBots();
        renderGame();
    };
    $('#resumeBtn').onclick = () => {
        const saved = localStorage.getItem('rp_save');
        if (!saved) { setStatus('Nenhum save encontrado.'); return; }
        try {
            const data = JSON.parse(saved);
            setStatus('Função retomar simplificada; use "Começar".');
        } catch { setStatus('Erro ao carregar save.'); }
    };
    $('#clearBtn').onclick = () => { localStorage.removeItem('rp_save'); setStatus('Save limpo.'); };
}

function renderPowersList() {
    if (!game) return '';
    const momentLabels = { pre: 'Pré', play: 'Jogar', post: 'Pós', win: 'Vencer' };
    const momentColors = { pre: '#7c3aed', play: '#2563eb', post: '#059669', win: '#d97706' };
    return game.players.map(p => {
        if (!p.princess) return '';
        const moments = ['pre','play','post','win'];
        const timing = moments.find(m => p.princess.canTrigger(null, {hand:[], powerUsed:false}, m, {trick:[], justPlayedCard:{}, justWon:true})) || '?';
        const label = momentLabels[timing] || timing;
        const color = momentColors[timing] || '#64748b';
        const cls = p.isHuman ? 'active' : (p.powerUsed ? 'used' : '');
        return `
            <div class="powerItem ${cls}" data-testid="power-item-${p.name}">
                <span class="powerItemBadge" style="background:${color};">${label}</span>
                <div class="powerItemInfo">
                    <div class="powerItemName">${p.princess.name} ${p.powerUsed ? '⚫' : '✨'}</div>
                    <div class="powerItemOwner">${p.name}${p.isHuman ? ' (você)' : ''}</div>
                    <div class="powerItemDesc">${p.princess.desc}</div>
                </div>
            </div>
        `;
    }).join('');
}

function renderGame() {
    if (!game) return;
    const human = game.players.find(p => p.isHuman);
    const roundCardDesc = game.roundCard?.desc || '';
    const sortedPlayers = [...game.players].sort((a, b) => a.totalPoints - b.totalPoints);
    const scoreboard = sortedPlayers.map((p, i) => {
        const medal = i === 0 ? '🥇' : '';
        return `<tr><td>${medal} ${p.name}${p.isHuman ? ' (você)' : ''}</td><td>${p.princess?.name || '-'}</td><td>${p.roundPoints || 0}</td><td><b>${p.totalPoints}</b></td></tr>`;
    }).join('');

    const trick = game.lastTrickState?.trickPublic || [];
    const masked = !!(game.lastTrickState?.flags?.masked);
    const leaderName = game.players[game.leaderIndex].name;
    const revealMasked = uiState.revealMasked;

    const seatMap = ((n) => {
        if (n === 3) return ['bottom','topleft','topright'];
        if (n === 4) return ['bottom','left','top','right'];
        if (n === 5) return ['bottom','bottomleft','topleft','topright','bottomright'];
        if (n === 6) return ['bottom','bottomleft','topleft','top','topright','bottomright'];
        return ['bottom','left','top'];
    })(game.players.length);

    const cardPositions = ((n) => {
        if (n === 3) return [
            { left: '50%', top: '72%', transform: 'translate(-50%,-50%)' },
            { left: '28%', top: '28%', transform: 'translate(-50%,-50%)' },
            { left: '72%', top: '28%', transform: 'translate(-50%,-50%)' },
        ];
        if (n === 4) return [
            { left: '50%', top: '75%', transform: 'translate(-50%,-50%)' },
            { left: '20%', top: '50%', transform: 'translate(-50%,-50%)' },
            { left: '50%', top: '25%', transform: 'translate(-50%,-50%)' },
            { left: '80%', top: '50%', transform: 'translate(-50%,-50%)' },
        ];
        if (n === 5) return [
            { left: '50%', top: '78%', transform: 'translate(-50%,-50%)' },
            { left: '18%', top: '62%', transform: 'translate(-50%,-50%)' },
            { left: '22%', top: '28%', transform: 'translate(-50%,-50%)' },
            { left: '78%', top: '28%', transform: 'translate(-50%,-50%)' },
            { left: '82%', top: '62%', transform: 'translate(-50%,-50%)' },
        ];
        return [
            { left: '50%', top: '80%', transform: 'translate(-50%,-50%)' },
            { left: '15%', top: '65%', transform: 'translate(-50%,-50%)' },
            { left: '18%', top: '28%', transform: 'translate(-50%,-50%)' },
            { left: '50%', top: '20%', transform: 'translate(-50%,-50%)' },
            { left: '82%', top: '28%', transform: 'translate(-50%,-50%)' },
            { left: '85%', top: '65%', transform: 'translate(-50%,-50%)' },
        ];
    })(game.players.length);

    const SUIT_COLORS = { 'Fadas': '#ec4899', 'Rainhas': '#8b5cf6', 'Mascotes': '#22c55e', 'Príncipes': '#3b82f6' };

    const playedCardsHtml = game.players.map((p, idx) => {
        const played = trick.find(x => x.player === p.name);
        if (!played) return '';
        const shouldHide = masked && played.player !== leaderName && !revealMasked && !game.lastTrickState?.winnerName;
        const label = (played.card && typeof played.card.label === 'function')
            ? played.card.label()
            : `${SUIT_ICONS[played.card.suit] || ''} ${played.card.suit} ${played.card.rank}`;
        const pos = cardPositions[idx];
        const isWinner = game.lastTrickState?.winnerName === p.name;
        const suitColor = SUIT_COLORS[played.card.suit] || '#94a3b8';
        const borderColor = isWinner ? '#34d399' : suitColor;
        const shadow = isWinner ? '0 0 12px rgba(52,211,153,0.5)' : '0 4px 10px rgba(0,0,0,0.15)';
        return `
            <div class="playedCard" data-testid="played-card-${idx}" style="left:${pos.left}; top:${pos.top}; transform:${pos.transform};">
                <div class="playedCardInner ${isWinner ? 'playedWinner' : ''}" style="border-color:${borderColor}; box-shadow:${shadow};">
                    <div class="playedName">${p.name}</div>
                    ${shouldHide ? '<span class="playedHidden">🂠</span>' : `<span class="playedLabel">${label}</span>`}
                </div>
            </div>
        `;
    }).join('');

    const currentTurnIdx = game._trickCtx ? game._trickCtx.order[game._turnPos] : game.leaderIndex;

    const liveRoundPts = game.players.map(p => game.getLiveRoundPoints(p));
    const lowestLivePts = Math.min(...liveRoundPts);
    const scoreLeaderIndices = new Set(liveRoundPts.map((pts, i) => pts === lowestLivePts ? i : -1).filter(i => i >= 0));

    const tablePlayersHtml = game.players.map((p, idx) => {
        const seat = seatMap[idx];
        const leader = idx === game.leaderIndex ? 'leader' : '';
        const win = game.lastTrickState?.winnerName === p.name ? 'winner' : '';
        const isTurn = idx === currentTurnIdx ? 'currentTurn' : '';
        const isScoreLeader = scoreLeaderIndices.has(idx) && game.tricksCount > 0 ? 'scoreLeader' : '';
        const powerIcon = p.powerUsed ? '⚫' : '✨';
        const persEmoji = { conservative: '🛡️', aggressive: '⚔️', chaotic: '🎭' };
        const persLabel = { conservative: 'Conservadora', aggressive: 'Agressiva', chaotic: 'Caótica' };
        const persIcon = !p.isHuman && p.personality ? (persEmoji[p.personality] || '') : '';
        const persText = !p.isHuman && p.personality ? (persLabel[p.personality] || '') : '';
        const liveRP = liveRoundPts[idx];
        return `
            <div class="seat ${seat} ${leader} ${win} ${isTurn} ${isScoreLeader}" data-seat="${idx}" data-testid="seat-player-${idx}">
                <div class="seatName" data-testid="text-player-name-${idx}">${p.name} ${persIcon}</div>
                <div class="seatMeta" data-testid="text-princess-${idx}">${powerIcon} ${p.princess?.name || ''}</div>
                <div class="seatScoreLive" data-testid="text-live-score-${idx}">
                    <span class="seatLiveRound">${liveRP} prop</span>
                    <span class="seatLiveTotal">${p.totalPoints} total</span>
                </div>
                <div class="seatCount" data-testid="text-card-count-${idx}">${p.hand.length} 🃏</div>
                <div class="seatTooltip"><b>${p.princess?.name || ''}</b><br>${p.princess?.desc || ''}${p.powerUsed ? '<br><i>Poder já usado</i>' : ''}${persText ? '<br><i>' + persText + '</i>' : ''}</div>
            </div>
        `;
    }).join('');

    const leadSuit = game.lastTrickState?.leadSuit || null;
    const leadSuitIcon = leadSuit ? (SUIT_ICONS[leadSuit] || '') : '';
    const trickNum = game.tricksCount + 1;
    const cardsPerPlayer = game.deckOriginal.length / game.numPlayers;
    const totalTricks = Math.ceil(cardsPerPlayer);
    const winnerName = game.lastTrickState?.winnerName || null;

    const rcExchange = game.roundCard?.exchange;
    const exchangeText = rcExchange && (rcExchange.left > 0 || rcExchange.right > 0)
        ? `Troca: ${rcExchange.left > 0 ? rcExchange.left + '← ' : ''}${rcExchange.right > 0 ? rcExchange.right + '→' : ''}`
        : '';

    const centerInfo = `
        <div class="centerInfo" data-testid="center-info">
            <div class="centerDetail">
                <div class="centerLabel">Rodada</div>
                <div class="centerValue" data-testid="text-round">${game.round}<span class="centerSub">/5</span></div>
            </div>
            <div class="centerDivider"></div>
            <div class="centerDetail">
                <div class="centerLabel">Vaza</div>
                <div class="centerValue" data-testid="text-trick">${trickNum}</div>
            </div>
            ${leadSuit ? `
                <div class="centerDivider"></div>
                <div class="centerDetail">
                    <div class="centerLabel">Naipe</div>
                    <div class="centerValue centerSuit" data-testid="text-lead-suit">${leadSuitIcon} ${leadSuit}</div>
                </div>
            ` : ''}
            ${winnerName ? `
                <div class="centerDivider"></div>
                <div class="centerWinner" data-testid="text-winner">🏆 ${winnerName}</div>
            ` : ''}
        </div>
        <div class="roundCardStrip" data-testid="text-round-card">
            <span class="rcStripLetter">${game.roundCard?.letter?.toUpperCase() || '?'}</span>
            <span class="rcStripName">${game.roundCard?.name || '---'}</span>
            <span class="rcStripDesc">${game.roundCard?.desc || ''}</span>
            ${exchangeText ? `<span class="rcStripExchange">${exchangeText}</span>` : ''}
        </div>
    `;

    const sortedHand = sortHand(human.hand);
    let lastSuit = null;
    const handCards = sortedHand.map(c => {
        const playable = game.request ? game.request.options.some(o => o.id === c.id) : true;
        const icon = SUIT_ICONS[c.suit] || '';
        const suitColor = SUIT_COLORS[c.suit] || '#94a3b8';
        const rankDisplay = c.isFrog ? '🐸' : c.rank;
        const suitName = c.isFrog ? 'Sapo' : c.suit;
        const divider = lastSuit !== null && lastSuit !== c.suit ? '<div class="handSuitDivider"></div>' : '';
        lastSuit = c.suit;
        return `${divider}
            <button class="handCard ${playable ? 'playable' : ''}" data-card="${c.id}" data-testid="button-card-${c.id}">
                <div class="handCardFace" style="--suit-color: ${suitColor};">
                    <div class="hcRank">${rankDisplay}</div>
                    <div class="hcSuitIcon">${icon}</div>
                    <div class="hcSuitName">${escapeHtml(suitName)}</div>
                </div>
            </button>
        `;
    }).join('') || '<div class="muted">Mão vazia</div>';

    const logLines = (uiState.showDebug ? game.logs.slice(-30) : game.logs.slice(-5)).map(l => `<div class="logline">${escapeHtml(l)}</div>`).join('');

    const awaitingPower = game._awaitingPower;
    const momentLabels = { pre: 'Antes da vaza', play: 'Antes de jogar', post: 'Após jogar', win: 'Ao vencer a vaza' };

    const powerBarHtml = awaitingPower ? `
        <div class="prePowerBar" data-testid="power-bar">
            <span class="prePowerText">✨ <b>${momentLabels[awaitingPower] || ''}</b> — Usar poder de <b>${human.princess?.name}</b>?</span>
            <span class="prePowerDesc">${human.princess?.desc || ''}</span>
            <div class="prePowerActions">
                <button class="btn powerBtn small" id="usePowerBtn" data-testid="button-use-power">Usar poder</button>
                <button class="btn small" id="skipPowerBtn" data-testid="button-skip-power">Pular</button>
            </div>
        </div>
    ` : '';

    const isCardPlay = game.request?.isCardPlay;
    const nextBtnLabel = isCardPlay ? '🃏 Sua vez!' : (game.request ? '⏳ Aguardando...' : (awaitingPower ? '⏸ Aguardando poder' : '▶ Próximo'));

    app.innerHTML = `
        <div class="hud">
            <div class="bigTitle">🃏 Princesa Rebelde</div>
            <div class="hudRight" style="display:flex; gap:6px;">
                <button class="btn small danger" id="resetBtn" data-testid="button-reset">↺</button>
            </div>
        </div>
        ${powerPauseActive && botNotification?.isPower ? `
            <div class="botNotif botNotifPower powerPaused" data-testid="bot-notification">
                <div class="powerNotifIcon">${PRINCESS_ICONS[botNotification.princessName] || '✨'}</div>
                <div class="powerNotifBody">
                    <div class="powerNotifTitle">${botNotification.princessName}</div>
                    <div class="powerNotifDesc">${botNotification.text}</div>
                </div>
                <button class="btn small powerResumeBtn" id="powerResumeBtn" data-testid="button-power-resume">Entendi ▶</button>
            </div>
        ` : botNotification ? (botNotification.isPower && botNotification.princessName ? `
            <div class="botNotif botNotifPower" data-testid="bot-notification">
                <div class="powerNotifIcon">${PRINCESS_ICONS[botNotification.princessName] || '✨'}</div>
                <div class="powerNotifBody">
                    <div class="powerNotifTitle">${botNotification.princessName}</div>
                    <div class="powerNotifDesc">${botNotification.text}</div>
                </div>
            </div>
        ` : `
            <div class="botNotif" data-testid="bot-notification">
                ${botNotification.text}
            </div>
        `) : ''}
        ${renderActivityFeed()}
        ${centerInfo}
        <div class="tableWrap">
            <div class="table ${game.players.length === 4 ? 'players4' : ''}">
                ${tablePlayersHtml}
                <div class="playedCardsRing">${playedCardsHtml}</div>
            </div>
        </div>
        ${powerBarHtml}
        <div class="handWrap ${isCardPlay ? 'handWrapActive' : ''}">
            ${isCardPlay ? '<div class="handTurnBanner" data-testid="text-your-turn">Toque na carta que deseja jogar</div>' : ''}
            <div class="handHeader">
                <div><b>🖐️ ${human.name}</b> <span class="muted">(${human.hand.length})</span></div>
                <div class="handActions">
                    ${!isCardPlay ? `<button class="btn primary" id="nextBtn" data-testid="button-next">${nextBtnLabel}</button>` : ''}
                    <button class="btn" id="autoBotsBtn" data-testid="button-auto">${uiState.autoBots ? '⏸ Auto ON' : '▶ Auto OFF'}</button>
                    <button class="btn" id="newRoundBtn" data-testid="button-new-round">🔄 Nova rodada</button>
                </div>
            </div>
            <div class="handScroller" id="handScroller">
                ${handCards}
            </div>
        </div>
        <div class="powersDrawer" data-testid="powers-drawer">
            <div class="powersDrawerHeader" id="powersToggle" data-testid="button-powers-toggle">
                <h3>👑 Poderes das Princesas</h3>
                <span style="font-size:0.8rem; color:#94a3b8;">${uiState.showPowers ? '▲ Fechar' : '▼ Abrir'}</span>
            </div>
            ${uiState.showPowers ? `<div class="powersDrawerBody" data-testid="powers-list">${renderPowersList()}</div>` : ''}
        </div>
        <div class="grid2">
            <div class="panel">
                <h2>📊 Placar</h2>
                <div style="font-size:0.75rem; color:#64748b; margin-bottom:8px;">Menor pontuação vence. -10 = Rebelde do Baile</div>
                <table class="tableScore"><thead><tr><th>Jogador</th><th>Princesa</th><th>Rodada</th><th>Total</th></tr></thead><tbody>${scoreboard}</tbody></table>
            </div>
            <div class="panel">
                <h2>📜 Histórico</h2>
                <div class="log" data-testid="text-log">${logLines || '<span class="muted">—</span>'}</div>
            </div>
        </div>
        ${renderPrompt()}${renderHelpOverlay()}
    `;

    $('#resetBtn').onclick = () => { stopAutoBots(); if (botStepTimer) { clearTimeout(botStepTimer); botStepTimer = null; } activityFeed.length = 0; powerPauseActive = false; renderSetup(); game = null; };
    const powerResumeBtn = $('#powerResumeBtn');
    if (powerResumeBtn) { powerResumeBtn.onclick = () => resumeFromPowerPause(); }
    const usePowerBtn = $('#usePowerBtn');
    if (usePowerBtn) {
        usePowerBtn.onclick = () => {
            game.resolvePowerChoice(true, renderGame);
            stepGame();
            const nextP3 = game.getNextTurnPlayer();
            if (nextP3 && !nextP3.isHuman && !game._awaitingPower && !game.request) {
                scheduleNextBotStep();
            }
        };
    }
    const skipPowerBtn = $('#skipPowerBtn');
    if (skipPowerBtn) {
        skipPowerBtn.onclick = () => {
            game.resolvePowerChoice(false, renderGame);
            stepGame();
            const nextP2 = game.getNextTurnPlayer();
            if (nextP2 && !nextP2.isHuman && !game._awaitingPower && !game.request) {
                scheduleNextBotStep();
            }
        };
    }
    const nextBtn = $('#nextBtn');
    if (nextBtn) {
        nextBtn.onclick = () => {
            if (game._awaitingPower) { setStatus('Decida sobre o poder antes de continuar.'); return; }
            if (game.request) { setStatus('Escolha uma carta na sua mão.'); return; }
            stepGame();
            const nextP = game.getNextTurnPlayer();
            if (nextP && !nextP.isHuman && !game._awaitingPower && !game.request) {
                scheduleNextBotStep();
            }
        };
    }
    $('#autoBotsBtn').onclick = () => {
        uiState.autoBots = !uiState.autoBots;
        if (uiState.autoBots) startAutoBots();
        else stopAutoBots();
        renderGame();
    };
    $('#newRoundBtn').onclick = () => {
        if (game.round >= 5) { setStatus('Jogo encerrado.'); return; }
        game.startRound();
        uiState.revealMasked = false;
        renderGame();
    };

    const powersToggle = $('#powersToggle');
    if (powersToggle) {
        powersToggle.onclick = () => { uiState.showPowers = !uiState.showPowers; renderGame(); };
    }

    const tableEl = app.querySelector('.table');
    if (tableEl) {
        tableEl.onclick = (e) => {
            const seat = e.target.closest('.seat[data-seat]');
            if (seat) {
                const wasShowing = seat.classList.contains('showTip');
                app.querySelectorAll('.seat.showTip').forEach(s => s.classList.remove('showTip'));
                if (!wasShowing) seat.classList.add('showTip');
            } else {
                app.querySelectorAll('.seat.showTip').forEach(s => s.classList.remove('showTip'));
            }
        };
    }

    app.querySelectorAll('.handCard').forEach(b => {
        b.onclick = () => {
            const id = b.dataset.card;
            if (game.request && game.request.options.some(o => o.id === id)) {
                game.resolveChoice(id);
                renderGame();
                scheduleNextBotStep(1200);
            } else {
                setStatus('Clique em "Próximo" e depois na carta.');
            }
        };
    });


    const overlay = document.querySelector('.overlay');
    if (overlay) {
        overlay.addEventListener('click', (e) => {
            const btn = e.target.closest('.choice');
            if (!btn) return;
            const id = btn.dataset.id;
            game.resolveChoice(id);
            if (game.request) {
                renderGame();
            } else {
                renderGame();
                scheduleNextBotStep(1200);
            }
        });
    }
}

function renderFlipCard(label, hidden) {
    const showFront = !hidden;
    const parts = label.split(' ');
    const icon = parts[0] || '';
    const text = parts.slice(1).join(' ') || '';
    return `
        <div class="flipCard ${showFront ? '' : 'flipped'}">
            <div class="flipInner">
                <div class="flipFace flipFront">
                    <div class="cardInner">
                        <div style="font-size: 1.5rem; margin-bottom: 4px;">${escapeHtml(icon)}</div>
                        <div style="font-size: 0.9rem;">${escapeHtml(text)}</div>
                    </div>
                </div>
                <div class="flipFace flipBack"><div class="cardInner" style="font-size: 2rem;">🂠</div></div>
            </div>
        </div>
    `;
}

function renderPrompt() {
    if (!game || !game.request) return '';
    const req = game.request;
    if (req.isCardPlay) return '';
    const opts = req.options.map(o => `<button class="choice" data-id="${o.id}" data-testid="choice-${o.id}">${o.label}</button>`).join('');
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

function renderHelpOverlay() {
    if (!uiState.showHelp) return '';
    return `
        <div class="overlay">
            <div class="modal">
                <div style="display:flex; justify-content:space-between;">
                    <h3>Regras rápidas</h3>
                    <button class="btn small" id="closeHelp" data-testid="button-close-help">Fechar</button>
                </div>
                <ul style="margin-top:15px; line-height:1.6; color:#2d3c4b;">
                    <li>Objetivo: menor pontuação (propostas) após 5 rodadas.</li>
                    <li>Príncipe = 1 ponto, Sapo (8 de Mascotes) = 5 pontos.</li>
                    <li>Na sua vez, clique na carta que quer jogar.</li>
                    <li>Se possível, deve seguir o naipe da líder.</li>
                    <li>Algumas princesas podem ser ativadas uma vez por rodada.</li>
                </ul>
            </div>
        </div>
    `;
}

let botStepTimer = null;

function scheduleNextBotStep(delayMs = 1200) {
    if (botStepTimer) clearTimeout(botStepTimer);
    botStepTimer = setTimeout(() => {
        botStepTimer = null;
        if (!game) return;
        if (powerPauseActive) return;
        if (game._awaitingPower || game.request) { renderGame(); return; }
        const next = game.getNextTurnPlayer();
        if (!next || next.isHuman) { renderGame(); return; }
        stepGame(false);
        if (powerPauseActive) return;
        if (!game._awaitingPower && !game.request) {
            const nextAfter = game.getNextTurnPlayer();
            if (nextAfter && !nextAfter.isHuman) {
                scheduleNextBotStep(1200);
            }
        }
    }, delayMs);
}

function stepGame(auto = false) {
    if (game.request) return;
    const logsBefore = game.logs.length;
    const result = game.playNextTurn(renderGame);
    if (result?.awaiting) {
        renderGame();
        return;
    }
    const newLogs = game.logs.slice(logsBefore);
    const powerPattern = /✨|🗡️|🧜|🏹|🧚|🫛|❄️|🪢|😴|🌀|🍎|📜/;
    const powerLogs = newLogs.filter(l => powerPattern.test(l));
    if (powerLogs.length > 0) {
        const combined = powerLogs.join(' ');
        showBotNotif(combined, true);
    } else if (newLogs.length > 0) {
        const lastLog = newLogs[newLogs.length - 1];
        showBotNotif(lastLog, false);
    }
    if (result?.doneRound) {
        if (game.round >= 5) {
            const sorted = [...game.players].sort((a,b) => a.totalPoints - b.totalPoints);
            game.log(`🏁 Fim! Vencedora: ${sorted[0].name} (${sorted[0].totalPoints} pts)`);
            renderGame();
            renderGameOver();
            return;
        }
    }
    renderGame();
}

function renderGameOver() {
    if (!game || game.round < 5) return;
    if (document.querySelector('.goModal')) return;
    stopAutoBots();
    if (botStepTimer) { clearTimeout(botStepTimer); botStepTimer = null; }
    const sorted = [...game.players].sort((a, b) => a.totalPoints - b.totalPoints);
    const medals = ['🥇', '🥈', '🥉'];
    const rankRows = sorted.map((p, i) => {
        const medal = medals[i] || `${i + 1}º`;
        const isHuman = p.isHuman;
        const roundCols = Object.entries(p.pointsByRound || {}).map(([r, pts]) => `<td>${pts}</td>`).join('');
        return `<tr class="${isHuman ? 'goRowHuman' : ''} ${i === 0 ? 'goRowWinner' : ''}">
            <td class="goMedal">${medal}</td>
            <td class="goName">${p.name}${isHuman ? ' (você)' : ''}</td>
            <td class="goPrincess">${PRINCESS_ICONS[p.princess?.name] || ''} ${p.princess?.name || '-'}</td>
            ${roundCols}
            <td class="goTotal"><b>${p.totalPoints}</b></td>
        </tr>`;
    }).join('');
    const roundHeaders = Array.from({ length: 5 }, (_, i) => `<th>R${i + 1}</th>`).join('');
    const winnerName = sorted[0].name;
    const winnerIsHuman = sorted[0].isHuman;
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML = `
        <div class="modal goModal" data-testid="game-over-modal">
            <div class="goHeader">
                <div class="goTrophy">🏆</div>
                <h2 class="goTitle">${winnerIsHuman ? 'Parabéns, você venceu!' : `${winnerName} venceu!`}</h2>
                <p class="goSub">${winnerIsHuman ? 'Você é a Rebelde do Baile!' : 'Tente novamente na próxima partida!'}</p>
            </div>
            <div class="goTableWrap">
                <table class="goTable" data-testid="game-over-table">
                    <thead><tr><th></th><th>Jogadora</th><th>Princesa</th>${roundHeaders}<th>Total</th></tr></thead>
                    <tbody>${rankRows}</tbody>
                </table>
            </div>
            <div class="goActions">
                <button class="btn primary goBtn" id="rematchBtn" data-testid="button-rematch">🔄 Revanche</button>
                <button class="btn goBtn" id="newGameBtn" data-testid="button-new-game">⚙️ Nova Partida</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    document.getElementById('rematchBtn').onclick = () => {
        overlay.remove();
        const numPlayers = game.numPlayers;
        const difficulty = game.difficulty;
        const oldPlayers = game.players;
        const newPlayers = [];
        for (let i = 0; i < oldPlayers.length; i++) {
            newPlayers.push(new Player(oldPlayers[i].name, oldPlayers[i].isHuman, oldPlayers[i].aiLevel, oldPlayers[i].personality));
        }
        const remaining = Object.keys(PRINCESSES).slice();
        shuffle(remaining);
        for (let i = 0; i < newPlayers.length; i++) {
            const name = remaining.shift();
            const P = PRINCESSES[name];
            const pr = new P();
            pr.owner = newPlayers[i];
            newPlayers[i].princess = pr;
        }
        game = new Game({ numPlayers, difficulty, players: newPlayers });
        game.startGame();
        game.startRound();
        stopAutoBots();
        uiState.revealMasked = false;
        uiState.showPowers = false;
        botNotification = null;
        powerPauseActive = false;
        activityFeed.length = 0;
        renderGame();
    };
    document.getElementById('newGameBtn').onclick = () => {
        overlay.remove();
        game = null;
        renderSetup();
    };
}

function startAutoBots() {
    if (autoBotsTimer) clearTimeout(autoBotsTimer);
    if (botStepTimer) { clearTimeout(botStepTimer); botStepTimer = null; }
    const loop = () => {
        if (!uiState.autoBots) return;
        if (powerPauseActive) { stopAutoBots(); renderGame(); return; }
        if (game._awaitingPower) { stopAutoBots(); renderGame(); return; }
        if (game.request) { stopAutoBots(); renderGame(); return; }
        const next = game.getNextTurnPlayer();
        if (!next || next.isHuman) { stopAutoBots(); renderGame(); return; }
        stepGame(true);
        if (powerPauseActive) { stopAutoBots(); return; }
        autoBotsTimer = setTimeout(loop, 1200);
    };
    loop();
}

function stopAutoBots() {
    uiState.autoBots = false;
    if (autoBotsTimer) { clearTimeout(autoBotsTimer); autoBotsTimer = null; }
}

export function init() {
    renderSetup();
    document.getElementById('btnHelp').onclick = () => {
        uiState.showHelp = !uiState.showHelp;
        if (game) renderGame(); else renderSetup();
    };
    document.getElementById('btnDebug').onclick = () => {
        uiState.showDebug = !uiState.showDebug;
        if (game) renderGame(); else renderSetup();
    };
}
