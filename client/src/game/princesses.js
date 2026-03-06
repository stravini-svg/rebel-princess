import { SUITS, SUIT_ICONS, shuffle } from './constants.js';

export class Princess {
    constructor(name, desc) { this.name = name; this.desc = desc; this.owner = null; }
    canTrigger(game, player, moment, ctx) { return false; }
    activate(game, player, ctx) { return false; }
}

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
            game.log(`🗡️ ${player.name} (Mulan) trocou ${played.label()} → ${card.label()}`);
        };
        if (player.isHuman) {
            game.requestChoice(player, `Mulan: escolha uma carta do mesmo naipe para trocar (exceto Sapo)`, options, doSwap);
            return true;
        } else {
            if (player.aiLevel === 'hard' || player.aiLevel === 'medium') {
                const sorted = [...options].sort((a, b) => a.rank - b.rank);
                const lower = sorted.filter(c => c.rank < played.rank);
                doSwap(lower.length > 0 ? lower[0] : sorted[0]);
            } else {
                let better = options.filter(c => c.rank < played.rank);
                const pick = (better.length ? better.sort((a,b)=>a.rank-b.rank)[0] : options[Math.floor(Math.random()*options.length)]);
                doSwap(pick);
            }
            return true;
        }
    }
}

class LittleMermaid extends Princess {
    constructor() { super('Pequena Sereia','Escolhe o naipe que a líder deve jogar.'); }
    canTrigger(game, player, moment) { return moment === 'pre'; }
    activate(game, player, ctx) {
        const leader = game.players[game.leaderIndex];
        const suits = SUITS.filter(s => {
            if (s === 'Príncipes' && !game.princesInfiltrated) {
                return !leader.hand.some(c => c.suit !== 'Príncipes');
            }
            return true;
        });
        const doForce = (suit) => {
            ctx.trickFlags.forcedSuit = suit;
            game.log(`🧜 ${player.name} (Pequena Sereia) forçou o naipe ${suit}.`);
        };
        if (player.isHuman) {
            const opts = suits.map(s => ({ id: s, label: SUIT_ICONS[s] + ' ' + s }));
            game.requestChoice(player, `Pequena Sereia: escolha o naipe que a líder deve jogar`, opts, (o) => doForce(o.id));
        } else {
            if (player.aiLevel === 'hard' || player.aiLevel === 'medium') {
                const leader = game.players[game.leaderIndex];
                const best = suits.reduce((pick, s) => {
                    const count = leader.hand.filter(c => c.suit === s).length;
                    const princePenalty = (s === 'Príncipes') ? 10 : 0;
                    const score = count + princePenalty;
                    return score > pick.score ? { suit: s, score } : pick;
                }, { suit: suits[0], score: -1 });
                doForce(best.suit);
            } else {
                doForce(suits[Math.floor(Math.random() * suits.length)]);
            }
        }
        return true;
    }
}

class Pocahontas extends Princess {
    constructor() { super('Pocahontas','Escolhe qualquer jogadora para ser a líder desta vaza.'); }
    canTrigger(game, player, moment) { return moment === 'pre'; }
    activate(game, player, ctx) {
        const doForce = (pIdx) => {
            game.leaderIndex = pIdx;
            ctx.order = game.computeOrder();
            game.log(`🏹 ${player.name} (Pocahontas) mudou a líder para ${game.players[pIdx].name}.`);
        };
        if (player.isHuman) {
            const opts = game.players.map((p, i) => ({ id: i, label: p.name }));
            game.requestChoice(player, `Pocahontas: escolha a nova líder`, opts, (o) => doForce(o.id));
        } else {
            if (player.aiLevel === 'hard' || player.aiLevel === 'medium') {
                const others = game.players
                    .map((p, i) => ({ idx: i, player: p }))
                    .filter(x => x.player !== player);
                others.sort((a, b) => {
                    const aScore = a.player.hand.filter(c => c.suit === 'Príncipes').length * 3 + a.player.hand.filter(c => c.rank >= 7).length;
                    const bScore = b.player.hand.filter(c => c.suit === 'Príncipes').length * 3 + b.player.hand.filter(c => c.rank >= 7).length;
                    return bScore - aScore;
                });
                doForce(others[0].idx);
            } else {
                const others = game.players.filter(p => p !== player);
                doForce(game.players.indexOf(others[Math.floor(Math.random() * others.length)]));
            }
        }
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
        game.log(`🫛 ${player.name} usou Princesa da Ervilha: todos devem jogar >5.`);
        return true;
    }
}

class IcePrincess extends Princess {
    constructor() { super('Princesa do Gelo','Força uma jogadora a jogar uma carta aleatória.'); }
    canTrigger(game, player, moment) { return moment === 'pre'; }
    activate(game, player, ctx) {
        const doForce = (pIdx) => {
            const target = game.players[pIdx];
            const playable = game.getPlayableCards(target, ctx);
            const pick = playable[Math.floor(Math.random() * playable.length)];
            if (!ctx.trickFlags.forcedPlays) ctx.trickFlags.forcedPlays = new Map();
            ctx.trickFlags.forcedPlays.set(target, pick);
            game.log(`❄️ ${player.name} (Gelo) forçou ${target.name} a jogar ${pick.label()}.`);
        };
        if (player.isHuman) {
            const opts = game.players.map((p, i) => ({ id: i, label: p.name }));
            game.requestChoice(player, `Princesa do Gelo: escolha a jogadora alvo`, opts, (o) => doForce(o.id));
        } else {
            if (player.aiLevel === 'hard' || player.aiLevel === 'medium') {
                const others = game.players
                    .map((p, i) => ({ idx: i, player: p }))
                    .filter(x => x.player !== player);
                others.sort((a, b) => (a.player.totalPoints || 0) - (b.player.totalPoints || 0));
                doForce(others[0].idx);
            } else {
                const others = game.players.filter(p => p !== player);
                doForce(game.players.indexOf(others[Math.floor(Math.random() * others.length)]));
            }
        }
        return true;
    }
}

class Rapunzel extends Princess {
    constructor() { super('Rapunzel','Obriga a líder a jogar um Príncipe (se tiver).'); }
    canTrigger(game, player, moment) { return moment === 'pre'; }
    activate(game, player, ctx) {
        const leader = game.players[game.leaderIndex];
        if (leader.hand.some(c => c.suit === 'Príncipes')) {
            ctx.trickFlags.forcedSuit = 'Príncipes';
            game.log(`🪢 ${player.name} (Rapunzel) forçou a líder a jogar Príncipe.`);
        } else {
            game.log(`🪢 ${player.name} (Rapunzel) tentou, mas líder não tem Príncipes.`);
        }
        return true;
    }
}

class SleepingBeauty extends Princess {
    constructor() { super('Bela Adormecida','Cada jogadora te dá 1 carta; você escolhe 1 para você e devolve 1 diferente para cada uma.'); }
    canTrigger(game, player, moment) { return moment === 'pre'; }
    activate(game, player, ctx) {
        const donated = [];
        const donors = game.players.filter(p => p !== player);
        for (const p of donors) {
            const idx = Math.floor(Math.random() * p.hand.length);
            donated.push({ donor: p, card: p.hand.splice(idx, 1)[0] });
        }
        const resolve = (chosenIdx) => {
            const chosen = donated[chosenIdx];
            if (!chosen) return;
            player.hand.push(chosen.card);
            const donatedList = donated.map(d => `${d.card.label()} de ${d.donor.name}`).join(', ');
            game.log(`😴 ${player.name} (Bela Adormecida) recebeu: ${donatedList}. Ficou com ${chosen.card.label()} de ${chosen.donor.name}.`);
            donated.splice(chosenIdx, 1);
            shuffle(donated);
            const returnInfo = [];
            for (let i = 0; i < donated.length && i < donors.length; i++) {
                donors[i].hand.push(donated[i].card);
                returnInfo.push(`${donated[i].card.label()} → ${donors[i].name}`);
            }
            if (returnInfo.length > 0) {
                game.log(`😴 Devolveu: ${returnInfo.join(', ')}.`);
            }
        };
        if (player.isHuman) {
            const opts = donated.map((d, i) => ({ id: i, label: `${d.card.label()} (de ${d.donor.name})` }));
            game.requestChoice(player, `Bela Adormecida: escolha uma carta para ficar`, opts, (o) => resolve(o.id));
        } else {
            if (player.aiLevel === 'hard' || player.aiLevel === 'medium') {
                const scored = donated.map((d, i) => {
                    let score = -d.card.rank;
                    if (d.card.suit === 'Príncipes') score -= 20;
                    if (d.card.isFrog) score -= 50;
                    return { idx: i, score };
                });
                scored.sort((a, b) => b.score - a.score);
                resolve(scored[0].idx);
            } else {
                resolve(Math.floor(Math.random() * donated.length));
            }
        }
        return true;
    }
}

class AlicePrincess extends Princess {
    constructor() { super('Alice','Se vencer uma vaza sem o Sapo, as cartas da vaza são embaralhadas e distribuídas de volta para as jogadoras.'); }
    canTrigger(game, player, moment, ctx) {
        return moment === 'win' && ctx.justWon && !ctx.trick.some(x => x.card.isFrog);
    }
    activate(game, player, ctx) {
        const cards = ctx.trick.map(x => x.card);
        shuffle(cards);
        const redistribution = [];
        let i = 0;
        for (const p of game.players) {
            if (i < cards.length) {
                p.hand.push(cards[i]);
                redistribution.push(`${cards[i].label()} → ${p.name}`);
                i++;
            }
        }
        game.log(`🌀 ${player.name} (Alice) redistribuiu as cartas: ${redistribution.join(', ')}. Ninguém leva os pontos!`);
        ctx.cancelTrickWin = true;
        return true;
    }
}

class SnowWhite extends Princess {
    constructor() { super('Branca de Neve','Sua carta vale 0 para a hierarquia da vaza (ajuda a não vencer).'); }
    canTrigger(game, player, moment) { return moment === 'play'; }
    activate(game, player, ctx) {
        if (!ctx.trickFlags.snowWhitePlayers) ctx.trickFlags.snowWhitePlayers = new Set();
        ctx.trickFlags.snowWhitePlayers.add(player);
        game.log(`🍎 ${player.name} usou Branca de Neve: sua carta vale 0 na hierarquia.`);
        return true;
    }
}

class Scheherazade extends Princess {
    constructor() { super('Sherazade','Troca uma carta da sua mão por uma carta aleatória de outra jogadora.'); }
    canTrigger(game, player, moment) { return moment === 'pre'; }
    activate(game, player, ctx) {
        const doSwap = (targetIdx) => {
            const target = game.players[targetIdx];
            if (target === player) return;
            const myIdx = Math.floor(Math.random() * player.hand.length);
            const targetIdxCard = Math.floor(Math.random() * target.hand.length);
            const myCard = player.hand.splice(myIdx, 1)[0];
            const targetCard = target.hand.splice(targetIdxCard, 1)[0];
            player.hand.push(targetCard);
            target.hand.push(myCard);
            game.log(`📜 ${player.name} (Sherazade) trocou com ${target.name}: deu ${myCard.label()}, recebeu ${targetCard.label()}.`);
        };
        if (player.isHuman) {
            const opts = game.players.filter(p => p !== player).map(p => ({ id: game.players.indexOf(p), label: p.name }));
            game.requestChoice(player, `Sherazade: com quem deseja trocar uma carta?`, opts, (o) => doSwap(o.id));
        } else {
            if (player.aiLevel === 'hard' || player.aiLevel === 'medium') {
                const others = game.players
                    .filter(p => p !== player)
                    .sort((a, b) => (a.totalPoints || 0) - (b.totalPoints || 0));
                doSwap(game.players.indexOf(others[0]));
            } else {
                const others = game.players.filter(p => p !== player);
                const pick = others[Math.floor(Math.random() * others.length)];
                doSwap(game.players.indexOf(pick));
            }
        }
        return true;
    }
}

export const PRINCESSES = {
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
