import { SUIT_ICONS, FROG_SUIT, FROG_RANK } from './constants.js';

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

export function choiceFromHand(player, cardId) {
    const idx = player.hand.findIndex(c => c.id === cardId);
    if (idx < 0) return null;
    return player.hand.splice(idx, 1)[0];
}
