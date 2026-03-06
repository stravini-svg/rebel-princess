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

export function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
