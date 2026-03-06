// Rebel Princess Mobile Engine - Versão compatível com todos os navegadores
export const SUITS = ['Rainhas','Fadas','Mascotes','Príncipes'];
export const SUIT_ICONS = {'Rainhas':'👑','Fadas':'🧚','Mascotes':'🐾','Príncipes':'🤴'};
export const FROG_SUIT = 'Mascotes';
export const FROG_RANK = 8;

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class Card {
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

export class Player {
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

// Classe base Princesa
export class Princess {
  constructor(name, desc) { this.name = name; this.desc = desc; this.owner = null; }
  canTrigger(game, player, moment, ctx) { return false; }
  activate(game, player, ctx) { return false; }
}

// Implementações das princesas (mantidas do original, sem alterações)
export class Cinderella extends Princess {
  constructor() { super('Cinderela', 'Inverte a hierarquia: menor carta vence a vaza.'); }
  canTrigger(game, player, moment) { return moment === 'pre'; }
  activate(game, player, ctx) {
    ctx.trickFlags.hierarchyInverted = !ctx.trickFlags.hierarchyInverted;
    game.log(`✨ ${player.name} usou Cinderela: hierarquia invertida!`);
    return true;
  }
}

export class Mulan extends Princess {
  constructor() { super('Mulan', 'Após jogar, troca por outra do mesmo naipe (exceto sapo).'); }
  canTrigger(game, player, moment, ctx) { return moment === 'post' && !!ctx.justPlayedCard; }
  activate(game, player, ctx) {
    const played = ctx.justPlayedCard;
    const options = player.hand.filter(c => c.suit === played.suit && !c.isFrog);
    if (options.length === 0) {
      game.log(`⚠️ ${player.name} não tem carta do mesmo naipe para Mulan.`);
      return false;
    }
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
      const pick = (better.length ? better.sort((a, b) => a.rank - b.rank)[0] : options[Math.floor(Math.random() * options.length)]);
      doSwap(pick);
      return true;
    }
  }
}

export class LittleMermaid extends Princess {
  constructor() { super('Pequena Sereia', 'Escolhe o naipe que a líder deve jogar.'); }
  canTrigger(game, player, moment) { return moment === 'pre'; }
  activate(game, player, ctx) {
    const leader = game.players[game.leaderIndex];
    const leaderSuits = new Set(leader.hand.map(c => c.suit));
    const options = SUITS.filter(s => s !== 'Príncipes' && !leaderSuits.has(s));
    if (options.length === 0) {
      game.log(`⚠️ Pequena Sereia: sem naipe válido para impor.`);
      return false;
    }
    const apply = (suit) => {
      ctx.trickFlags.forcedLeaderSuit = suit;
      game.log(`🧜 ${player.name} impôs naipe para a líder: ${suit}`);
    };
    if (player.isHuman) {
      game.requestChoice(player, 'Pequena Sereia: escolha o naipe que a líder DEVE jogar', options.map(s => ({ id: s, label: `${SUIT_ICONS[s]} ${s}` })), (opt) => apply(opt.id));
      return true;
    } else {
      apply(options[Math.floor(Math.random() * options.length)]);
      return true;
    }
  }
}

export class Pocahontas extends Princess {
  constructor() { super('Pocahontas', 'Escolhe qualquer jogadora para ser a líder desta vaza.'); }
  canTrigger(game, player, moment) { return moment === 'pre'; }
  activate(game, player, ctx) {
    const options = game.players.map((p, i) => ({ p, i })).filter(x => x.i !== game.leaderIndex);
    const apply = (i) => {
      game.leaderIndex = i;
      game.log(`🏹 ${player.name} (Pocahontas) mudou a líder para ${game.players[i].name}`);
      ctx.recomputeOrder = true;
    };
    if (player.isHuman) {
      game.requestChoice(player, 'Pocahontas: escolha quem será a líder desta vaza', options.map(o => ({ id: String(o.i), label: o.p.name })), (opt) => apply(parseInt(opt.id, 10)));
      return true;
    } else {
      apply(options[Math.floor(Math.random() * options.length)].i);
      return true;
    }
  }
}

export class Thumbelina extends Princess {
  constructor() { super('Polegarzinha', 'Pode jogar qualquer carta (exceto Príncipe/Sapo) sem seguir naipe.'); }
  canTrigger(game, player, moment) { return moment === 'play'; }
  activate(game, player, ctx) {
    if (!ctx.trickFlags.ignoreFollowSuitForPlayer) ctx.trickFlags.ignoreFollowSuitForPlayer = new Set();
    ctx.trickFlags.ignoreFollowSuitForPlayer.add(player);
    game.log(`🧚‍♀️ ${player.name} (Polegarzinha): pode ignorar seguir naipe (exceto Príncipe/Sapo).`);
    return true;
  }
}

export class PrincessAndThePea extends Princess {
  constructor() { super('Princesa da Ervilha', 'Obriga as outras jogadoras a jogarem cartas >5 (se possível).'); }
  canTrigger(game, player, moment) { return moment === 'pre'; }
  activate(game, player, ctx) {
    ctx.trickFlags.exigeMaiorQue5 = true;
    ctx.trickFlags.jogadoraErvilha = player;
    game.log(`🫛 ${player.name} usou Princesa da Ervilha: as outras devem jogar >5 (se possível).`);
    return true;
  }
}

export class IcePrincess extends Princess {
  constructor() { super('Princesa do Gelo', 'Força uma jogadora a jogar uma carta aleatória (entre duas sorteadas).'); }
  canTrigger(game, player, moment) { return moment === 'pre'; }
  activate(game, player, ctx) {
    const candidates = game.players.filter(p => game.unrevealedCards(p).length > 0);
    const applyTo = (target) => {
      const pool = game.unrevealedCards(target);
      if (pool.length < 2) {
        game.log(`❄️ ${player.name} tentou usar Princesa do Gelo, mas ${target.name} tem poucas cartas não reveladas.`);
        return false;
      }
      const shuffled = pool.slice();
      shuffle(shuffled);
      const two = shuffled.slice(0, 2);
      const returned = two[Math.floor(Math.random() * 2)];
      const forced = two.find(c => c.id !== returned.id);
      target.hand = target.hand.filter(c => c.id !== returned.id && c.id !== forced.id);
      target.hand.push(returned);
      if (!ctx.trickFlags.forcedCardByPlayer) ctx.trickFlags.forcedCardByPlayer = new Map();
      ctx.trickFlags.forcedCardByPlayer.set(target, forced);
      if (forced.suit === 'Príncipes' && !game.princesInfiltrated) {
        game.princesInfiltrated = true;
        game.log('🤴 Os Príncipes se infiltraram devido ao poder da Princesa do Gelo!');
      }
      game.log(`❄️ ${player.name} usou Princesa do Gelo em ${target.name}. Carta forçada: ${forced.label()}`);
      return true;
    };
    if (player.isHuman) {
      game.requestChoice(player, 'Princesa do Gelo: escolha a jogadora alvo', candidates.map(p => ({ id: p.name, label: p.name })), (opt) => {
        const t = candidates.find(p => p.name === opt.id);
        applyTo(t);
      });
      return true;
    } else {
      const t = candidates[Math.floor(Math.random() * candidates.length)];
      return applyTo(t);
    }
  }
}

export class Rapunzel extends Princess {
  constructor() { super('Rapunzel', 'Obriga a líder a jogar um Príncipe (se tiver).'); }
  canTrigger(game, player, moment) { return moment === 'pre'; }
  activate(game, player, ctx) {
    const leader = game.players[game.leaderIndex];
    if (game.princesInfiltrated) return false;
    const prince = leader.hand.find(c => c.suit === 'Príncipes');
    if (!prince) {
      game.log(`⚠️ Rapunzel: líder não tem Príncipe.`);
      return false;
    }
    if (!ctx.trickFlags.forcedCardByPlayer) ctx.trickFlags.forcedCardByPlayer = new Map();
    ctx.trickFlags.forcedCardByPlayer.set(leader, prince);
    game.log(`🪢 ${player.name} (Rapunzel): líder foi obrigada a jogar um Príncipe.`);
    return true;
  }
}

export class SleepingBeauty extends Princess {
  constructor() { super('Bela Adormecida', 'Recebe uma carta de cada jogadora, escolhe uma e distribui as outras aleatoriamente.'); }
  canTrigger(game, player, moment) { return moment === 'pre'; }
  activate(game, player, ctx) {
    const received = [];
    for (const p of game.players) {
      const options = game.unrevealedCards(p);
      if (options.length === 0) {
        game.log(`⚠️ ${p.name} sem cartas para Bela Adormecida.`);
        return false;
      }
    }
    for (const p of game.players) {
      const options = game.unrevealedCards(p);
      const card = options[Math.floor(Math.random() * options.length)];
      p.hand = p.hand.filter(c => c.id !== card.id);
      received.push({ from: p, card });
    }
    const chooseKeep = (picked) => {
      player.hand.push(picked.card);
      const remaining = received.filter(x => x.card.id !== picked.card.id);
      shuffle(remaining);
      const others = game.players.filter(p => p !== player);
      if (remaining.length !== others.length) {
        for (const item of remaining) {
          const dest = others[Math.floor(Math.random() * others.length)];
          dest.hand.push(item.card);
        }
      } else {
        shuffle(others);
        for (let i = 0; i < remaining.length; i++) {
          others[i].hand.push(remaining[i].card);
        }
      }
      game.log(`😴 ${player.name} (Bela Adormecida) escolheu 1 carta e distribuiu as demais.`);
    };
    if (player.isHuman) {
      const opts = received.map(x => ({ id: x.card.id, label: `${x.card.label()} (de ${x.from.name})`, _ref: x }));
      game.requestChoice(player, 'Bela Adormecida: escolha UMA carta para ficar', opts, (opt) => {
        const picked = received.find(x => x.card.id === opt.id);
        chooseKeep(picked);
      });
      return true;
    } else {
      chooseKeep(received[Math.floor(Math.random() * received.length)]);
      return true;
    }
  }
}

export class AlicePrincess extends Princess {
  constructor() { super('Alice', 'Após vencer uma vaza sem o Sapo, embaralha as cartas e distribui de volta.'); }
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

export class SnowWhite extends Princess {
  constructor() { super('Branca de Neve', 'Sua carta vale 0 para efeito de hierarquia nesta vaza.'); }
  canTrigger(game, player, moment) { return moment === 'play'; }
  activate(game, player, ctx) {
    ctx.trickFlags.snowWhitePlayer = player;
    ctx.trickFlags.brancaNeveAtiva = true;
    game.log(`🍎 ${player.name} usou Branca de Neve: sua carta valerá 0!`);
    return true;
  }
}

export class Scheherazade extends Princess {
  constructor() { super('Sherazade', 'Troca uma carta aleatória com outra jogadora.'); }
  canTrigger(game, player, moment) { return moment === 'pre'; }
  activate(game, player, ctx) {
    const others = game.players.filter(p => p !== player && p.hand.length > 0);
    if (others.length === 0 || player.hand.length === 0) return false;
    const apply = (target) => {
      const c1 = player.hand[Math.floor(Math.random() * player.hand.length)];
      const c2 = game.unrevealedCards(target);
      const picked2 = c2[Math.floor(Math.random() * c2.length)];
      player.hand = player.hand.filter(c => c.id !== c1.id);
      target.hand = target.hand.filter(c => c.id !== picked2.id);
      player.hand.push(picked2);
      target.hand.push(c1);
      game.log(`📜 ${player.name} (Sherazade) trocou uma carta com ${target.name}.`);
      return true;
    };
    if (player.isHuman) {
      game.requestChoice(player, 'Sherazade: escolha com quem trocar uma carta aleatória', others.map(p => ({ id: p.name, label: p.name })), (opt) => {
        const t = others.find(p => p.name === opt.id);
        apply(t);
      });
      return true;
    } else {
      return apply(others[Math.floor(Math.random() * others.length)]);
    }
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

// ========== CARTAS DE RODADA ==========
export class RoundCard {
  constructor(letter, name, desc, opts) {
    this.letter = letter;
    this.name = name;
    this.desc = desc;
    this.hourglass = opts && opts.hourglass ? true : false;
    this.swapDir = opts && opts.swapDir ? opts.swapDir : null;
    this.swapQty = opts && opts.swapQty ? opts.swapQty : 0;
  }
  onStartRound(game) { if (this.swapDir && this.swapQty > 0) game.exchangeCards(this.swapDir, this.swapQty); }
  onPreTrick(game, ctx) { }
  onDuringPlay(game, player, card, ctx) { }
  onPostTrick(game, winner, ctx) { }
  applyScoring(game, pointsByPlayer) { }
  toString() { return `${this.letter}. ${this.name}`; }
}

export class RCEmpty extends RoundCard {
  constructor(letter, name) { super(letter, name, 'Nenhuma regra adicional.', {}); }
}

export class RCBaileMascaras extends RoundCard {
  constructor() { super('c', 'Baile de Máscaras', 'Todas exceto líder jogam cartas viradas para baixo.', {}); }
  onPreTrick(game, ctx) { ctx.trickFlags.masked = true; }
}

export class RCDecretoReal extends RoundCard {
  constructor() { super('d', 'Decreto Real', 'Rainhas sempre vencem a vaza.', {}); }
  onPreTrick(game, ctx) { ctx.trickFlags.decretoReal = true; }
}

export class RCDancaCadeiras extends RoundCard {
  constructor() { super('e', 'Dança das Cadeiras', 'Após cada vaza, passe uma carta para a direita.', { swapDir: 'ambos', swapQty: 1 }); }
  onPostTrick(game, winner, ctx) {
    game.log('💺 Dança das Cadeiras: passem uma carta para a direita!');
    const newHands = new Map(game.players.map(p => [p, []]));
    for (const p of game.players) {
      if (p.hand.length === 0) continue;
      const card = p.hand[Math.floor(Math.random() * p.hand.length)];
      p.hand = p.hand.filter(c => c.id !== card.id);
      const idx = game.players.indexOf(p);
      const dest = game.players[(idx + 1) % game.numPlayers];
      newHands.get(dest).push(card);
    }
    for (const [p, cards] of newHands.entries()) p.hand.push(...cards);
  }
}

export class RCMascotesAriscos extends RoundCard {
  constructor() { super('f', 'Mascotes Ariscos', 'Mascotes valem 1 proposta (Sapo 6).', { hourglass: true }); }
  applyScoring(game, points) {
    for (const p of game.players) {
      const numMasc = p.tricksWon.filter(c => c.suit === 'Mascotes').length;
      points.set(p, points.get(p) + numMasc);
    }
  }
}

export class RCAtrasadaBaile extends RoundCard {
  constructor() { super('g', 'Atrasada para o Baile', 'Guarde uma carta para a última vaza.', {}); }
  onStartRound(game) {
    game.savedCards = new Map();
    for (const p of game.players) {
      if (p.hand.length === 0) continue;
      if (p.isHuman) {
        game.requestChoice(p, 'Atrasada para o Baile: escolha 1 carta para guardar para a última vaza', p.hand, (card) => {
          const chosen = choiceFromHand(p, card.id);
          game.savedCards.set(p, chosen);
          game.log(`🕰️ ${p.name} guardou 1 carta para a última vaza.`);
        });
      } else {
        const card = game.unrevealedCards(p)[Math.floor(Math.random() * game.unrevealedCards(p).length)];
        p.hand = p.hand.filter(c => c.id !== card.id);
        game.savedCards.set(p, card);
      }
    }
  }
}

export class RCMacaEnvenenada extends RoundCard {
  constructor() { super('h', 'Maçã Envenenada', 'Cancelada vence a vaza.', {}); }
  onPreTrick(game, ctx) { ctx.trickFlags.macaEnvenenada = true; }
}

export class RCCristalino extends RoundCard {
  constructor() { super('i', 'Cristalino', 'Revele um naipe da sua mão. Jogue com ele à mostra.', {}); }
  onStartRound(game) {
    game.revealedSuitByPlayer = new Map();
    for (const p of game.players) {
      const suits = Array.from(new Set(p.hand.map(c => c.suit)));
      const choose = (suit) => {
        game.revealedSuitByPlayer.set(p, suit);
        for (const c of p.hand) { if (c.suit === suit) p.revealed.add(c.id); }
        game.log(`💎 ${p.name} revelou o naipe ${suit}.`);
      };
      if (p.isHuman) {
        game.requestChoice(p, 'Cristalino: escolha um naipe para revelar', suits.map(s => ({ id: s, label: `${SUIT_ICONS[s]} ${s}` })), (opt) => choose(opt.id));
      } else {
        choose(suits[Math.floor(Math.random() * suits.length)]);
      }
    }
  }
}

export class RCDeCabecaParaBaixo extends RoundCard {
  constructor() { super('j', 'De Cabeça para Baixo', 'O 6 inverte a hierarquia na vaza.', {}); }
  onDuringPlay(game, player, card, ctx) {
    if (card.rank === 6) {
      ctx.trickFlags.hierarchyInverted = !ctx.trickFlags.hierarchyInverted;
      game.log(`🙃 De Cabeça para Baixo: hierarquia invertida nesta vaza!`);
    }
  }
}

export class RCDancandoComRainha extends RoundCard {
  constructor() { super('k', 'Dançando com a Rainha', 'Pares de Príncipe e Rainha valem mais.', { hourglass: true }); }
  applyScoring(game, points) {
    for (const p of game.players) {
      const princes = p.tricksWon.filter(c => c.suit === 'Príncipes');
      const queens = p.tricksWon.filter(c => c.suit === 'Rainhas');
      const contP = new Map();
      const contQ = new Map();
      for (const c of princes) contP.set(c.rank, (contP.get(c.rank) || 0) + 1);
      for (const c of queens) contQ.set(c.rank, (contQ.get(c.rank) || 0) + 1);
      let novos = 0;
      for (const c of p.tricksWon) { if (c.isFrog) novos += 5; }
      const nums = new Set([...contP.keys(), ...contQ.keys()]);
      for (const num of nums) {
        const pcount = contP.get(num) || 0;
        const qcount = contQ.get(num) || 0;
        const pares = Math.min(pcount, qcount);
        novos += pares * 3;
        novos += (pcount - pares) * 1;
      }
      points.set(p, novos);
    }
  }
}

export class RCPrincipeDuasVezes extends RoundCard {
  constructor() { super('l', 'O Príncipe Sempre Chama Duas Vezes', 'Cada jogador joga duas cartas por vaza.', {}); }
  onPreTrick(game, ctx) { ctx.trickFlags.doublePlay = true; }
}

export class RCPresenteCasamento extends RoundCard {
  constructor() { super('m', 'Presente de Casamento', 'Cada jogador coloca uma carta virada para baixo que irá para a vencedora da vaza.', {}); }
  onPreTrick(game, ctx) {
    ctx.trickFlags.weddingGifts = new Map();
    for (const p of game.players) {
      if (p.hand.length === 0) continue;
      const choose = (card) => {
        const chosen = choiceFromHand(p, card.id);
        ctx.trickFlags.weddingGifts.set(p, chosen);
      };
      if (p.isHuman) {
        game.requestChoice(p, 'Presente de Casamento: escolha 1 carta (virada para baixo) como presente', p.hand, choose);
      } else {
        const card = game.unrevealedCards(p)[Math.floor(Math.random() * game.unrevealedCards(p).length)];
        p.hand = p.hand.filter(c => c.id !== card.id);
        ctx.trickFlags.weddingGifts.set(p, card);
      }
    }
  }
  onPostTrick(game, winner, ctx) {
    const gifts = ctx.trickFlags.weddingGifts;
    if (gifts) {
      for (const c of gifts.values()) winner.tricksWon.push(c);
      game.log(`🎁 ${winner.name} recebeu os presentes de casamento!`);
    }
  }
}

export class RCFestaContinua extends RoundCard {
  constructor() { super('n', 'A Festa Continua', 'Divida a mão em duas metades. Jogue uma, depois a outra.', {}); }
  onStartRound(game) {
    game.metades = new Map();
    for (const p of game.players) {
      const mao = p.hand.slice();
      shuffle(mao);
      const meio = Math.floor(mao.length / 2);
      const metade1 = mao.slice(0, meio);
      const metade2 = mao.slice(meio);
      p.hand = metade1;
      game.metades.set(p, metade2);
    }
    game.log('🎉 A Festa Continua: mãos divididas em duas metades.');
  }
  onPostTrick(game, winner, ctx) {
    for (const p of game.players) {
      if (p.hand.length === 0 && game.metades && game.metades.get(p) && game.metades.get(p).length) {
        p.hand.push(...game.metades.get(p));
        game.metades.set(p, []);
        game.log(`🎉 ${p.name} pegou a segunda metade da mão.`);
      }
    }
  }
}

export class RCPausaToalete extends RoundCard {
  constructor() { super('o', 'Pausa para o Toalete', 'Príncipes valem o dobro, exceto para quem tem mais propostas.', { hourglass: true }); }
  applyScoring(game, points) {
    const acumulada = new Map();
    for (const p of game.players) acumulada.set(p, p.totalPoints || 0);
    const max = Math.max(...Array.from(acumulada.values()));
    const lideres = game.players.filter(p => acumulada.get(p) === max);
    for (const p of game.players) {
      if (lideres.includes(p)) continue;
      const numPrinces = p.tricksWon.filter(c => c.suit === 'Príncipes').length;
      points.set(p, points.get(p) + numPrinces);
    }
  }
}

export class RCFadaSolteira extends RoundCard {
  constructor() { super('p', 'Fada Solteira', 'Cada Fada elimina 1 proposta.', { hourglass: true }); }
  applyScoring(game, points) {
    for (const p of game.players) {
      const numFadas = p.tricksWon.filter(c => c.suit === 'Fadas').length;
      points.set(p, points.get(p) - numFadas);
    }
  }
}

export class RCCabraCega extends RoundCard {
  constructor() { super('q', 'Cabra-Cega', 'Divida a mão em duas. Jogue a primeira e depois passe a segunda para a direita.', {}); }
  onStartRound(game) {
    game.metades = new Map();
    for (const p of game.players) {
      const mao = p.hand.slice();
      shuffle(mao);
      const meio = Math.floor(mao.length / 2);
      const metade1 = mao.slice(0, meio);
      const metade2 = mao.slice(meio);
      p.hand = metade1;
      game.metades.set(p, metade2);
    }
    game.log('🙈 Cabra-Cega: primeira metade ativa; segunda será passada quando a mão acabar.');
  }
  onPostTrick(game, winner, ctx) {
    if (!game.metades) return;
    for (let i = 0; i < game.players.length; i++) {
      const p = game.players[i];
      const metade2 = game.metades.get(p);
      if (p.hand.length === 0 && metade2 && metade2.length) {
        const dest = game.players[(i + 1) % game.players.length];
        dest.hand.push(...metade2);
        game.metades.set(p, []);
        game.log(`🙈 ${p.name} passou sua segunda metade (${metade2.length} cartas) para ${dest.name}.`);
      }
    }
  }
}

export class RCTransformacaoNoturna extends RoundCard {
  constructor() { super('r', 'Transformação Noturna', 'Fadas são curingas e podem seguir qualquer naipe.', {}); }
  onPreTrick(game, ctx) { ctx.trickFlags.fadasCuringas = true; }
}

export class RCPassaBuque extends RoundCard {
  constructor() { super('s', 'Passa o Buquê!', 'Cada carta cancelada altera o naipe líder.', {}); }
  onPreTrick(game, ctx) { ctx.trickFlags.passaBuque = true; }
}

export class RCPactoBruxa extends RoundCard {
  constructor() { super('t', 'Pacto com a Bruxa', 'Ao vencer, pode trocar uma carta da vaza por uma da mão.', {}); }
  onPostTrick(game, winner, ctx) {
    if (winner.hand.length === 0 || ctx.trick.length === 0) return;
    const doSwap = (fromTrick, fromHand) => {
      ctx.postTrickSwap = { winner, fromTrick, fromHand };
      game.log(`🧙 Pacto com a Bruxa: ${winner.name} fará uma troca após a vaza.`);
    };
    if (winner.isHuman) {
      const trickOpts = ctx.trick.map(x => x.card);
      game.requestChoice(winner, 'Pacto com a Bruxa: escolha 1 carta da vaza para devolver', trickOpts, (cTrick) => {
        game.requestChoice(winner, 'Pacto com a Bruxa: escolha 1 carta da sua mão para colocar no lugar', winner.hand, (cHand) => {
          doSwap(cTrick, cHand);
        });
      });
    } else {
      const fromTrick = ctx.trick[Math.floor(Math.random() * ctx.trick.length)].card;
      const fromHand = winner.hand[Math.floor(Math.random() * winner.hand.length)];
      doSwap(fromTrick, fromHand);
    }
  }
}

export class RCParOuImpar extends RoundCard {
  constructor() { super('u', 'Par ou Ímpar', 'Além de seguir naipe, deve jogar carta par/ímpar conforme a líder.', {}); }
  onPreTrick(game, ctx) { ctx.trickFlags.parOuImpar = true; }
  onDuringPlay(game, player, card, ctx) {
    if (ctx.trick.length === 0) {
      ctx.trickFlags.parity = (card.rank % 2 === 0) ? 'PAR' : 'IMPAR';
    }
  }
}

export const ROUND_CARDS = {
  'a': new RCEmpty('a', 'Era uma vez...'),
  'b': new RCEmpty('b', 'Convite'),
  'c': new RCBaileMascaras(),
  'd': new RCDecretoReal(),
  'e': new RCDancaCadeiras(),
  'f': new RCMascotesAriscos(),
  'g': new RCAtrasadaBaile(),
  'h': new RCMacaEnvenenada(),
  'i': new RCCristalino(),
  'j': new RCDeCabecaParaBaixo(),
  'k': new RCDancandoComRainha(),
  'l': new RCPrincipeDuasVezes(),
  'm': new RCPresenteCasamento(),
  'n': new RCFestaContinua(),
  'o': new RCPausaToalete(),
  'p': new RCFadaSolteira(),
  'q': new RCCabraCega(),
  'r': new RCTransformacaoNoturna(),
  's': new RCPassaBuque(),
  't': new RCPactoBruxa(),
  'u': new RCParOuImpar()
};

// ========== GAME ==========
export class Game {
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

  exchangeCards(direction, qty) {
    if (!['esquerda', 'direita', 'ambos'].includes(direction) || qty === 0) return;
    this.log(`🔄 Troca de cartas: ${qty} para ${direction}`);
    const n = this.numPlayers;
    const chosenByPlayer = new Map();
    for (const p of this.players) {
      const cards = shuffle(this.unrevealedCards(p).slice()).slice(0, qty * (direction === 'ambos' ? 2 : 1));
      for (const c of cards) p.hand = p.hand.filter(x => x.id !== c.id);
      chosenByPlayer.set(p, cards);
    }
    const add = new Map(this.players.map(p => [p, []]));
    for (let i = 0; i < n; i++) {
      const p = this.players[i];
      const cards = chosenByPlayer.get(p) || [];
      if (direction === 'esquerda') {
        const dest = this.players[(i - 1 + n) % n];
        add.get(dest).push(...cards);
      } else if (direction === 'direita') {
        const dest = this.players[(i + 1) % n];
        add.get(dest).push(...cards);
      } else {
        const left = this.players[(i - 1 + n) % n];
        const right = this.players[(i + 1) % n];
        const leftCards = cards.slice(0, qty);
        const rightCards = cards.slice(qty, qty * 2);
        add.get(left).push(...leftCards);
        add.get(right).push(...rightCards);
      }
    }
    for (const [p, cards] of add.entries()) p.hand.push(...cards);
  }

  getNextTurnPlayer() {
    if (this.request) return null;
    if (this._trickCtx) {
      const ctx = this._trickCtx;
      const idx = (ctx.order && this._turnPos < ctx.order.length) ? ctx.order[this._turnPos] : (ctx.order ? ctx.order[0] : null);
      return (idx !== null && idx !== undefined) ? this.players[idx] : null;
    }
    return this.players[this.leaderIndex] || null;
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

  getPlayableCards(player, ctx) {
    let playable = player.hand.slice();
    const leader = this.players[this.leaderIndex];
    const isLeader = (player === leader);
    const trick0 = (ctx.trick && ctx.trick.length > 0) ? ctx.trick[0] : null;
    const trick0card = trick0 ? trick0.card : null;

    if (!trick0card && isLeader && !this.princesInfiltrated) {
      const forcedSuit = ctx.trickFlags.forcedLeaderSuit || null;
      if (forcedSuit !== 'Príncipes') {
        const hasNonPrince = player.hand.some(c => c.suit !== 'Príncipes');
        if (hasNonPrince) {
          playable = playable.filter(c => c.suit !== 'Príncipes');
        }
      }
    }

    if (player === this.players[this.leaderIndex] && !trick0card && ctx.trickFlags.forcedLeaderSuit) {
      const suit = ctx.trickFlags.forcedLeaderSuit;
      const suitCards = playable.filter(c => c.suit === suit);
      if (suitCards.length) playable = suitCards;
    }

    if (trick0card) {
      const mustSuit = trick0card.suit;
      const ignore = ctx.trickFlags.ignoreFollowSuitForPlayer && ctx.trickFlags.ignoreFollowSuitForPlayer.has(player);
      if (!ignore) {
        if (playable.some(c => c.suit === mustSuit)) {
          playable = playable.filter(c => c.suit === mustSuit);
        }
      } else {
        playable = playable.filter(c => c.suit !== 'Príncipes' && !c.isFrog);
        if (playable.length === 0) playable = player.hand.slice();
      }
    }

    if (ctx.trickFlags.exigeMaiorQue5 && trick0card && player !== ctx.trickFlags.jogadoraErvilha) {
      const leadSuit = trick0card.suit;
      const hasLead = player.hand.some(c => c.suit === leadSuit);
      if (hasLead) {
        const leadGt5 = player.hand.filter(c => c.suit === leadSuit && c.rank > 5);
        if (leadGt5.length) {
          playable = playable.filter(c => c.suit === leadSuit && c.rank > 5);
        }
      }
    }

    if (ctx.trickFlags.parOuImpar && trick0card) {
      const parity = ctx.trickFlags.parity;
      const filtered = playable.filter(c => (c.rank % 2 === 0 ? 'PAR' : 'IMPAR') === parity);
      if (filtered.length) playable = filtered;
    }

    return playable;
  }

  computeOrder() {
    return Array.from({ length: this.numPlayers }, (_, i) => (this.leaderIndex + i) % this.numPlayers);
  }

  tryUsePrincess(player, moment, ctx) {
    if (!player.princess || player.powerUsed) return false;
    const princess = player.princess;
    if (!princess.canTrigger(this, player, moment, ctx)) return false;

    const doActivate = () => {
      const ok = princess.activate(this, player, {
        trickFlags: ctx.trickFlags,
        justPlayedCard: ctx.justPlayedCard,
        trick: ctx.trick,
        currentPlayer: ctx.currentPlayer,
        replaceLastPlayed: (newCard) => ctx.replaceLastPlayed(newCard)
      });
      if (ok) player.powerUsed = true;
      return ok;
    };

    if (player.isHuman) {
      this.requestChoice(player, `Ativar poder de ${princess.name}?`, [{ id: 's', label: 'Sim' }, { id: 'n', label: 'Não' }], (opt) => {
        if (opt.id === 's') doActivate();
      });
      return true;
    } else {
      if (this.difficulty === 1) {
        if (Math.random() < 0.3) return doActivate();
        return false;
      }
      if (princess.name === 'Cinderela') {
        if (player.hand.filter(c => c.rank <= 4).length >= 3) return doActivate();
      } else if (princess.name === 'Mulan') {
        const played = ctx.justPlayedCard;
        if (played) {
          const opt = player.hand.filter(c => c.suit === played.suit && c.rank < played.rank && !c.isFrog);
          if (opt.length) return doActivate();
        }
      } else if (princess.name === 'Pequena Sereia') {
        const leader = this.players[this.leaderIndex];
        const leaderSuits = new Set(leader.hand.map(c => c.suit));
        const options = SUITS.filter(s => s !== 'Príncipes' && !leaderSuits.has(s));
        if (options.length && Math.random() < 0.8) return doActivate();
      } else if (princess.name === 'Princesa da Ervilha') {
        if (player.hand.filter(c => c.rank > 5).length >= 2) return doActivate();
      } else if (princess.name === 'Rapunzel') {
        const leader = this.players[this.leaderIndex];
        if (leader.hand.some(c => c.suit === 'Príncipes') && !this.princesInfiltrated) return doActivate();
      } else if (princess.name === 'Alice') {
        if (ctx.trick && ctx.trick.length >= 2 && !ctx.trick.some(x => x.card.isFrog)) return doActivate();
      } else {
        if (Math.random() < 0.5) return doActivate();
      }
      return false;
    }
  }

  cardPoint(card) {
    if (card.suit === 'Príncipes') return 1;
    if (card.isFrog) return 5;
    return 0;
  }

  trickPoints(trick) {
    let pts = 0;
    for (const t of trick) { pts += this.cardPoint(t.card); }
    return pts;
  }

  _randChoice(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  isLastPlayOfTrick(ctx) {
    if (!ctx.engineTurn) return false;
    return (ctx.engineTurn.turnPass === ctx.engineTurn.passes - 1 && ctx.engineTurn.turnPos === ctx.order.length - 1);
  }

  evaluateMoveHeuristic(player, candidate, ctx) {
    const trickNow = ctx.trick.concat([{ player, card: candidate }]);
    const ptsInTrick = this.trickPoints(trickNow);
    if (this.isLastPlayOfTrick(ctx)) {
      const tmpCtx = { trick: trickNow, trickFlags: ctx.trickFlags };
      const winner = this.determineWinner(tmpCtx).winner;
      return (winner === player) ? (100 + ptsInTrick) : (0 + this.cardPoint(candidate) * 0.1);
    }
    const trick0 = (ctx.trick && ctx.trick.length > 0) ? ctx.trick[0] : null;
    const leaderSuit = trick0 ? trick0.card.suit : null;
    let risk = 0;
    if (leaderSuit && candidate.suit === leaderSuit) {
      const ranks = ctx.trick.filter(t => t.card.suit === leaderSuit).map(t => t.card.rank);
      const maxSoFar = ranks.length ? Math.max(...ranks) : 0;
      if (candidate.rank > maxSoFar) risk += 3;
      else risk += 1;
    } else {
      risk -= 1;
    }
    const ownPts = this.cardPoint(candidate);
    return (ptsInTrick * 2) + (ownPts * 3) + (risk * 2);
  }

  simulateMoveMonteCarlo(player, candidate, ctx, sims = 60) {
    const order = ctx.order.slice();
    const passes = ctx.trickFlags.doublePlay ? 2 : 1;
    const totalPlays = order.length * passes;
    const hands = this.players.map(p => p.hand.slice());
    const pIndex = this.players.indexOf(player);
    hands[pIndex] = hands[pIndex].filter(c => c.id !== candidate.id);
    const baseTrick = ctx.trick.slice();
    const startPos = ctx.engineTurn ? ctx.engineTurn.turnPos : (ctx.trick.length % order.length);
    const startPass = ctx.engineTurn ? ctx.engineTurn.turnPass : Math.floor(ctx.trick.length / order.length);
    let wins = 0, pts = 0;
    for (let s = 0; s < sims; s++) {
      const simHands = hands.map(h => h.slice());
      const simTrick = baseTrick.slice();
      simTrick.push({ player, card: candidate });
      let turnPos = startPos + 1;
      let turnPass = startPass;
      if (turnPos >= order.length) { turnPos = 0; turnPass++; }
      while (simTrick.length < totalPlays) {
        const idx = order[turnPos];
        const pl = this.players[idx];
        const playable = this.getPlayableCards(pl, { trick: simTrick, trickFlags: ctx.trickFlags, order });
        const pick = playable.length ? playable[Math.floor(Math.random() * playable.length)] : simHands[idx][0];
        simHands[idx] = simHands[idx].filter(c => c.id !== pick.id);
        simTrick.push({ player: pl, card: pick });
        turnPos++;
        if (turnPos >= order.length) { turnPos = 0; turnPass++; }
      }
      const tmpCtx = { trick: simTrick, trickFlags: ctx.trickFlags };
      const winner = this.determineWinner(tmpCtx).winner;
      const trickPts = this.trickPoints(simTrick);
      if (winner === player) {
        wins++;
        pts += trickPts;
      }
    }
    return { expPoints: pts / sims, winProb: wins / sims };
  }

  chooseCardBot(player, playable, ctx) {
    const level = (player.aiLevel || 'medium');
    let personality = (player.personality || 'conservative');
    if (personality === 'random') personality = this._randChoice(['conservative', 'aggressive', 'chaotic']);
    if (level === 'easy') {
      return this._randChoice(playable);
    }
    if (level === 'medium') {
      const scored = playable.map(c => ({ c, score: this.evaluateMoveHeuristic(player, c, ctx) }));
      scored.sort((a, b) => a.score - b.score);
      if (personality === 'conservative') {
        return scored[0].c;
      }
      if (personality === 'aggressive') {
        const ptsNow = this.trickPoints(ctx.trick);
        if (ptsNow <= 1) {
          const top = playable.slice().sort((a, b) => b.rank - a.rank);
          return top[0];
        }
        return scored[0].c;
      }
      const choices = [scored[0], scored[Math.floor(scored.length / 2)], scored[scored.length - 1]].filter(Boolean);
      return choices[Math.floor(Math.random() * choices.length)].c;
    }
    const heur = playable.map(c => ({ c, score: this.evaluateMoveHeuristic(player, c, ctx) })).sort((a, b) => a.score - b.score);
    const candidates = heur.slice(0, Math.min(3, heur.length)).map(x => x.c);
    let best = candidates[0];
    let bestVal = Infinity;
    for (const c of candidates) {
      const { expPoints, winProb } = this.simulateMoveMonteCarlo(player, c, ctx, 60);
      let val = expPoints;
      if (personality === 'aggressive') {
        const ptsNow = this.trickPoints(ctx.trick);
        val = expPoints - (ptsNow <= 1 ? winProb * 1.5 : winProb * 0.2);
      } else if (personality === 'chaotic') {
        val = expPoints + (Math.random() * 2 - 1);
      }
      if (val < bestVal) {
        bestVal = val;
        best = c;
      }
    }
    return best;
  }

  chooseCardToPlay(player, ctx) {
    const playable = this.getPlayableCards(player, ctx);
    if (player.isHuman) {
      this.requestChoice(player, `Sua vez: escolha uma carta para jogar`, playable, (card) => { /* a remoção ocorre no caller */ });
      return playable[0];
    } else {
      return this.chooseCardBot(player, playable, ctx);
    }
  }

  determineWinner(ctx) {
    const trick = ctx.trick;
    if (ctx.trickFlags.passaBuque) {
      return this.determineWinnerPassaBuque(trick);
    }
    const leaderSuit = trick[0].card.suit;
    if (ctx.trickFlags.decretoReal) {
      const cand = trick.filter(x => x.card.suit === 'Rainhas');
      if (cand.length) {
        cand.sort((a, b) => b.card.rank - a.card.rank);
        return { winner: cand[0].player, card: cand[0].card };
      }
    }
    if (ctx.trickFlags.macaEnvenenada) {
      const cand = trick.filter(x => x.card.suit !== leaderSuit);
      if (cand.length) {
        cand.sort((a, b) => b.card.rank - a.card.rank);
        return { winner: cand[0].player, card: cand[0].card };
      }
    }
    if (ctx.trickFlags.fadasCuringas) {
      const cand = trick.filter(x => x.card.suit === leaderSuit || x.card.suit === 'Fadas');
      if (cand.length) {
        cand.sort((a, b) => b.card.rank - a.card.rank);
        return { winner: cand[0].player, card: cand[0].card };
      }
    }
    let cand = trick.filter(x => x.card.suit === leaderSuit);
    if (!cand.length) {
      trick.sort((a, b) => b.card.rank - a.card.rank);
      return { winner: trick[0].player, card: trick[0].card };
    }
    const inverted = !!ctx.trickFlags.hierarchyInverted;
    const zeroCardId = ctx.trickFlags.zeroCardId || null;
    const value = (entry) => {
      if (zeroCardId && entry.card.id === zeroCardId) return 0;
      return entry.card.rank;
    };
    cand.sort((a, b) => {
      return inverted ? (value(a) - value(b)) : (value(b) - value(a));
    });
    return { winner: cand[0].player, card: cand[0].card };
  }

  determineWinnerPassaBuque(trick) {
    let currentSuit = trick[0].card.suit;
    let lastSuitCards = [];
    for (const entry of trick) {
      if (entry.card.suit === currentSuit) {
        lastSuitCards.push(entry);
      } else {
        currentSuit = entry.card.suit;
        lastSuitCards = [entry];
      }
    }
    const best = Math.max(...lastSuitCards.map(e => e.card.rank));
    const cands = lastSuitCards.filter(e => e.card.rank === best);
    if (cands.length === 1) return { winner: cands[0].player, card: cands[0].card };
    for (const entry of trick) {
      if (cands.some(c => c.player === entry.player && c.card.id === entry.card.id)) return { winner: entry.player, card: entry.card };
    }
    return { winner: cands[0].player, card: cands[0].card };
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
    this.roundCard.applyScoring(this, points);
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

  // ===== Fluxo turno a turno =====
  playNextTurn() {
    if (this.request) return;
    if (!this._trickCtx) {
      const lastTrick = this.players.every(p => p.hand.length === 1) && this.savedCards && this.savedCards.size > 0;
      if (lastTrick) {
        for (const [p, c] of this.savedCards.entries()) p.hand.push(c);
        this.savedCards = null;
        this.log('🔮 Última vaza: cartas guardadas voltaram para a mão.');
      }
      for (const p of this.players) {
        if (p.hand.length === 0 && p._halfHands && p._halfHands.phase === 1) {
          p.hand = p._halfHands.second.slice();
          p._halfHands.phase = 2;
        }
      }
      if (this.roundCard instanceof RCCabraCega) {
        const ready = this.players.every(p => p._halfHands && p._halfHands.phase === 2 && p._halfHands.passSecond);
        if (ready && !this._cabrapassed) {
          this._cabrapassed = true;
          const add = new Map(this.players.map(p => [p, []]));
          for (let i = 0; i < this.numPlayers; i++) {
            const p = this.players[i];
            const dest = this.players[(i + 1) % this.numPlayers];
            add.get(dest).push(...p.hand);
            p.hand = [];
          }
          for (const [p, cards] of add.entries()) p.hand.push(...cards);
          this.log('🙈 Cabra-Cega: segunda metade foi passada para a direita.');
        }
      }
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
        recomputeOrder: false,
        justWon: false,
        cancelTrickWin: false,
        postTrickSwap: null,
        currentPlayer: null,
      };
      for (const idx of ctx.order.slice()) {
        const p = this.players[idx];
        if (p.princess && !p.powerUsed) {
          const preList = ['Cinderela', 'Pequena Sereia', 'Pocahontas', 'Princesa da Ervilha', 'Princesa do Gelo', 'Rapunzel', 'Bela Adormecida', 'Sherazade'];
          if (preList.includes(p.princess.name)) {
            this.tryUsePrincess(p, 'pre', ctx);
            if (p.powerUsed && p.princess.name === 'Pocahontas') {
              ctx.order = this.computeOrder();
            }
            if (this.request) {
              this._pendingCtx = ctx;
              this._trickCtx = ctx;
              this._passes = 1;
              this._turnPass = 0;
              this._turnPos = 0;
              const leadSuit = (ctx.trick && ctx.trick.length > 0 && ctx.trick[0].card) ? ctx.trick[0].card.suit : null;
              this.lastTrickState = { trickPublic: this._lastTrickPublic.slice(), leadSuit: leadSuit, flags: ctx.trickFlags, round: this.round, leaderIndex: this.leaderIndex };
              return { awaiting: true };
            }
          }
        }
      }
      this.roundCard.onPreTrick(this, ctx);
      this._passes = ctx.trickFlags.doublePlay ? 2 : 1;
      this._turnPass = 0;
      this._turnPos = 0;
      this._trickCtx = ctx;
    }
    const ctx = this._trickCtx;
    const idx = ctx.order[this._turnPos];
    const p = this.players[idx];
    ctx.currentPlayer = p;
    ctx.engineTurn = { turnPass: this._turnPass, turnPos: this._turnPos, passes: this._passes };
    let forced = null;
    if (ctx.trickFlags.forcedCardByPlayer && ctx.trickFlags.forcedCardByPlayer.has(p)) {
      forced = ctx.trickFlags.forcedCardByPlayer.get(p);
      p.hand = p.hand.filter(c => c.id !== forced.id);
    }
    if (!forced && p.princess && !p.powerUsed) {
      const playList = ['Polegarzinha', 'Branca de Neve'];
      if (playList.includes(p.princess.name)) {
        this.tryUsePrincess(p, 'play', ctx);
        if (this.request) {
          this._pendingCtx = ctx;
          const leadSuit = (ctx.trick && ctx.trick.length > 0 && ctx.trick[0].card) ? ctx.trick[0].card.suit : null;
          this.lastTrickState = { trickPublic: this._lastTrickPublic.slice(), leadSuit: leadSuit, flags: ctx.trickFlags, round: this.round, leaderIndex: this.leaderIndex };
          return { awaiting: true };
        }
      }
    }
    const playable = this.getPlayableCards(p, ctx);
    const played = forced ? forced : (p.isHuman ? playable[0] : this.chooseCardBot(p, playable, ctx));
    if (!forced) {
      choiceFromHand(p, played.id);
    }
    ctx.trick.push({ player: p, card: played });
    if (ctx.trickFlags.snowWhitePlayer === p) { ctx.trickFlags.zeroCardId = played.id; }
    ctx.justPlayedCard = played;
    this._lastTrickPublic.push({ player: p.name, card: { suit: played.suit, rank: played.rank, id: played.id } });
    const leadSuit = (ctx.trick && ctx.trick.length > 0 && ctx.trick[0].card) ? ctx.trick[0].card.suit : null;
    this.lastTrickState = { trickPublic: this._lastTrickPublic.slice(), leadSuit: leadSuit, flags: ctx.trickFlags, round: this.round, leaderIndex: this.leaderIndex };
    this.roundCard.onDuringPlay(this, p, played, ctx);
    if (p.princess && !p.powerUsed && p.princess.name === 'Mulan') {
      this.tryUsePrincess(p, 'post', ctx);
    }
    if (this.request) {
      this._pendingCtx = ctx;
      return { awaiting: true };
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

  _finalizeCurrentTrick() {
    const ctx = this._trickCtx;
    const winnerInfo = this.determineWinner(ctx);
    const winner = winnerInfo.winner;
    ctx.justWon = true;
    if (winner.princess && !winner.powerUsed && winner.princess.name === 'Alice') {
      this.tryUsePrincess(winner, 'win', ctx);
      if (this.request) {
        this._pendingCtx = ctx;
        return { awaiting: true };
      }
    }
    this.roundCard.onPostTrick(this, winner, ctx);
    if (this.request) {
      this._pendingCtx = ctx;
      return { awaiting: true };
    }
    if (!ctx.cancelTrickWin) {
      for (const t of ctx.trick) {
        winner.tricksWon.push(t.card);
      }
    }
    for (const t of ctx.trick) {
      const p = t.player;
      if (p.princess && !p.powerUsed) {
        const postList = ['Princesa do Gelo', 'Rapunzel'];
        if (postList.includes(p.princess.name)) {
          this.tryUsePrincess(p, 'postTrick', ctx);
          if (this.request) {
            this._pendingCtx = ctx;
            return { awaiting: true };
          }
        }
      }
    }
    if (ctx.postTrickSwap) {
      const { winner, fromTrick, fromHand } = ctx.postTrickSwap;
      winner.tricksWon = winner.tricksWon.filter(c => c.id !== fromTrick.id);
      winner.hand = winner.hand.filter(c => c.id !== fromHand.id);
      winner.tricksWon.push(fromHand);
      winner.hand.push(fromTrick);
      this.log(`🧙 Pacto: ${winner.name} trocou ${fromTrick.label()} por ${fromHand.label()}.`);
    }
    this.leaderIndex = this.players.indexOf(winner);
    const winCard = winnerInfo.winnerCard;
    const leadSuit = (ctx.trick && ctx.trick.length > 0 && ctx.trick[0].card) ? ctx.trick[0].card.suit : null;
    this.lastTrickState = {
      trickPublic: this._lastTrickPublic.slice(),
      leadSuit: leadSuit,
      winnerName: winner.name,
      winnerCard: winCard ? { suit: winCard.suit, rank: winCard.rank, id: winCard.id } : null,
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
}