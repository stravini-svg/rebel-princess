import { SUITS, shuffle } from './constants.js';
import { Card, choiceFromHand } from './card.js';
import { ROUND_CARDS } from './roundcards.js';

export class Game {
    constructor({ numPlayers = 3, difficulty = 2, players = null } = {}) {
        this.numPlayers = numPlayers;
        this.difficulty = difficulty;
        this.players = players || [];
        this.tricksCount = 0;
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
        this._roundScored = 0;
    }

    log(msg) {
        this.logs.push(msg);
        if (this.logs.length > 200) this.logs.shift();
    }

    requestChoice(player, message, options, onPick, flags = {}) {
        const opts = options.map(o => {
            if (o instanceof Card) return { id: o.id, label: o.label(), _card: o };
            if (typeof o === 'string') return { id: o, label: o };
            return o;
        });
        const isCardPlay = !!flags.isCardPlay || /escolha uma carta para jogar/i.test(message);
        this.request = { player, message, options: opts, onPick, isCardPlay };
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

    performExchange(exchange) {
        const totalToPass = exchange.left + exchange.right;
        if (totalToPass <= 0) return;
        this.log(`🔄 Troca de cartas: ${exchange.left} para esquerda, ${exchange.right} para direita.`);
        const n = this.players.length;

        const human = this.players.find(p => p.isHuman);
        if (human) {
            this._pendingExchange = { exchange, humanChosen: [], totalNeeded: totalToPass };
            this._startHumanExchangePick(human);
        } else {
            this._doExchangeAllRandom(exchange);
        }
    }

    _startHumanExchangePick(human) {
        const ex = this._pendingExchange;
        const remaining = ex.totalNeeded - ex.humanChosen.length;
        if (remaining <= 0) {
            this._finalizeExchange(human);
            return;
        }
        const available = human.hand.filter(c => !ex.humanChosen.some(ch => ch.id === c.id));
        const leftRemaining = ex.exchange.left - ex.humanChosen.filter(c => c._dir === 'left').length;
        const rightRemaining = ex.exchange.right - ex.humanChosen.filter(c => c._dir === 'right').length;
        let dirLabel = '';
        let dir = '';
        if (leftRemaining > 0) {
            dirLabel = `para a ESQUERDA (${leftRemaining} restante${leftRemaining > 1 ? 's' : ''})`;
            dir = 'left';
        } else {
            dirLabel = `para a DIREITA (${rightRemaining} restante${rightRemaining > 1 ? 's' : ''})`;
            dir = 'right';
        }
        this.requestChoice(human, `Escolha uma carta para passar ${dirLabel}`, available, (card) => {
            card._dir = dir;
            ex.humanChosen.push(card);
            this._startHumanExchangePick(human);
        });
    }

    _finalizeExchange(human) {
        const ex = this._pendingExchange;
        const exchange = ex.exchange;
        const n = this.players.length;

        const humanIdx = this.players.indexOf(human);
        const humanLeftCards = ex.humanChosen.filter(c => c._dir === 'left');
        const humanRightCards = ex.humanChosen.filter(c => c._dir === 'right');
        for (const c of ex.humanChosen) {
            const idx = human.hand.findIndex(x => x.id === c.id);
            if (idx >= 0) human.hand.splice(idx, 1);
            delete c._dir;
        }

        const allPassed = this.players.map((p, i) => {
            if (i === humanIdx) {
                return { toLeft: humanLeftCards, toRight: humanRightCards };
            }
            const passed = { toLeft: [], toRight: [] };
            for (let j = 0; j < exchange.left; j++) {
                const idx = Math.floor(Math.random() * p.hand.length);
                passed.toLeft.push(p.hand.splice(idx, 1)[0]);
            }
            for (let j = 0; j < exchange.right; j++) {
                const idx = Math.floor(Math.random() * p.hand.length);
                passed.toRight.push(p.hand.splice(idx, 1)[0]);
            }
            return passed;
        });

        for (let i = 0; i < n; i++) {
            const leftTarget = (i - 1 + n) % n;
            const rightTarget = (i + 1) % n;
            this.players[leftTarget].hand.push(...allPassed[i].toLeft);
            this.players[rightTarget].hand.push(...allPassed[i].toRight);
        }
        this._pendingExchange = null;
        this.log(`✅ Troca de cartas concluída.`);
    }

    _doExchangeAllRandom(exchange) {
        const n = this.players.length;
        const allPassed = this.players.map(p => {
            const passed = { toLeft: [], toRight: [] };
            for (let j = 0; j < exchange.left; j++) {
                const idx = Math.floor(Math.random() * p.hand.length);
                passed.toLeft.push(p.hand.splice(idx, 1)[0]);
            }
            for (let j = 0; j < exchange.right; j++) {
                const idx = Math.floor(Math.random() * p.hand.length);
                passed.toRight.push(p.hand.splice(idx, 1)[0]);
            }
            return passed;
        });
        for (let i = 0; i < n; i++) {
            const leftTarget = (i - 1 + n) % n;
            const rightTarget = (i + 1) % n;
            this.players[leftTarget].hand.push(...allPassed[i].toLeft);
            this.players[rightTarget].hand.push(...allPassed[i].toRight);
        }
    }

    createDeck() {
        this.deck = [];
        let remove = [];
        if (this.numPlayers === 3) remove = [1, 11, 12];
        else if (this.numPlayers === 4 || this.numPlayers === 5) remove = [11, 12];
        else if (this.numPlayers === 6) remove = [];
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
        this.tricksCount = 0;
        this.roundCard.onStartRound(this);
    }

    getPlayableCards(player, ctx) {
        if (ctx.trickFlags.blindManBuff) {
            const pick = player.hand[Math.floor(Math.random() * player.hand.length)];
            return [pick];
        }
        if (ctx.trickFlags.forcedPlays && ctx.trickFlags.forcedPlays.has(player)) {
            return [ctx.trickFlags.forcedPlays.get(player)];
        }
        let playable = player.hand.slice();
        if (ctx.trickFlags.toiletPause) {
            const odds = playable.filter(c => c.rank % 2 !== 0);
            if (odds.length > 0) playable = odds;
        }
        const leader = this.players[this.leaderIndex];
        const trick0 = (ctx.trick && ctx.trick.length > 0) ? ctx.trick[0] : null;
        const leaderCard = trick0 ? trick0.card : null;
        if (!leaderCard && player === leader && !this.princesInfiltrated) {
            const hasNonPrince = player.hand.some(c => c.suit !== 'Príncipes');
            if (hasNonPrince) {
                playable = playable.filter(c => c.suit !== 'Príncipes');
            }
        }
        const mustSuit = ctx.trickFlags.forcedSuit || (leaderCard ? leaderCard.suit : null);
        if (mustSuit) {
            const canFollow = player.hand.some(c => c.suit === mustSuit);
            const isPolegarzinha = ctx.trickFlags.ignoreFollowSuitForPlayer && ctx.trickFlags.ignoreFollowSuitForPlayer.has(player);
            if (canFollow && !isPolegarzinha) {
                playable = playable.filter(c => c.suit === mustSuit);
            }
        }
        if (ctx.trickFlags.exigeMaiorQue5 && player !== ctx.trickFlags.jogadoraErvilha) {
            const optionsAbove5 = playable.filter(c => c.rank > 5);
            if (optionsAbove5.length > 0) {
                playable = optionsAbove5;
            }
        }
        if (playable.length === 0 && player.hand.length > 0) {
            return player.hand.slice();
        }
        return playable;
    }

    computeOrder() {
        return Array.from({ length: this.numPlayers }, (_, i) => (this.leaderIndex + i) % this.numPlayers);
    }

    _cardPointValue(card) {
        const rc = this.roundCard;
        let pts = 0;
        if (card.suit === 'Príncipes') {
            pts = 1;
            if (rc && rc.letter === 'l') pts = 2;
        }
        if (card.isFrog) {
            pts = (rc && rc.letter === 'f') ? 6 : 5;
        }
        if (rc && rc.letter === 'f' && card.suit === 'Mascotes' && !card.isFrog) pts += 1;
        return pts;
    }

    _wouldWinTrick(card, ctx, player = null) {
        const inv = !!ctx.trickFlags.hierarchyInverted;
        const trick = ctx.trick;
        if (trick.length === 0) return true;
        const leadSuit = trick[0].card.suit;
        const isSnowWhite = (p) => ctx.trickFlags.snowWhitePlayers && ctx.trickFlags.snowWhitePlayers.has(p);
        const getRank = (p, c) => isSnowWhite(p) ? -1 : c.rank;
        const myRank = (player && isSnowWhite(player)) ? -1 : card.rank;

        if (ctx.trickFlags.decretoReal) {
            const queensInTrick = trick.filter(t => t.card.suit === 'Rainhas');
            if (card.suit === 'Rainhas') {
                if (queensInTrick.length === 0) return true;
                const bestQ = queensInTrick.sort((a, b) => getRank(b.player, b.card) - getRank(a.player, a.card))[0];
                return myRank > getRank(bestQ.player, bestQ.card);
            }
            if (queensInTrick.length > 0) return false;
        }

        if (ctx.trickFlags.macaEnvenenada) {
            if (card.suit !== leadSuit) {
                const offSuit = trick.filter(t => t.card.suit !== leadSuit);
                if (offSuit.length === 0) return true;
                const best = offSuit.sort((a, b) => getRank(b.player, b.card) - getRank(a.player, a.card))[0];
                return myRank > getRank(best.player, best.card);
            }
            if (trick.some(t => t.card.suit !== leadSuit)) return false;
        }

        if (card.suit !== leadSuit) return false;
        const samesuit = trick.filter(t => t.card.suit === leadSuit);
        if (samesuit.length === 0) return true;
        const best = samesuit.sort((a, b) => inv ? getRank(a.player, a.card) - getRank(b.player, b.card) : getRank(b.player, b.card) - getRank(a.player, a.card))[0];
        return inv ? myRank < getRank(best.player, best.card) : myRank > getRank(best.player, best.card);
    }

    _trickPointTotal(ctx) {
        return ctx.trick.reduce((s, t) => s + this._cardPointValue(t.card), 0);
    }

    getLiveRoundPoints(player) {
        let pts = 0;
        for (const c of player.tricksWon) {
            pts += this._cardPointValue(c);
        }
        return pts;
    }

    chooseCardBot(player, playable, ctx) {
        let pick;
        if (player.aiLevel === 'hard') pick = this._chooseCardHard(player, playable, ctx);
        else if (player.aiLevel === 'medium') pick = this._chooseCardMedium(player, playable, ctx);
        else pick = this._chooseCardEasy(player, playable, ctx);
        return this._applyPersonality(player, pick, playable, ctx);
    }

    _applyPersonality(player, basePick, playable, ctx) {
        const p = player.personality;
        if (!p || p === 'conservative' || playable.length <= 1) return basePick;

        if (p === 'chaotic') {
            if (Math.random() < 0.35) {
                return playable[Math.floor(Math.random() * playable.length)];
            }
            return basePick;
        }

        if (p === 'aggressive') {
            const wouldWin = (c) => this._wouldWinTrick(c, ctx, player);
            const winners = playable.filter(c => wouldWin(c));
            if (ctx.trick.length === 0) {
                const high = playable.filter(c => c.rank >= 6 && c.suit !== 'Príncipes' && !c.isFrog);
                if (high.length > 0 && Math.random() < 0.5) return high.sort((a, b) => b.rank - a.rank)[0];
            } else {
                const pointsInTrick = this._trickPointTotal(ctx);
                if (pointsInTrick === 0 && winners.length > 0 && Math.random() < 0.4) {
                    return winners.sort((a, b) => b.rank - a.rank)[0];
                }
                if (playable.some(c => c.suit !== ctx.trick[0].card.suit)) {
                    const danger = playable.filter(c => this._cardPointValue(c) > 0 && c.suit !== ctx.trick[0].card.suit);
                    if (danger.length > 0 && Math.random() < 0.5) {
                        return danger.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
                    }
                }
            }
            return basePick;
        }

        return basePick;
    }

    _chooseCardEasy(player, playable, ctx) {
        const trick = ctx.trick;
        if (trick.length === 0) {
            const safe = playable.filter(c => c.suit !== 'Príncipes' && !c.isFrog);
            if (safe.length > 0 && Math.random() < 0.5) return safe[Math.floor(Math.random() * safe.length)];
        }
        return playable[Math.floor(Math.random() * playable.length)];
    }

    _chooseCardMedium(player, playable, ctx) {
        const trick = ctx.trick;
        const isLeading = trick.length === 0;
        const leadSuit = trick.length > 0 ? trick[0].card.suit : null;
        const pointsInTrick = this._trickPointTotal(ctx);
        const rc = this.roundCard;

        const followingSuit = playable.filter(c => c.suit === leadSuit);
        const princes = playable.filter(c => c.suit === 'Príncipes');
        const frogs = playable.filter(c => c.isFrog);
        const safe = playable.filter(c => c.suit !== 'Príncipes' && !c.isFrog);
        const dangerCards = playable.filter(c => this._cardPointValue(c) > 0);
        const wouldWin = (c) => this._wouldWinTrick(c, ctx, player);
        const losers = playable.filter(c => !wouldWin(c));

        if (isLeading) {
            if (rc && rc.letter === 'h') {
                if (safe.length > 0) return safe.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'd') {
                const nonQueens = safe.filter(c => c.suit !== 'Rainhas');
                if (nonQueens.length > 0) return nonQueens.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'k') {
                const queens = playable.filter(c => c.suit === 'Rainhas');
                if (queens.length > 0) return queens.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'j') {
                const sixes = safe.filter(c => c.rank === 6);
                if (sixes.length > 0) return sixes[0];
            }
            if (rc && rc.letter === 'f') {
                const nonMascotes = safe.filter(c => c.suit !== 'Mascotes');
                if (nonMascotes.length > 0) return nonMascotes.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'l') {
                const nonPrinces = safe.filter(c => c.suit !== 'Príncipes');
                if (nonPrinces.length > 0) return nonPrinces.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && (rc.letter === 'c' || rc.letter === 'g' || rc.letter === 'n')) {
                if (safe.length > 0) return safe.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'e') {
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
                if (safe.length > 0) return safe.sort((a, b) => b.rank - a.rank)[0];
            }
            if (rc && rc.letter === 'i') {
                const nonFadas = safe.filter(c => c.suit !== 'Fadas');
                if (nonFadas.length > 0) return nonFadas.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'm') {
                if (losers.length > 0) {
                    const safeLosers = losers.filter(c => !c.isFrog && c.suit !== 'Príncipes');
                    if (safeLosers.length > 0) return safeLosers.sort((a, b) => a.rank - b.rank)[0];
                }
            }
            if (rc && rc.letter === 'r') {
                if (dangerCards.length > 0) {
                    const winners = playable.filter(c => wouldWin(c));
                    if (winners.length > 0) return winners.sort((a, b) => a.rank - b.rank)[0];
                }
            }
            if (rc && rc.letter === 'o') {
                const odds = safe.filter(c => c.rank % 2 !== 0);
                if (odds.length > 0) return odds.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'p') {
                const nonFadas = safe.filter(c => c.suit !== 'Fadas');
                if (nonFadas.length > 0) return nonFadas.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 's') {
                const noFrog = safe.filter(c => !c.isFrog);
                if (noFrog.length > 0) return noFrog.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 't') {
                if (safe.length > 0) return safe.sort((a, b) => a.rank - b.rank)[0];
            }
            if (safe.length > 0) return safe.sort((a, b) => a.rank - b.rank)[0];
            return playable.sort((a, b) => a.rank - b.rank)[0];
        }

        if (rc && rc.letter === 'h' && followingSuit.length === 0) {
            if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            return playable.sort((a, b) => a.rank - b.rank)[0];
        }

        if (rc && rc.letter === 'd') {
            const queensInTrick = trick.some(t => t.card.suit === 'Rainhas');
            if (queensInTrick && losers.length > 0) {
                return losers.sort((a, b) => b.rank - a.rank)[0];
            }
        }

        if (rc && rc.letter === 'e') {
            if (followingSuit.length === 0) {
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            }
            if (losers.length > 0) return losers.sort((a, b) => b.rank - a.rank)[0];
        }

        if (rc && rc.letter === 'm') {
            if (losers.length > 0) return losers.sort((a, b) => b.rank - a.rank)[0];
        }

        if (rc && rc.letter === 'p') {
            if (followingSuit.length === 0) {
                const fadas = playable.filter(c => c.suit === 'Fadas');
                if (fadas.length > 0) return fadas.sort((a, b) => b.rank - a.rank)[0];
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            }
        }

        if (rc && rc.letter === 'i') {
            if (followingSuit.length === 0) {
                const nonFadas = playable.filter(c => c.suit !== 'Fadas');
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
                if (nonFadas.length > 0) return nonFadas.sort((a, b) => b.rank - a.rank)[0];
            }
        }

        if (rc && rc.letter === 'o') {
            if (losers.length > 0) {
                const oddLosers = losers.filter(c => c.rank % 2 !== 0);
                if (oddLosers.length > 0) return oddLosers.sort((a, b) => b.rank - a.rank)[0];
            }
        }

        if (rc && rc.letter === 'j') {
            if (followingSuit.length > 0) {
                const noSix = followingSuit.filter(c => c.rank !== 6);
                if (noSix.length > 0) {
                    const safeFol = noSix.filter(c => !wouldWin(c));
                    if (safeFol.length > 0) return safeFol.sort((a, b) => b.rank - a.rank)[0];
                }
            }
        }

        if (pointsInTrick > 0) {
            if (losers.length > 0) {
                const losersByDanger = losers.sort((a, b) => {
                    const ptsA = this._cardPointValue(a);
                    const ptsB = this._cardPointValue(b);
                    if (ptsB !== ptsA) return ptsB - ptsA;
                    return b.rank - a.rank;
                });
                return losersByDanger[0];
            }
            return playable.sort((a, b) => a.rank - b.rank)[0];
        }

        if (followingSuit.length === 0) {
            if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            if (princes.length > 0) return princes.sort((a, b) => b.rank - a.rank)[0];
            if (frogs.length > 0) return frogs[0];
            return playable.sort((a, b) => a.rank - b.rank)[0];
        }

        if (rc && rc.letter === 'k') {
            const queenFollow = followingSuit.filter(c => c.suit === 'Rainhas');
            if (queenFollow.length > 0) return queenFollow.sort((a, b) => a.rank - b.rank)[0];
        }

        if (rc && rc.letter === 'f') {
            const nonMascFollow = followingSuit.filter(c => c.suit !== 'Mascotes');
            if (nonMascFollow.length > 0) return nonMascFollow.sort((a, b) => a.rank - b.rank)[0];
        }

        if (rc && rc.letter === 'l' && followingSuit.length === 0 && princes.length > 0) {
            return princes.sort((a, b) => b.rank - a.rank)[0];
        }

        if (rc && rc.letter === 's' && followingSuit.length === 0 && frogs.length > 0) {
            return frogs[0];
        }

        const safeFollow = followingSuit.filter(c => !c.isFrog && c.suit !== 'Príncipes');
        if (safeFollow.length > 0) return safeFollow.sort((a, b) => a.rank - b.rank)[0];

        return followingSuit.sort((a, b) => a.rank - b.rank)[0];
    }

    _chooseCardHard(player, playable, ctx) {
        const trick = ctx.trick;
        const isLeading = trick.length === 0;
        const isLast = trick.length === this.numPlayers - 1;
        const leadSuit = trick.length > 0 ? trick[0].card.suit : null;
        const pointsInTrick = this._trickPointTotal(ctx);
        const rc = this.roundCard;

        const followingSuit = playable.filter(c => c.suit === leadSuit);
        const princes = playable.filter(c => c.suit === 'Príncipes');
        const frogs = playable.filter(c => c.isFrog);
        const safe = playable.filter(c => c.suit !== 'Príncipes' && !c.isFrog);
        const dangerCards = playable.filter(c => this._cardPointValue(c) > 0);

        const wouldWin = (c) => this._wouldWinTrick(c, ctx, player);
        const losers = playable.filter(c => !wouldWin(c));
        const winners = playable.filter(c => wouldWin(c));

        if (isLeading) {
            if (rc && rc.letter === 'h') {
                if (safe.length > 0) return safe.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'd') {
                const nonQueens = safe.filter(c => c.suit !== 'Rainhas');
                if (nonQueens.length > 0) return nonQueens.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'k') {
                const queens = playable.filter(c => c.suit === 'Rainhas');
                if (queens.length > 0) return queens.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'j') {
                const sixes = safe.filter(c => c.rank === 6);
                if (sixes.length > 0) return sixes[0];
            }
            if (rc && rc.letter === 'f') {
                const nonMascotes = safe.filter(c => c.suit !== 'Mascotes');
                if (nonMascotes.length > 0) return nonMascotes.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'l') {
                const nonPrinces = safe.filter(c => c.suit !== 'Príncipes');
                if (nonPrinces.length > 0) return nonPrinces.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 't') {
                if (safe.length > 0) return safe.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 's') {
                const noFrog = safe.filter(c => !c.isFrog);
                if (noFrog.length > 0) return noFrog.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && (rc.letter === 'c' || rc.letter === 'g' || rc.letter === 'n')) {
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
                if (safe.length > 0) return safe.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'e') {
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
                if (safe.length > 0) return safe.sort((a, b) => b.rank - a.rank)[0];
            }
            if (rc && rc.letter === 'i') {
                const nonFadas = safe.filter(c => c.suit !== 'Fadas');
                if (nonFadas.length > 0) return nonFadas.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'm') {
                if (losers.length > 0) {
                    const safeLosers = losers.filter(c => !c.isFrog && c.suit !== 'Príncipes');
                    if (safeLosers.length > 0) return safeLosers.sort((a, b) => a.rank - b.rank)[0];
                }
                if (safe.length > 0) return safe.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'r') {
                if (dangerCards.length > 0) {
                    const winners = playable.filter(c => wouldWin(c));
                    if (winners.length > 0) return winners.sort((a, b) => a.rank - b.rank)[0];
                }
            }
            if (rc && rc.letter === 'o') {
                const odds = safe.filter(c => c.rank % 2 !== 0);
                if (odds.length > 0) return odds.sort((a, b) => a.rank - b.rank)[0];
            }
            if (rc && rc.letter === 'p') {
                const nonFadas = safe.filter(c => c.suit !== 'Fadas');
                if (nonFadas.length > 0) return nonFadas.sort((a, b) => a.rank - b.rank)[0];
            }
            if (safe.length > 0) {
                const bySuit = {};
                for (const c of player.hand) {
                    bySuit[c.suit] = (bySuit[c.suit] || 0) + 1;
                }
                const safeSorted = [...safe].sort((a, b) => {
                    const countA = bySuit[a.suit] || 0;
                    const countB = bySuit[b.suit] || 0;
                    if (countA !== countB) return countA - countB;
                    return a.rank - b.rank;
                });
                return safeSorted[0];
            }
            return playable.sort((a, b) => a.rank - b.rank)[0];
        }

        if (rc && rc.letter === 'h') {
            if (followingSuit.length === 0) {
                const offWinners = winners.filter(c => c.suit !== leadSuit);
                if (offWinners.length > 0 && pointsInTrick === 0) {
                    return offWinners.sort((a, b) => a.rank - b.rank)[0];
                }
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => b.rank - a.rank)[0];
                return playable.sort((a, b) => a.rank - b.rank)[0];
            }
        }

        if (rc && rc.letter === 'd') {
            const queensInTrick = trick.some(t => t.card.suit === 'Rainhas');
            if (queensInTrick) {
                if (losers.length > 0) return losers.sort((a, b) => b.rank - a.rank)[0];
            }
        }

        if (rc && rc.letter === 'f') {
            if (followingSuit.length === 0 && dangerCards.length > 0) {
                return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            }
            const nonMascFollow = followingSuit.filter(c => c.suit !== 'Mascotes');
            if (nonMascFollow.length > 0 && followingSuit.length > 0) {
                const safeFol = nonMascFollow.filter(c => !wouldWin(c));
                if (safeFol.length > 0) return safeFol.sort((a, b) => b.rank - a.rank)[0];
            }
        }

        if (rc && rc.letter === 'l') {
            if (followingSuit.length === 0 && princes.length > 0) {
                return princes.sort((a, b) => b.rank - a.rank)[0];
            }
        }

        if (rc && rc.letter === 's') {
            if (followingSuit.length === 0 && frogs.length > 0) {
                return frogs[0];
            }
        }

        if (rc && rc.letter === 'e') {
            if (followingSuit.length === 0) {
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            }
            if (losers.length > 0) {
                const loserDanger = losers.sort((a, b) => {
                    const ptsA = this._cardPointValue(a);
                    const ptsB = this._cardPointValue(b);
                    if (ptsB !== ptsA) return ptsB - ptsA;
                    return b.rank - a.rank;
                });
                return loserDanger[0];
            }
        }

        if (rc && rc.letter === 'm') {
            if (losers.length > 0) {
                const loserDanger = losers.sort((a, b) => {
                    const ptsA = this._cardPointValue(a);
                    const ptsB = this._cardPointValue(b);
                    if (ptsB !== ptsA) return ptsB - ptsA;
                    return b.rank - a.rank;
                });
                return loserDanger[0];
            }
        }

        if (rc && rc.letter === 'p') {
            if (followingSuit.length === 0) {
                const fadas = playable.filter(c => c.suit === 'Fadas');
                if (fadas.length > 0) return fadas.sort((a, b) => b.rank - a.rank)[0];
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            }
            if (followingSuit.length > 0) {
                const nonFadaFollow = followingSuit.filter(c => c.suit !== 'Fadas');
                if (nonFadaFollow.length > 0) {
                    const safeFol = nonFadaFollow.filter(c => !wouldWin(c));
                    if (safeFol.length > 0) return safeFol.sort((a, b) => b.rank - a.rank)[0];
                }
            }
        }

        if (rc && rc.letter === 'i') {
            if (followingSuit.length === 0) {
                if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
                const nonFadas = playable.filter(c => c.suit !== 'Fadas');
                if (nonFadas.length > 0) return nonFadas.sort((a, b) => b.rank - a.rank)[0];
            }
        }

        if (rc && rc.letter === 'o') {
            if (losers.length > 0) {
                const oddLosers = losers.filter(c => c.rank % 2 !== 0);
                if (oddLosers.length > 0) return oddLosers.sort((a, b) => b.rank - a.rank)[0];
            }
        }

        if (rc && rc.letter === 'j') {
            if (followingSuit.length > 0) {
                const noSix = followingSuit.filter(c => c.rank !== 6);
                if (noSix.length > 0) {
                    const safeFol = noSix.filter(c => !wouldWin(c));
                    if (safeFol.length > 0) return safeFol.sort((a, b) => b.rank - a.rank)[0];
                }
            }
        }

        if (rc && (rc.letter === 'c' || rc.letter === 'g' || rc.letter === 'n')) {
            if (followingSuit.length === 0 && dangerCards.length > 0) {
                return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            }
        }

        if (pointsInTrick > 0) {
            if (isLast && losers.length > 0) {
                const highLosers = losers.sort((a, b) => {
                    const ptsA = this._cardPointValue(a);
                    const ptsB = this._cardPointValue(b);
                    if (ptsB !== ptsA) return ptsB - ptsA;
                    return b.rank - a.rank;
                });
                return highLosers[0];
            }

            if (followingSuit.length > 0) {
                const safeFol = followingSuit.filter(c => !wouldWin(c));
                if (safeFol.length > 0) return safeFol.sort((a, b) => b.rank - a.rank)[0];
                return followingSuit.sort((a, b) => a.rank - b.rank)[0];
            }

            if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            return playable.sort((a, b) => a.rank - b.rank)[0];
        }

        if (followingSuit.length === 0) {
            if (dangerCards.length > 0) return dangerCards.sort((a, b) => this._cardPointValue(b) - this._cardPointValue(a))[0];
            return playable.sort((a, b) => b.rank - a.rank)[0];
        }

        if (frogs.length > 0 && followingSuit.some(c => c.isFrog)) {
            return frogs[0];
        }
        if (princes.length > 0 && followingSuit.some(c => c.suit === 'Príncipes')) {
            return princes.sort((a, b) => b.rank - a.rank)[0];
        }

        if (rc && rc.letter === 'k') {
            const queenFollow = followingSuit.filter(c => c.suit === 'Rainhas');
            if (queenFollow.length > 0) return queenFollow.sort((a, b) => a.rank - b.rank)[0];
        }

        if (safe.length > 0 && followingSuit.some(c => !c.isFrog && c.suit !== 'Príncipes')) {
            return followingSuit.filter(c => !c.isFrog && c.suit !== 'Príncipes').sort((a, b) => b.rank - a.rank)[0];
        }

        return playable.sort((a, b) => a.rank - b.rank)[0];
    }

    _botPowerChance(player, moment) {
        const lvl = player.aiLevel;
        let base;
        if (lvl === 'easy') {
            if (moment === 'pre') base = 0.15;
            else if (moment === 'play') base = 0.2;
            else if (moment === 'post') base = 0.25;
            else base = 0.3;
        } else if (lvl === 'medium') {
            if (moment === 'pre') base = 0.35;
            else if (moment === 'play') base = 0.5;
            else if (moment === 'post') base = 0.5;
            else base = 0.6;
        } else {
            if (moment === 'pre') base = 0.6;
            else if (moment === 'play') base = 0.75;
            else if (moment === 'post') base = 0.7;
            else base = 0.85;
        }
        const pers = player.personality;
        if (pers === 'aggressive') base = Math.min(1, base + 0.2);
        else if (pers === 'chaotic') base = 0.3 + Math.random() * 0.5;
        return base;
    }

    chooseCardToPlay(player, ctx) {
        const playable = this.getPlayableCards(player, ctx);
        if (player.isHuman) {
            this.requestChoice(player, `Sua vez: escolha uma carta para jogar`, playable, (card) => {}, { isCardPlay: true });
            return playable[0];
        } else {
            return this.chooseCardBot(player, playable, ctx);
        }
    }

    determineWinner(ctx) {
        const trick = ctx.trick;
        const leaderSuit = trick[0].card.suit;
        const isSnowWhite = (p) => ctx.trickFlags.snowWhitePlayers && ctx.trickFlags.snowWhitePlayers.has(p);
        const getPower = (p, c) => {
            if (isSnowWhite(p)) return -1;
            return c.rank;
        };
        if (ctx.trickFlags.macaEnvenenada) {
            const cancelled = trick.filter(x => x.card.suit !== leaderSuit);
            if (cancelled.length > 0) {
                cancelled.sort((a, b) => {
                    const pA = getPower(a.player, a.card);
                    const pB = getPower(b.player, b.card);
                    return pB - pA;
                });
                return { winner: cancelled[0].player, card: cancelled[0].card };
            }
        }
        if (ctx.trickFlags.decretoReal) {
            const queens = trick.filter(x => x.card.suit === 'Rainhas');
            if (queens.length > 0) {
                queens.sort((a, b) => {
                    const pA = getPower(a.player, a.card);
                    const pB = getPower(b.player, b.card);
                    return pB - pA;
                });
                return { winner: queens[0].player, card: queens[0].card };
            }
        }
        let cand = trick.filter(x => x.card.suit === leaderSuit);
        if (!cand.length) cand = trick;
        const inv = !!ctx.trickFlags.hierarchyInverted;
        cand.sort((a, b) => {
            const pA = getPower(a.player, a.card);
            const pB = getPower(b.player, b.card);
            return inv ? pA - pB : pB - pA;
        });
        return { winner: cand[0].player, card: cand[0].card };
    }

    resolvePowerChoice(usePower, renderCallback) {
        if (!this._awaitingPower) return;
        const human = this.players.find(p => p.isHuman);
        const ctx = this._trickCtx;
        if (usePower && human && !human.powerUsed && human.princess) {
            if (human.princess.activate(this, human, ctx)) {
                human.powerUsed = true;
            }
        }
        this._awaitingPower = null;
        if (this._pendingAfterPlay) {
            const fn = this._pendingAfterPlay;
            this._pendingAfterPlay = null;
            fn();
        }
        if (renderCallback) renderCallback();
    }

    _checkHumanPower(moment, ctx) {
        const human = this.players.find(p => p.isHuman);
        if (!human || human.powerUsed || !human.princess) return false;
        return human.princess.canTrigger(this, human, moment, ctx);
    }

    playNextTurn(renderCallback) {
        if (this.request) return;
        if (this._awaitingPower) return { awaitingPower: this._awaitingPower };
        if (!this._trickCtx) {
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
            if (this.roundCard) this.roundCard.onPreTrick(this, ctx);

            for (const p of this.players) {
                if (!p.isHuman && !p.powerUsed && p.princess && p.princess.canTrigger(this, p, 'pre', ctx)) {
                    if (Math.random() < this._botPowerChance(p, 'pre')) {
                        if (p.princess.activate(this, p, ctx)) {
                            p.powerUsed = true;
                        }
                    }
                }
            }

            if (this._checkHumanPower('pre', ctx)) {
                this._awaitingPower = 'pre';
                if (renderCallback) renderCallback();
                return { awaitingPower: 'pre' };
            }
        }

        const ctx = this._trickCtx;
        const idx = ctx.order[this._turnPos];
        const p = this.players[idx];
        ctx.currentPlayer = p;

        const playable = this.getPlayableCards(p, ctx);
        if (p.isHuman) {
            if (this._checkHumanPower('play', ctx) && !ctx._playPowerAsked) {
                ctx._playPowerAsked = true;
                this._awaitingPower = 'play';
                if (renderCallback) renderCallback();
                return { awaitingPower: 'play' };
            }
            this.requestChoice(p, 'Escolha uma carta para jogar', playable, (card) => {
                choiceFromHand(p, card.id);
                ctx.trick.push({ player: p, card });
                if (this.roundCard) this.roundCard.onDuringPlay(this, p, card, ctx);
                this._lastTrickPublic.push({ player: p.name, card: { suit: card.suit, rank: card.rank, id: card.id } });
                this.lastTrickState = { trickPublic: this._lastTrickPublic.slice(), leadSuit: ctx.trick[0]?.card?.suit || null, flags: ctx.trickFlags, round: this.round, leaderIndex: this.leaderIndex };

                if (this._checkHumanPower('post', ctx)) {
                    ctx.justPlayedCard = card;
                    this._awaitingPower = 'post';
                    this._pendingAfterPlay = () => {
                        this._turnPos++;
                        if (this._turnPos >= ctx.order.length) {
                            this._turnPos = 0;
                            this._turnPass++;
                        }
                        if (this._turnPass >= this._passes) {
                            this._finalizeCurrentTrick();
                        }
                    };
                    if (renderCallback) renderCallback();
                    return;
                }

                this._turnPos++;
                if (this._turnPos >= ctx.order.length) {
                    this._turnPos = 0;
                    this._turnPass++;
                }
                if (this._turnPass >= this._passes) {
                    this._finalizeCurrentTrick();
                }
                if (renderCallback) renderCallback();
            });
            return { awaiting: true };
        } else {
            if (!p.powerUsed && p.princess && p.princess.canTrigger(this, p, 'play', ctx)) {
                if (Math.random() < this._botPowerChance(p, 'play')) {
                    if (p.princess.activate(this, p, ctx)) {
                        p.powerUsed = true;
                    }
                }
            }
            const card = this.chooseCardBot(p, playable, ctx);
            if (!card) {
                const fallback = p.hand[0];
                if (!fallback) return { moved: true };
                choiceFromHand(p, fallback.id);
                ctx.trick.push({ player: p, card: fallback });
                if (this.roundCard) this.roundCard.onDuringPlay(this, p, fallback, ctx);
                this._lastTrickPublic.push({ player: p.name, card: { suit: fallback.suit, rank: fallback.rank, id: fallback.id } });
                this._turnPos++;
                if (this._turnPos >= ctx.order.length) { this._turnPos = 0; this._turnPass++; }
                if (this._turnPass >= this._passes) { return this._finalizeCurrentTrick(); }
                return { moved: true };
            }
            choiceFromHand(p, card.id);
            ctx.trick.push({ player: p, card });
            if (this.roundCard) this.roundCard.onDuringPlay(this, p, card, ctx);
            this._lastTrickPublic.push({ player: p.name, card: { suit: card.suit, rank: card.rank, id: card.id } });
            this.lastTrickState = { trickPublic: this._lastTrickPublic.slice(), leadSuit: ctx.trick[0]?.card?.suit || null, flags: ctx.trickFlags, round: this.round, leaderIndex: this.leaderIndex };
            if (!p.powerUsed && p.princess && p.princess.canTrigger(this, p, 'post', ctx)) {
                ctx.justPlayedCard = card;
                if (p.princess.activate(this, p, ctx)) {
                    p.powerUsed = true;
                }
            }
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
        this.tricksCount++;
        const winner = winnerInfo.winner;
        ctx.justWon = true;
        for (const p of this.players) {
            if (!p.powerUsed && p.princess && p.princess.canTrigger(this, p, 'win', ctx)) {
                if (p.isHuman) {
                    this._awaitingPower = 'win';
                    this._pendingAfterPlay = () => {
                        this._finishTrickAfterWin(ctx, winner, winnerInfo);
                    };
                    return { doneTrick: false, awaitingPower: 'win' };
                } else if (Math.random() < this._botPowerChance(p, 'win')) {
                    if (p.princess.activate(this, p, ctx)) {
                        p.powerUsed = true;
                    }
                }
            }
        }
        return this._finishTrickAfterWin(ctx, winner, winnerInfo);
    }

    _finishTrickAfterWin(ctx, winner, winnerInfo) {
        if (ctx.cancelTrickWin) {
            this.log("A vaza foi cancelada ou redistribuída por um poder.");
            this._trickCtx = null;
            this._turnPass = 0;
            this._turnPos = 0;
            this._passes = 1;
            return { doneTrick: true };
        }
        const trickCards = ctx.trick.map(t => t.card);
        for (const c of trickCards) {
            winner.tricksWon.push(c);
        }
        winner.tricksWonGrouped.push(trickCards);
        this.leaderIndex = this.players.indexOf(winner);
        if (this.roundCard) this.roundCard.onPostTrick(this, winner, ctx);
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
        if (this._roundScored === this.round) return;
        this._roundScored = this.round;
        this.log('--- Pontuação da Rodada ---');
        const totalPrinces = this.deckOriginal.filter(c => c.suit === 'Príncipes').length;
        const points = new Map();
        const temp = new Map();
        for (const p of this.players) {
            const { total, princes, frogs } = p.countPropostas();
            points.set(p, total);
            temp.set(p, { princes, frogs });
            this.log(`  ${p.name}: ${princes} 🤴 (${princes}pts) + ${frogs} 🐸 (${frogs * 5}pts) = ${total} base`);
        }
        if (this.roundCard) {
            this.roundCard.applyScoring(this, points);
            for (const p of this.players) {
                const base = temp.get(p);
                const after = points.get(p);
                if (after !== base.princes + base.frogs * 5) {
                    this.log(`  ${p.name}: carta da rodada ajustou para ${after}`);
                }
            }
        }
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
