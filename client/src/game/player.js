export class Player {
    constructor(name, isHuman = false, aiLevel = "medium", personality = "conservative") {
        this.aiLevel = aiLevel;
        this.personality = personality;
        this.name = name;
        this.isHuman = isHuman;
        this.hand = [];
        this.tricksWon = [];
        this.tricksWonGrouped = [];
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
        this.tricksWonGrouped = [];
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
