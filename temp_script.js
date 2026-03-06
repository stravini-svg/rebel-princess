
    (function() {
        // ==================== CÓDIGO DO JOGO (ENGINE + UI) ====================
        // Todas as classes e funções necessárias estão aqui dentro.

        // ---------- CONSTANTES ----------
        const SUITS = ['Rainhas','Fadas','Mascotes','Príncipes'];
        const SUIT_ICONS = {'Rainhas':'👑','Fadas':'🧚','Mascotes':'🐾','Príncipes':'🤴'};
        const FROG_SUIT = 'Mascotes';
        const FROG_RANK = 8;

        // ---------- UTILITÁRIOS ----------
        function shuffle(a) {
            for (let i = a.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [a[i], a[j]] = [a[j], a[i]];
            }
            return a;
        }

        // ---------- CARD ----------
        class Card {
            constructor(suit, rank) {
                this.suit = suit;
                this.rank = rank;
                this.isFrog = (suit === FROG_SUIT && rank === FROG_RANK);
                this.id = `${suit}-${rank}-${Math.random().toString(16).slice(2)}`;
            }
            label() {
                if (this.isFrog) return '🐸 Sapo (8)';
                const icon = SUIT_ICONS[this.suit] || '';
                return `${icon} ${this.suit} ${this.rank}`;
            }
        }

        // ---------- PLAYER ----------
        class Player {
            constructor(name, isHuman = false, aiLevel = "medium", personality = "conservative") {
                this.aiLevel = aiLevel;
                this.personality = personality;
                this.name = name;
                this.isHuman = isHuman;
                this.hand = [];
                this.tricksWon = [];
                this.princess = null;
                this.powerUsed = false;
                this.pointsByRound = {};
                this.roundPoints = 0;
                this.totalPoints = 0;
                this.revealed = new Set();
                this._halfHands = null;
            }
            resetRound() {
                this.hand = [];
                this.tricksWon = [];
                this.powerUsed = false;
                this.revealed = new Set();
                this._halfHands = null;
            }
            hasSuit(suit) { return this.hand.some(c => c.suit === suit); }
            countPropostas() {
                let total = 0, princes = 0, frogs = 0;
                for (const c of this.tricksWon) {
                    if (c.suit === 'Príncipes') { total += 1; princes += 1; }
                    else if (c.isFrog) { total += 5; frogs += 1; }
                }
                return { total, princes, frogs };
            }
        }

        function choiceFromHand(player, cardId) {
            const idx = player.hand.findIndex(c => c.id === cardId);
            if (idx < 0) return null;
            return player.hand.splice(idx, 1)[0];
        }

        // ---------- CLASSE BASE PRINCESA ----------
        class Princess {
            constructor(name, desc) { this.name = name; this.desc = desc; this.owner = null; }
            canTrigger(game, player, moment, ctx) { return false; }
            activate(game, player, ctx) { return false; }
        }

        // ---------- IMPLEMENTAÇÕES DAS PRINCESAS (resumidas, apenas essenciais) ----------
        class Cinderella extends Princess {
            constructor() { super('Cinderela','Inverte a hierarquia: menor carta vence a vaza.'); }
            canTrigger(game, player, moment) { return moment === 'pre'; }
            activate(game, player, ctx) {
                ctx.trickFlags.hierarchyInverted = !ctx.trickFlags.hierarchyInverted;
                game.log(`✨ ${player.name} usou Cinderela: hierarquia invertida!`);
                return true;
            }
        }
        class Mulan extends Princess {
            constructor() { super('Mulan','Após jogar, troca por outra do mesmo naipe (exceto sapo).'); }
            canTrigger(game, player, moment, ctx) { return moment === 'post' && !!ctx.justPlayedCard; }
            activate(game, player, ctx) {
                const played = ctx.justPlayedCard;
                const options = player.hand.filter(c => c.suit === played.suit && !c.isFrog);
                if (options.length === 0) { game.log(`⚠️ ${player.name} não tem carta do mesmo naipe para Mulan.`); return false; }
                const doSwap = (card) => {
                    player.hand.push(played);
                    const idx = player.hand.findIndex(x => x.id === card.id);
                    if (idx >= 0) player.hand.splice(idx, 1);
                    ctx.replaceLastPlayed(card);
                    ctx.justPlayedCard = card;
                    game.log(`🗡️ ${player.name} (Mulan) trocou para ${card.label()}`);
                };
                if (player.isHuman) {
                    game.requestChoice(player, `Mulan: escolha uma carta do mesmo naipe para trocar (exceto Sapo)`, options, doSwap);
                    return true;
                } else {
                    let better = options.filter(c => c.rank < played.rank);
                    const pick = (better.length ? better.sort((a,b)=>a.rank-b.rank)[0] : options[Math.floor(Math.random()*options.length)]);
                    doSwap(pick);
                    return true;
                }
            }
        }
        // Para simplificar, as demais princesas terão implementações básicas (apenas registro)
        class LittleMermaid extends Princess {
            constructor() { super('Pequena Sereia','Escolhe o naipe que a líder deve jogar.'); }
            canTrigger(game, player, moment) { return moment === 'pre'; }
            activate(game, player, ctx) {
                game.log(`🧜 ${player.name} usou Pequena Sereia (simulado).`);
                return true;
            }
        }
        class Pocahontas extends Princess {
            constructor() { super('Pocahontas','Escolhe qualquer jogadora para ser a líder desta vaza.'); }
            canTrigger(game, player, moment) { return moment === 'pre'; }
            activate(game, player, ctx) {
                game.log(`🏹 ${player.name} usou Pocahontas (simulado).`);
                return true;
            }
        }
        class Thumbelina extends Princess {
            constructor() { super('Polegarzinha','Pode jogar qualquer carta (exceto Príncipe/Sapo) sem seguir naipe.'); }
            canTrigger(game, player, moment) { return moment === 'play'; }
            activate(game, player, ctx) {
                if (!ctx.trickFlags.ignoreFollowSuitForPlayer) ctx.trickFlags.ignoreFollowSuitForPlayer = new Set();
                ctx.trickFlags.ignoreFollowSuitForPlayer.add(player);
                game.log(`🧚‍♀️ ${player.name} (Polegarzinha): pode ignorar seguir naipe.`);
                return true;
            }
        }
        class PrincessAndThePea extends Princess {
            constructor() { super('Princesa da Ervilha','Obriga as outras jogadoras a jogarem cartas >5 (se possível).'); }
            canTrigger(game, player, moment) { return moment === 'pre'; }
            activate(game, player, ctx) {
                ctx.trickFlags.exigeMaiorQue5 = true;
                ctx.trickFlags.jogadoraErvilha = player;
                game.log(`🫛 ${player.name} usou Princesa da Ervilha.`);
                return true;
            }
        }
        class IcePrincess extends Princess {
            constructor() { super('Princesa do Gelo','Força uma jogadora a jogar uma carta aleatória.'); }
            canTrigger(game, player, moment) { return moment === 'pre'; }
            activate(game, player, ctx) {
                game.log(`❄️ ${player.name} usou Princesa do Gelo (simulado).`);
                return true;
            }
        }
        class Rapunzel extends Princess {
            constructor() { super('Rapunzel','Obriga a líder a jogar um Príncipe (se tiver).'); }
            canTrigger(game, player, moment) { return moment === 'pre'; }
            activate(game, player, ctx) {
                game.log(`🪢 ${player.name} usou Rapunzel (simulado).`);
                return true;
            }
        }
        class SleepingBeauty extends Princess {
            constructor() { super('Bela Adormecida','Recebe uma carta de cada jogadora, escolhe uma e distribui as outras.'); }
            canTrigger(game, player, moment) { return moment === 'pre'; }
            activate(game, player, ctx) {
                game.log(`😴 ${player.name} usou Bela Adormecida (simulado).`);
                return true;
            }
        }
        class AlicePrincess extends Princess {
            constructor() { super('Alice','Após vencer uma vaza sem o Sapo, embaralha as cartas e distribui de volta.'); }
            canTrigger(game, player, moment, ctx) {
                return moment === 'win' && ctx.justWon && !ctx.trick.some(x => x.card.isFrog);
            }
            activate(game, player, ctx) {
                const cards = ctx.trick.map(x => x.card);
                shuffle(cards);
                let i = 0;
                for (const p of game.players) {
                    p.hand.push(cards[i++]);
                }
                game.log(`🌀 ${player.name} (Alice) redistribuiu as cartas da vaza. Ninguém ganhou a vaza.`);
                ctx.cancelTrickWin = true;
                return true;
            }
        }
        class SnowWhite extends Princess {
            constructor() { super('Branca de Neve','Sua carta vale 0 para efeito de hierarquia nesta vaza.'); }
            canTrigger(game, player, moment) { return moment === 'play'; }
            activate(game, player, ctx) {
                ctx.trickFlags.snowWhitePlayer = player;
                game.log(`🍎 ${player.name} usou Branca de Neve.`);
                return true;
            }
        }
        class Scheherazade extends Princess {
            constructor() { super('Sherazade','Troca uma carta aleatória com outra jogadora.'); }
            canTrigger(game, player, moment) { return moment === 'pre'; }
            activate(game, player, ctx) {
                game.log(`📜 ${player.name} usou Sherazade (simulado).`);
                return true;
            }
        }

        const PRINCESSES = {
            'Cinderela': Cinderella,
            'Mulan': Mulan,
            'Pequena Sereia': LittleMermaid,
            'Pocahontas': Pocahontas,
            'Polegarzinha': Thumbelina,
            'Princesa da Ervilha': PrincessAndThePea,
            'Princesa do Gelo': IcePrincess,
            'Rapunzel': Rapunzel,
            'Bela Adormecida': SleepingBeauty,
            'Alice': AlicePrincess,
            'Branca de Neve': SnowWhite,
            'Sherazade': Scheherazade
        };

        // ---------- CARTAS DE RODADA (versão simplificada) ----------
        class RoundCard {
            constructor(letter, name, desc) {
                this.letter = letter;
                this.name = name;
                this.desc = desc;
            }
            onStartRound(game) { }
            onPreTrick(game, ctx) { }
            onDuringPlay(game, player, card, ctx) { }
            onPostTrick(game, winner, ctx) { }
            applyScoring(game, points) { }
            toString() { return `${this.letter}. ${this.name}`; }
        }
        // Algumas cartas especiais com efeitos básicos
        class RCBaileMascaras extends RoundCard {
            constructor() { super('c', 'Baile de Máscaras', 'Todas exceto líder jogam cartas viradas.'); }
            onPreTrick(game, ctx) { ctx.trickFlags.masked = true; }
        }
        class RCDecretoReal extends RoundCard {
            constructor() { super('d', 'Decreto Real', 'Rainhas sempre vencem.'); }
            onPreTrick(game, ctx) { ctx.trickFlags.decretoReal = true; }
        }
        class RCMascotesAriscos extends RoundCard {
            constructor() { super('f', 'Mascotes Ariscos', 'Mascotes valem 1 proposta (Sapo 6).'); }
            applyScoring(game, points) {
                for (const p of game.players) {
                    const numMasc = p.tricksWon.filter(c => c.suit === 'Mascotes').length;
                    points.set(p, points.get(p) + numMasc);
                }
            }
        }
        // Demais cartas serão genéricas
        class RCGeneric extends RoundCard {
            constructor(letter, name, desc) { super(letter, name, desc); }
        }

        const ROUND_CARDS = {
            'a': new RCGeneric('a','Era uma vez...','Sem efeito'),
            'b': new RCGeneric('b','Convite','Sem efeito'),
            'c': new RCBaileMascaras(),
            'd': new RCDecretoReal(),
            'e': new RCGeneric('e','Dança das Cadeiras','(simulado)'),
            'f': new RCMascotesAriscos(),
            'g': new RCGeneric('g','Atrasada para o Baile','(simulado)'),
            'h': new RCGeneric('h','Maçã Envenenada','(simulado)'),
            'i': new RCGeneric('i','Cristalino','(simulado)'),
            'j': new RCGeneric('j','De Cabeça para Baixo','(simulado)'),
            'k': new RCGeneric('k','Dançando com a Rainha','(simulado)'),
            'l': new RCGeneric('l','O Príncipe Sempre Chama Duas Vezes','(simulado)'),
            'm': new RCGeneric('m','Presente de Casamento','(simulado)'),
            'n': new RCGeneric('n','A Festa Continua','(simulado)'),
            'o': new RCGeneric('o','Pausa para o Toalete','(simulado)'),
            'p': new RCGeneric('p','Fada Solteira','(simulado)'),
            'q': new RCGeneric('q','Cabra-Cega','(simulado)'),
            'r': new RCGeneric('r','Transformação Noturna','(simulado)'),
            's': new RCGeneric('s','Passa o Buquê','(simulado)'),
            't': new RCGeneric('t','Pacto com a Bruxa','(simulado)'),
            'u': new RCGeneric('u','Par ou Ímpar','(simulado)')
        };

        // ---------- CLASSE GAME ----------
        class Game {
            constructor({ numPlayers = 3, difficulty = 2, players = null } = {}) {
                this.numPlayers = numPlayers;
                this.difficulty = difficulty;
                this.players = players || [];
                this.round = 0;
                this.deck = [];
                this.deckOriginal = [];
                this.roundCard = null;
                this.leaderIndex = 0;
                this.princesInfiltrated = false;
                this.savedCards = null;
                this.request = null;
                this.logs = [];
                this._lastTrickPublic = [];
                this.lastTrickState = null;
                this._trickCtx = null;
                this._turnPass = 0;
                this._turnPos = 0;
                this._passes = 1;
                this._cabrapassed = false;
                this._pendingCtx = null;
            }

            log(msg) {
                this.logs.push(msg);
                if (this.logs.length > 200) this.logs.shift();
            }

            requestChoice(player, message, options, onPick) {
                const opts = options.map(o => {
                    if (o instanceof Card) return { id: o.id, label: o.label(), _card: o };
                    if (typeof o === 'string') return { id: o, label: o };
                    return o;
                });
                this.request = { player, message, options: opts, onPick };
            }

            resolveChoice(optionId) {
                const req = this.request;
                if (!req) return;
                const opt = req.options.find(o => o.id === optionId) || req.options.find(o => String(o.id) === String(optionId));
                this.request = null;
                req.onPick(opt._card ? opt._card : opt);
            }

            unrevealedCards(player) {
                if (!player.revealed || player.revealed.size === 0) return player.hand.slice();
                return player.hand.filter(c => !player.revealed.has(c.id));
            }

            createDeck() {
                this.deck = [];
                let remove = [];
                if (this.numPlayers === 3) remove = [1, 11, 12];
                else if (this.numPlayers === 4 || this.numPlayers === 5) remove = [11, 12];
                for (const suit of SUITS) {
                    for (let r = 1; r <= 12; r++) {
                        if (remove.includes(r)) continue;
                        this.deck.push(new Card(suit, r));
                    }
                }
                shuffle(this.deck);
                this.deckOriginal = this.deck.slice();
            }

            deal() {
                const per = Math.floor(this.deck.length / this.numPlayers);
                for (let i = 0; i < this.numPlayers; i++) {
                    for (let k = 0; k < per; k++) {
                        this.players[i].hand.push(this.deck.pop());
                    }
                }
            }

            startGame() {
                this.round = 0;
                for (const p of this.players) {
                    p.totalPoints = 0;
                    p.pointsByRound = {};
                }
                this.log('🎮 Jogo iniciado!');
            }

            startRound() {
                this.round += 1;
                this.princesInfiltrated = false;
                for (const p of this.players) p.resetRound();
                this.createDeck();
                this.deal();
                const keys = Object.keys(ROUND_CARDS);
                this.roundCard = ROUND_CARDS[keys[Math.floor(Math.random() * keys.length)]];
                this.log(`📜 CARTA DA RODADA: ${this.roundCard.toString()} — ${this.roundCard.desc}`);
                this.roundCard.onStartRound(this);
            }

            // --- Método para cartas jogáveis (simplificado) ---
            getPlayableCards(player, ctx) {
                let playable = player.hand.slice();
                const leader = this.players[this.leaderIndex];
                const trick0 = (ctx.trick && ctx.trick.length > 0) ? ctx.trick[0] : null;
                const leaderCard = trick0 ? trick0.card : null;

                // Regra: líder não pode iniciar com Príncipe se não infiltrado
                if (!leaderCard && player === leader && !this.princesInfiltrated) {
                    const hasNonPrince = player.hand.some(c => c.suit !== 'Príncipes');
                    if (hasNonPrince) {
                        playable = playable.filter(c => c.suit !== 'Príncipes');
                    }
                }

                // Seguir naipe
                if (leaderCard) {
                    const mustSuit = leaderCard.suit;
                    if (playable.some(c => c.suit === mustSuit)) {
                        playable = playable.filter(c => c.suit === mustSuit);
                    }
                }
                return playable;
            }

            computeOrder() {
                return Array.from({ length: this.numPlayers }, (_, i) => (this.leaderIndex + i) % this.numPlayers);
            }

            // --- IA básica ---
            chooseCardBot(player, playable, ctx) {
                // Aleatório simples
                return playable[Math.floor(Math.random() * playable.length)];
            }

            chooseCardToPlay(player, ctx) {
                const playable = this.getPlayableCards(player, ctx);
                if (player.isHuman) {
                    this.requestChoice(player, `Sua vez: escolha uma carta para jogar`, playable, (card) => {});
                    return playable[0];
                } else {
                    return this.chooseCardBot(player, playable, ctx);
                }
            }

            determineWinner(ctx) {
                const trick = ctx.trick;
                const leaderSuit = trick[0].card.suit;
                let cand = trick.filter(x => x.card.suit === leaderSuit);
                if (!cand.length) {
                    trick.sort((a, b) => b.card.rank - a.card.rank);
                    return { winner: trick[0].player, card: trick[0].card };
                }
                cand.sort((a, b) => b.card.rank - a.card.rank);
                return { winner: cand[0].player, card: cand[0].card };
            }

            // --- Fluxo turno a turno (básico) ---
            playNextTurn() {
                if (this.request) return;
                if (!this._trickCtx) {
                    // Verifica fim da rodada
                    if (!this.players.some(p => p.hand.length > 0)) {
                        this.scoreRound();
                        return { doneRound: true };
                    }
                    this._lastTrickPublic = [];
                    const ctx = {
                        trick: [],
                        order: this.computeOrder(),
                        trickFlags: {},
                        justPlayedCard: null,
                        replaceLastPlayed: (newCard) => {
                            const lastIdx = ctx.trick.map(x => x.player).lastIndexOf(ctx.currentPlayer);
                            if (lastIdx >= 0) ctx.trick[lastIdx].card = newCard;
                        },
                        currentPlayer: null,
                    };
                    this._trickCtx = ctx;
                    this._passes = 1;
                    this._turnPass = 0;
                    this._turnPos = 0;
                }

                const ctx = this._trickCtx;
                const idx = ctx.order[this._turnPos];
                const p = this.players[idx];
                ctx.currentPlayer = p;

                // Se for humano, vamos pedir a carta (isso será tratado pela UI)
                const playable = this.getPlayableCards(p, ctx);
                if (p.isHuman) {
                    this.requestChoice(p, 'Escolha uma carta', playable, (card) => {
                        // remover da mão e continuar
                        choiceFromHand(p, card.id);
                        ctx.trick.push({ player: p, card });
                        this._lastTrickPublic.push({ player: p.name, card: { suit: card.suit, rank: card.rank, id: card.id } });
                        this.lastTrickState = { trickPublic: this._lastTrickPublic.slice(), leadSuit: ctx.trick[0]?.card?.suit || null, flags: ctx.trickFlags, round: this.round, leaderIndex: this.leaderIndex };
                        // Avança para o próximo após escolha
                        this._turnPos++;
                        if (this._turnPos >= ctx.order.length) {
                            this._turnPos = 0;
                            this._turnPass++;
                        }
                        if (this._turnPass >= this._passes) {
                            this._finalizeCurrentTrick();
                        }
                        renderGame(); // re-renderiza
                    });
                    return { awaiting: true };
                } else {
                    // Bot escolhe
                    const card = this.chooseCardBot(p, playable, ctx);
                    choiceFromHand(p, card.id);
                    ctx.trick.push({ player: p, card });
                    this._lastTrickPublic.push({ player: p.name, card: { suit: card.suit, rank: card.rank, id: card.id } });
                    this.lastTrickState = { trickPublic: this._lastTrickPublic.slice(), leadSuit: ctx.trick[0]?.card?.suit || null, flags: ctx.trickFlags, round: this.round, leaderIndex: this.leaderIndex };

                    this._turnPos++;
                    if (this._turnPos >= ctx.order.length) {
                        this._turnPos = 0;
                        this._turnPass++;
                    }
                    if (this._turnPass >= this._passes) {
                        return this._finalizeCurrentTrick();
                    }
                    return { moved: true };
                }
            }

            _finalizeCurrentTrick() {
                const ctx = this._trickCtx;
                const winnerInfo = this.determineWinner(ctx);
                const winner = winnerInfo.winner;
                // Consolidar cartas
                for (const t of ctx.trick) {
                    winner.tricksWon.push(t.card);
                }
                this.leaderIndex = this.players.indexOf(winner);
                this.lastTrickState = {
                    trickPublic: this._lastTrickPublic.slice(),
                    leadSuit: ctx.trick[0]?.card?.suit || null,
                    winnerName: winner.name,
                    winnerCard: winnerInfo.card,
                    flags: ctx.trickFlags,
                    round: this.round,
                    leaderIndex: this.leaderIndex,
                };
                this.log(`🏆 ${winner.name} venceu a vaza.`);
                this._trickCtx = null;
                this._turnPass = 0;
                this._turnPos = 0;
                this._passes = 1;
                if (!this.players.some(p => p.hand.length > 0)) {
                    this.scoreRound();
                    return { doneRound: true, doneTrick: true };
                }
                return { doneTrick: true };
            }

            scoreRound() {
                this.log('--- Pontuação da Rodada ---');
                const totalPrinces = this.deckOriginal.filter(c => c.suit === 'Príncipes').length;
                const points = new Map();
                const temp = new Map();
                for (const p of this.players) {
                    const { total, princes, frogs } = p.countPropostas();
                    points.set(p, total);
                    temp.set(p, { princes, frogs });
                }
                if (this.roundCard) this.roundCard.applyScoring(this, points);
                for (const p of this.players) {
                    const { princes, frogs } = temp.get(p);
                    if (princes === totalPrinces && frogs > 0) {
                        points.set(p, -10);
                        this.log(`🎉 ${p.name} é a REBELDE DO BAILE! Pontua -10!`);
                    }
                }
                for (const p of this.players) {
                    p.roundPoints = points.get(p);
                    p.pointsByRound[this.round] = p.roundPoints;
                    p.totalPoints += p.roundPoints;
                    this.log(`${p.name}: ${p.roundPoints} propostas`);
                }
            }

            getNextTurnPlayer() {
                if (this.request) return null;
                if (this._trickCtx) {
                    const idx = this._trickCtx.order[this._turnPos];
                    return this.players[idx] || null;
                }
                return this.players[this.leaderIndex] || null;
            }
        }

        // ==================== INTERFACE (app.js adaptado) ====================
        const $ = (sel) => document.querySelector(sel);
        const app = $('#app');
        const statusEl = $('#status');

        function setStatus(txt) { statusEl.textContent = txt; }

        // Estado global
        let game = null;
        let autoBotsTimer = null;
        const uiState = { showDebug: false, showHelp: false, reduceMotion: false, revealMasked: false, autoBots: false };

        // Funções de renderização
        function renderSetup() {
            app.innerHTML = `
                <div class="card">
                    <h2>⚙️ Configurar Partida</h2>
                    <label>Número de jogadores</label>
                    <select id="numPlayers">
                        <option value="3">3</option>
                        <option value="4">4</option>
                    </select>
                    <label>Nível da IA</label>
                    <select id="aiLevel">
                        <option value="easy">Fácil</option>
                        <option value="medium" selected>Médio</option>
                        <option value="hard">Difícil</option>
                    </select>
                    <label>Personalidade dos bots</label>
                    <select id="aiPersonality">
                        <option value="conservative" selected>Conservadora</option>
                        <option value="aggressive">Agressiva</option>
                        <option value="chaotic">Caótica</option>
                        <option value="random">Aleatória</option>
                    </select>
                    <label>Seu nome</label>
                    <input id="humanName" placeholder="Você" value="Você" />
                    <label>Sua princesa</label>
                    <select id="humanPrincess">
                        ${Object.keys(PRINCESSES).map(n => `<option value="${n}">${n}</option>`).join('')}
                    </select>
                    <div style="display:flex; gap:10px; margin-top:20px;">
                        <button class="btn primary" id="startBtn">Começar</button>
                        <button class="btn" id="resumeBtn">Retomar</button>
                        <button class="btn danger" id="clearBtn">Limpar Save</button>
                    </div>
                </div>
            `;
            $('#startBtn').onclick = () => {
                const numPlayers = parseInt($('#numPlayers').value, 10);
                const aiLevel = $('#aiLevel').value;
                const aiPersonality = $('#aiPersonality').value;
                const humanName = $('#humanName').value.trim() || 'Você';
                const humanPrincessName = $('#humanPrincess').value;

                const players = [];
                players.push(new Player(humanName, true));
                for (let i = 1; i < numPlayers; i++) {
                    players.push(new Player(`PC ${i}`, false, aiLevel, aiPersonality));
                }

                // Distribuir princesas
                const remaining = Object.keys(PRINCESSES).slice();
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
                    // Recriação simplificada – para um jogo completo seria necessário restaurar tudo
                    setStatus('Função retomar simplificada; use "Começar".');
                } catch { setStatus('Erro ao carregar save.'); }
            };
            $('#clearBtn').onclick = () => { localStorage.removeItem('rp_save'); setStatus('Save limpo.'); };
        }

        function renderGame() {
            if (!game) return;
            const human = game.players.find(p => p.isHuman);
            const roundCardTxt = game.roundCard ? `${game.roundCard.toString()} — ${game.roundCard.desc}` : '—';
            const scoreboard = game.players.map(p => `<tr><td>${p.name}${p.isHuman ? ' (você)' : ''}</td><td>${p.princess?.name || '-'}</td><td>${p.totalPoints}</td></tr>`).join('');

            const trick = game.lastTrickState?.trickPublic || [];
            const masked = !!(game.lastTrickState?.flags?.masked);
            const leaderName = game.players[game.leaderIndex].name;
            const revealMasked = uiState.revealMasked;

            const seatMap = ((n) => {
                if (n === 2) return ['bottom','top'];
                if (n === 3) return ['bottom','left','top'];
                return ['bottom','left','top','right'];
            })(game.players.length);

            const tablePlayersHtml = game.players.map((p, idx) => {
                const seat = seatMap[idx];
                const played = trick.find(x => x.player === p.name);
                let cardFace = '';
                if (played) {
                    const shouldHide = masked && played.player !== leaderName && !revealMasked && !game.lastTrickState?.winnerName;
                    cardFace = renderFlipCard(`${played.card.suit} ${played.card.rank}`, shouldHide);
                }
                const leader = idx === game.leaderIndex ? 'leader' : '';
                const win = game.lastTrickState?.winnerName === p.name ? 'winner' : '';
                return `
                    <div class="seat ${seat} ${leader} ${win}">
                        <div class="seatName">${p.name}</div>
                        <div class="seatMeta">${p.princess?.name || ''}</div>
                        <div class="seatCard">${cardFace}</div>
                        <div class="seatCount">${p.hand.length} cartas</div>
                    </div>
                `;
            }).join('');

            const leadSuit = game.lastTrickState?.leadSuit || '—';
            const centerInfo = `
                <div class="centerInfo">
                    <span class="pill"><b>Rodada</b> ${game.round}/5</span>
                    <span class="pill"><b>Naipe</b> ${leadSuit}</span>
                    <span class="pill"><b>Líder</b> ${game.players[game.leaderIndex].name}</span>
                    <span class="pill"><b>Carta</b> ${game.roundCard?.letter || '—'}</span>
                </div>
            `;

            const handCards = human.hand.map(c => {
                const playable = game.request ? game.request.options.some(o => o.id === c.id) : true;
                return `
                    <button class="handCard ${playable ? 'playable' : ''}" data-card="${c.id}">
                        ${renderFlipCard(c.label(), false)}
                    </button>
                `;
            }).join('') || '<div class="muted">Mão vazia</div>';

            const logLines = (uiState.showDebug ? game.logs.slice(-30) : game.logs.slice(-5)).map(l => `<div class="logline">${escapeHtml(l)}</div>`).join('');

            app.innerHTML = `
                <div class="hud">
                    <div class="bigTitle">🃏 Mesa</div>
                    <div class="muted">${roundCardTxt}</div>
                    <div class="hudRight" style="display:flex; gap:8px;">
                        <button class="btn small" id="saveBtn">💾 Salvar</button>
                        <button class="btn small danger" id="resetBtn">↺ Reiniciar</button>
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
                        <div><b>🖐️ ${human.name}</b> <span class="muted">(${human.hand.length})</span></div>
                        <div class="handActions">
                            <button class="btn primary" id="nextBtn">${game.request ? 'Escolha uma carta' : '▶ Próximo'}</button>
                            <button class="btn" id="autoBotsBtn">${uiState.autoBots ? '⏸ Auto ON' : '▶ Auto OFF'}</button>
                            <button class="btn" id="newRoundBtn">🔄 Nova rodada</button>
                        </div>
                    </div>
                    <div class="handScroller" id="handScroller">
                        ${handCards}
                    </div>
                </div>
                <div class="grid2">
                    <div class="panel">
                        <h2>📊 Placar</h2>
                        <table class="tableScore"><thead><tr><th>Jogador</th><th>Princesa</th><th>Total</th></tr></thead><tbody>${scoreboard}</tbody></table>
                    </div>
                    <div class="panel">
                        <h2>📜 Histórico</h2>
                        <div class="log">${logLines || '<span class="muted">—</span>'}</div>
                    </div>
                </div>
                ${renderPrompt()}${renderHelpOverlay()}
            `;

            $('#saveBtn').onclick = () => {
                // Salvar simplificado (apenas para demonstração)
                localStorage.setItem('rp_save', JSON.stringify({ dummy: true }));
                setStatus('Save simulado (não funcional).');
            };
            $('#resetBtn').onclick = () => { stopAutoBots(); renderSetup(); game = null; };
            $('#nextBtn').onclick = () => {
                if (game.request) { setStatus('Escolha uma carta no painel.'); return; }
                stepGame();
            };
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

            // Eventos das cartas na mão
            app.querySelectorAll('.handCard').forEach(b => {
                b.onclick = () => {
                    const id = b.dataset.card;
                    if (game.request && game.request.options.some(o => o.id === id)) {
                        game.resolveChoice(id);
                        stepGame(true);
                    } else {
                        setStatus('Clique em "Próximo" e depois na carta.');
                    }
                };
            });

            // Overlay de escolha
            const overlay = document.querySelector('.overlay');
            if (overlay) {
                overlay.addEventListener('click', (e) => {
                    const btn = e.target.closest('.choice');
                    if (!btn) return;
                    const id = btn.dataset.id;
                    game.resolveChoice(id);
                    stepGame(true);
                });
            }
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

        function escapeHtml(s) {
            return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        }

        function renderPrompt() {
            if (!game || !game.request) return '';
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

        function renderHelpOverlay() {
            if (!uiState.showHelp) return '';
            return `
                <div class="overlay">
                    <div class="modal">
                        <div style="display:flex; justify-content:space-between;">
                            <h3>Regras rápidas</h3>
                            <button class="btn small" id="closeHelp">Fechar</button>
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

        // Funções de controle
        function stepGame(auto = false) {
            if (game.request) return;
            const result = game.playNextTurn();
            if (result?.awaiting) {
                renderGame();
                return;
            }
            if (result?.doneRound) {
                if (game.round >= 5) {
                    const sorted = [...game.players].sort((a,b) => a.totalPoints - b.totalPoints);
                    game.log(`🏁 Fim! Vencedora: ${sorted[0].name} (${sorted[0].totalPoints} pts)`);
                }
            }
            renderGame();
        }

        function startAutoBots() {
            if (autoBotsTimer) clearTimeout(autoBotsTimer);
            const loop = () => {
                if (!uiState.autoBots) return;
                if (game.request) { stopAutoBots(); renderGame(); return; }
                const next = game.getNextTurnPlayer();
                if (!next || next.isHuman) { stopAutoBots(); renderGame(); return; }
                stepGame(true);
                autoBotsTimer = setTimeout(loop, 600);
            };
            loop();
        }

        function stopAutoBots() {
            uiState.autoBots = false;
            if (autoBotsTimer) { clearTimeout(autoBotsTimer); autoBotsTimer = null; }
        }

        // Inicialização
        (function init() {
            renderSetup();
            document.getElementById('btnHelp').onclick = () => {
                uiState.showHelp = !uiState.showHelp;
                if (game) renderGame(); else renderSetup();
            };
            document.getElementById('btnDebug').onclick = () => {
                uiState.showDebug = !uiState.showDebug;
                if (game) renderGame(); else renderSetup();
            };
        })();
    })();
