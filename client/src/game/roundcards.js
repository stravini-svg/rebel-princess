export class RoundCard {
    constructor(letter, name, desc, exchange = { left: 0, right: 0 }) {
        this.letter = letter;
        this.name = name;
        this.desc = desc;
        this.exchange = exchange;
    }
    onStartRound(game) {
        if (this.exchange.left > 0 || this.exchange.right > 0) {
            game.performExchange(this.exchange);
        }
    }
    onPreTrick(game, ctx) { }
    onDuringPlay(game, player, card, ctx) { }
    onPostTrick(game, winner, ctx) { }
    applyScoring(game, points) { }
    toString() { return `${this.letter}. ${this.name}`; }
}

class RCBaileMascaras extends RoundCard {
    constructor() { super('c', 'Baile de Máscaras', 'Todas exceto líder jogam cartas viradas.', { left: 1, right: 0 }); }
    onPreTrick(game, ctx) { ctx.trickFlags.masked = true; }
}

class RCDecretoReal extends RoundCard {
    constructor() { super('d', 'Decreto Real', 'As Rainhas sempre vencem a vaza.', { right: 1, left: 0 }); }
    onPreTrick(game, ctx) { ctx.trickFlags.decretoReal = true; }
}

class RCDancaCadeiras extends RoundCard {
    constructor() { super('e', 'Dança das Cadeiras', 'Após cada vaza, passa uma carta para a direita.', { left: 1, right: 1 }); }
    onPostTrick(game, winner, ctx) {
        game.log("🪑 Dança das Cadeiras: cada jogadora passa uma carta para a direita.");
        const human = game.players.find(p => p.isHuman);
        if (human && human.hand.length > 0) {
            const rightIdx = (game.players.indexOf(human) + 1) % game.players.length;
            const rightPlayer = game.players[rightIdx];
            game.requestChoice(human, `Dança das Cadeiras: escolha uma carta para passar para ${rightPlayer.name} (à direita)`, human.hand, (card) => {
                const idx = human.hand.findIndex(c => c.id === card.id);
                if (idx >= 0) human.hand.splice(idx, 1);
                const botPassed = [];
                for (const p of game.players) {
                    if (p.isHuman) continue;
                    if (p.hand.length === 0) { botPassed.push({ player: p, card: null }); continue; }
                    let pick;
                    if (p.aiLevel === 'hard' || p.aiLevel === 'medium') {
                        const sorted = [...p.hand].sort((a, b) => {
                            const ptsA = game._cardPointValue(a);
                            const ptsB = game._cardPointValue(b);
                            if (ptsB !== ptsA) return ptsB - ptsA;
                            return b.rank - a.rank;
                        });
                        pick = sorted[0];
                    } else {
                        pick = p.hand[Math.floor(Math.random() * p.hand.length)];
                    }
                    p.hand.splice(p.hand.indexOf(pick), 1);
                    botPassed.push({ player: p, card: pick });
                }
                rightPlayer.hand.push(card);
                for (const bp of botPassed) {
                    if (!bp.card) continue;
                    const nextIdx = (game.players.indexOf(bp.player) + 1) % game.players.length;
                    game.players[nextIdx].hand.push(bp.card);
                }
                game.log(`🪑 ${human.name} passou uma carta para ${rightPlayer.name}.`);
            });
        } else {
            const hands = game.players.map(p => p.hand);
            const passed = hands.map(h => h.length > 0 ? h.splice(Math.floor(Math.random() * h.length), 1)[0] : null);
            for (let i = 0; i < game.players.length; i++) {
                if (!passed[i]) continue;
                const next = (i + 1) % game.players.length;
                game.players[next].hand.push(passed[i]);
            }
        }
    }
}

class RCMascotesAriscos extends RoundCard {
    constructor() { super('f', 'Mascotes Ariscos', 'Cartas de Mascote pontuam 1 (Sapo 6).', { left: 2, right: 0 }); }
    applyScoring(game, points) {
        game.players.forEach(p => {
            const extra = p.tricksWon.filter(c => c.suit === 'Mascotes').length;
            points.set(p, points.get(p) + extra);
        });
    }
}

class RCMacaEnvenenada extends RoundCard {
    constructor() { super('h', 'Maçã Envenenada', 'Jogadoras canceladas vencem a vaza.', { right: 2, left: 0 }); }
    onPreTrick(game, ctx) { ctx.trickFlags.macaEnvenenada = true; }
}

class RCCabecaParaBaixo extends RoundCard {
    constructor() { super('j', 'De Cabeça para Baixo', 'O número 6 inverte a hierarquia.', { left: 1, right: 1 }); }
    onDuringPlay(game, player, card, ctx) {
        if (card.rank === 6) {
            ctx.trickFlags.hierarchyInverted = !ctx.trickFlags.hierarchyInverted;
            game.log("🌀 6 jogado! Hierarquia invertida.");
        }
    }
}

class RCAtrasadaBaile extends RoundCard {
    constructor() { super('g', 'Atrasada para o Baile', 'A primeira vaza é jogada com cartas viradas.', { left: 0, right: 2 }); }
    onPreTrick(game, ctx) {
        if (game.tricksCount === 0) ctx.trickFlags.masked = true;
    }
}

class RCCristalino extends RoundCard {
    constructor() { super('i', 'Cristalino', 'As cartas de Fada são jogadas abertas.', { left: 1, right: 1 }); }
    onDuringPlay(game, player, card, ctx) {
        if (card.suit === 'Fadas') game.log(`💎 Cristalino: ${player.name} jogou uma Fada aberta.`);
    }
}

class RCDancandoRainha extends RoundCard {
    constructor() { super('k', 'Dançando com a Rainha', 'Quem jogar a Rainha mais alta lidera a próxima vaza.', { left: 2, right: 1 }); }
    onPostTrick(game, winner, ctx) {
        const queens = ctx.trick.filter(x => x.card.suit === 'Rainhas');
        if (queens.length > 0) {
            queens.sort((a, b) => b.card.rank - a.card.rank);
            game.leaderIndex = game.players.indexOf(queens[0].player);
            game.log(`💃 Dançando com a Rainha: ${queens[0].player.name} liderará a próxima vaza.`);
        }
    }
}

class RCPrincipeSempreChama extends RoundCard {
    constructor() { super('l', 'O Príncipe Sempre Chama Duas Vezes', 'Príncipes valem 2 pontos.', { left: 1, right: 1 }); }
    applyScoring(game, points) {
        game.players.forEach(p => {
            const princes = p.tricksWon.filter(c => c.suit === 'Príncipes').length;
            points.set(p, points.get(p) + princes);
        });
    }
}

class RCPresenteCasamento extends RoundCard {
    constructor() { super('m', 'Presente de Casamento', 'A vencedora da vaza dá uma carta para outra jogadora.', { left: 2, right: 0 }); }
    onPostTrick(game, winner, ctx) {
        if (winner.hand.length === 0) return;
        const give = (targetIdx) => {
            const target = game.players[targetIdx];
            let card;
            if (!winner.isHuman && (winner.aiLevel === 'hard' || winner.aiLevel === 'medium')) {
                const sorted = [...winner.hand].sort((a, b) => {
                    const ptsA = game._cardPointValue ? game._cardPointValue(a) : 0;
                    const ptsB = game._cardPointValue ? game._cardPointValue(b) : 0;
                    if (ptsB !== ptsA) return ptsB - ptsA;
                    return b.rank - a.rank;
                });
                card = sorted[0];
                winner.hand.splice(winner.hand.indexOf(card), 1);
            } else {
                card = winner.hand.splice(Math.floor(Math.random() * winner.hand.length), 1)[0];
            }
            target.hand.push(card);
            game.log(`🎁 Presente de Casamento: ${winner.name} deu ${card.label()} para ${target.name}.`);
        };
        if (winner.isHuman) {
            const opts = game.players.filter(p => p !== winner).map(p => ({ id: game.players.indexOf(p), label: p.name }));
            game.requestChoice(winner, `Presente de Casamento: para quem dar uma carta?`, opts, (o) => give(o.id));
        } else {
            const others = game.players.filter(p => p !== winner);
            if (winner.aiLevel === 'hard' || winner.aiLevel === 'medium') {
                const sorted = [...others].sort((a, b) => (a.totalPoints || 0) - (b.totalPoints || 0));
                give(game.players.indexOf(sorted[0]));
            } else {
                give(game.players.indexOf(others[Math.floor(Math.random() * others.length)]));
            }
        }
    }
}

class RCNoiteEncantada extends RoundCard {
    constructor() { super('n', 'Noite Encantada', 'Todas as vazas são jogadas com cartas viradas.', { left: 1, right: 1 }); }
    onPreTrick(game, ctx) { ctx.trickFlags.masked = true; }
}

class RCResgateTorre extends RoundCard {
    constructor() { super('r', 'Resgate da Torre', 'A vencedora da vaza dá uma carta ganha para outra jogadora.', { left: 0, right: 1 }); }
    onPostTrick(game, winner, ctx) {
        if (winner.tricksWon.length === 0) return;
        const others = game.players.filter(p => p !== winner);
        if (others.length === 0) return;
        const give = (targetIdx, cardToGive) => {
            const target = game.players[targetIdx];
            const idx = winner.tricksWon.indexOf(cardToGive);
            if (idx >= 0) winner.tricksWon.splice(idx, 1);
            target.tricksWon.push(cardToGive);
            game.log(`🏰 Resgate da Torre: ${winner.name} deu ${cardToGive.label ? cardToGive.label() : cardToGive.suit + ' ' + cardToGive.rank} para ${target.name}.`);
        };
        if (winner.isHuman) {
            const allWon = winner.tricksWon;
            const cardOpts = allWon.map(c => ({ id: c.id, label: c.label ? c.label() : `${c.suit} ${c.rank}`, _card: c }));
            game.requestChoice(winner, 'Resgate da Torre: escolha uma carta ganha para dar', cardOpts, (opt) => {
                const card = opt._card || allWon.find(c => c.id === opt.id) || allWon[0];
                const playerOpts = others.map(p => ({ id: game.players.indexOf(p), label: p.name }));
                game.requestChoice(winner, `Para quem dar ${card.label ? card.label() : card.suit + ' ' + card.rank}?`, playerOpts, (pOpt) => {
                    give(pOpt.id, card);
                });
            });
        } else {
            const allWon = [...winner.tricksWon];
            if (winner.aiLevel === 'hard' || winner.aiLevel === 'medium') {
                const sorted = allWon.sort((a, b) => {
                    const ptsA = game._cardPointValue ? game._cardPointValue(a) : 0;
                    const ptsB = game._cardPointValue ? game._cardPointValue(b) : 0;
                    if (ptsB !== ptsA) return ptsB - ptsA;
                    return b.rank - a.rank;
                });
                const cardToGive = sorted[0];
                const sortedTargets = [...others].sort((a, b) => (a.totalPoints || 0) - (b.totalPoints || 0));
                give(game.players.indexOf(sortedTargets[0]), cardToGive);
            } else {
                const cardToGive = allWon[Math.floor(Math.random() * allWon.length)];
                const target = others[Math.floor(Math.random() * others.length)];
                give(game.players.indexOf(target), cardToGive);
            }
        }
    }
}

class RCPausaToalete extends RoundCard {
    constructor() { super('o', 'Pausa para o Toalete', 'Não pode jogar cartas de valor par (se tiver ímpares).', { left: 1, right: 1 }); }
    onPreTrick(game, ctx) { ctx.trickFlags.toiletPause = true; }
}

class RCCabraCega extends RoundCard {
    constructor() { super('q', 'Cabra-Cega', 'Jogue uma carta aleatória sem ver.', { left: 0, right: 0 }); }
    onPreTrick(game, ctx) { ctx.trickFlags.blindManBuff = true; }
}

class RCPactoBruxa extends RoundCard {
    constructor() { super('t', 'Pacto com a Bruxa', 'A jogadora com mais pontos na rodada perde 5 pontos.', { left: 2, right: 2 }); }
    applyScoring(game, points) {
        let maxPts = -Infinity;
        game.players.forEach(p => maxPts = Math.max(maxPts, points.get(p)));
        game.players.forEach(p => {
            if (points.get(p) === maxPts) {
                points.set(p, points.get(p) - 5);
                game.log(`🧹 Pacto com a Bruxa: ${p.name} perdeu 5 pontos.`);
            }
        });
    }
}

class RCFadaSolteira extends RoundCard {
    constructor() { super('p', 'Fada Solteira', 'Fadas valem 2 pontos se não houver Príncipe na vaza.', { right: 1, left: 1 }); }
    applyScoring(game, points) {
        game.players.forEach(p => {
            let bonus = 0;
            for (const trickCards of (p.tricksWonGrouped || [])) {
                const hasPrince = trickCards.some(c => c.suit === 'Príncipes');
                if (!hasPrince) {
                    const fadasCount = trickCards.filter(c => c.suit === 'Fadas').length;
                    bonus += fadasCount * 2;
                }
            }
            if (bonus > 0) {
                points.set(p, points.get(p) + bonus);
                game.log(`🧚 Fada Solteira: ${p.name} recebe +${bonus} por fadas sem príncipes.`);
            }
        });
    }
}

class RCPassBuque extends RoundCard {
    constructor() { super('s', 'Passa o Buquê', 'O Sapo passa para quem vencer a vaza.', { left: 1, right: 0 }); }
    onPostTrick(game, winner, ctx) {
        const frog = ctx.trick.find(x => x.card.isFrog);
        if (frog) {
            game.log(`💐 Passa o Buquê: ${winner.name} recebeu o Sapo!`);
        }
    }
}

export const ROUND_CARDS = {
    'a': new RoundCard('a', 'Era uma vez...', 'Nenhuma regra adicional.', { left: 1, right: 0 }),
    'b': new RoundCard('b', 'Convite', 'Nenhuma regra adicional.', { right: 1, left: 0 }),
    'c': new RCBaileMascaras(),
    'd': new RCDecretoReal(),
    'e': new RCDancaCadeiras(),
    'f': new RCMascotesAriscos(),
    'g': new RCAtrasadaBaile(),
    'h': new RCMacaEnvenenada(),
    'i': new RCCristalino(),
    'j': new RCCabecaParaBaixo(),
    'k': new RCDancandoRainha(),
    'l': new RCPrincipeSempreChama(),
    'm': new RCPresenteCasamento(),
    'n': new RCNoiteEncantada(),
    'o': new RCPausaToalete(),
    'p': new RCFadaSolteira(),
    'q': new RCCabraCega(),
    'r': new RCResgateTorre(),
    's': new RCPassBuque(),
    't': new RCPactoBruxa()
};
