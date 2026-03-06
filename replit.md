# Rebel Princess (Princesa Rebelde) Card Game

## Overview
A browser-based card game in Portuguese, implementing the full rules from the official "Princesa Rebelde" game manual. Built with vanilla HTML/JS using ES modules, served through the existing Vite/Express infrastructure.

## Architecture
- **Frontend-only game logic** — No backend needed for gameplay
- **ES Modules** under `client/src/game/` imported via Vite
- **Entry point**: `client/index.html` loads `client/src/game/main.js`
- The existing Express/Vite server (`server/`) serves the HTML

## File Structure
```
client/
  index.html              - Main HTML shell with all CSS
  src/game/
    main.js               - Entry point (imports init from ui.js)
    constants.js           - Suits, icons, shuffle, escape utilities
    card.js                - Card class
    player.js              - Player class (human + AI)
    princesses.js          - All 12 princess powers
    roundcards.js          - All round card effects (a-t)
    game.js                - Core Game class (deck, tricks, scoring)
    ui.js                  - All DOM rendering and interaction
```

## Game Rules
- 3-4 players, 5 rounds per game
- Trick-taking: must follow suit if possible
- Scoring: Príncipe = 1pt, Sapo (Mascotes 8) = 5pts
- "Rebelde do Baile" (all princes + frog) = -10pts
- Each player has a princess with a unique power (usable once per round)
- Each round has a random round card that modifies rules

## Key Patterns
- Cards in `_lastTrickPublic` are plain objects `{suit, rank, id}`, NOT Card instances
- `playNextTurn()` accepts a `renderCallback` for re-rendering after human choice
- Round card hooks: `onStartRound()`, `onPreTrick()`, `onDuringPlay()`, `onPostTrick()`, `applyScoring()`
- `trickFlags` object carries per-trick state for princess/round card interactions

## AI System
- Three difficulty levels: easy, medium, hard
- Three personalities: conservative (🛡️ default safe), aggressive (⚔️ plays high, dumps danger), chaotic (🎭 35% random)
- `_botPowerChance(player, moment)` returns level+personality-dependent probability for power usage
- `_applyPersonality(player, pick, playable, ctx)` modifies card selection based on personality
- `_cardPointValue(card)` evaluates card danger (princes=1, frog=5/6, mascotes=1 on round 'f')
- `_wouldWinTrick(card, ctx)` predicts if playing a card would win the current trick
- `_trickPointTotal(ctx)` sums point value of cards already in the trick
- Hard AI: all round card awareness (h,d,k,j,f,l,s,t), strategic princess targets, suit-count leading
- Medium AI: all round card awareness (h,d,k,j,f,l,s,t), strategic princess targets (Pocahontas, Gelo, Sereia, Mulan, Bela Adormecida, Sherazade), smart card passing/gifting
- Easy AI: random choices with basic prince/frog avoidance
- Bot names: Luna, Estrela, Aurora, Iris, Flora (with personality icon in seat display)

## UX Improvements
- **Auto-sorted hand**: Cards sorted by suit (Rainhas → Fadas → Mascotes → Príncipes) then rank, with visual dividers between suit groups
- **Live scores on seats**: Each player seat shows real-time round propostas ("prop") and cumulative total ("total")
- **Score leader indicator**: Player with lowest round propostas gets 🥇 and green highlight on their seat
- **End-of-game screen**: Modal with trophy animation, ranking table (scores per round), Revanche and Nova Partida buttons
- **Activity feed**: Persistent panel showing last 5 bot actions with fading opacity; power uses highlighted in purple
- **Power pause**: Game pauses when a bot uses a princess power, shows "Entendi" button to resume — prevents missing important events
- **Mobile-optimized**: 3 breakpoints (700px, 400px, short screens), touch-friendly buttons (36-44px targets), safe-area-inset support, hover→active states, horizontal card scrolling with thin scrollbar
- **Smart tooltips**: Top seats show tooltip below, side seats align to prevent clipping
- `getLiveRoundPoints(player)` — raw card-based score for mid-round display
- `sortHand(hand)` in ui.js — sorts by SUIT_ORDER then rank
- `tricksWonGrouped` on Player — stores cards per-trick for Fada Solteira scoring
- `activityFeed[]` — stores last 8 events, rendered as persistent feed panel
- `powerPauseActive` — flag that halts bot progression until player clicks "Entendi"

## Round Cards (Complete: a-t, 20 cards)
All round cards implemented: a, b, c, d, e, f, g, h, i, j, k, l, m, n, o, p, q, r, s, t
- **n (Noite Encantada)**: All tricks masked (cards face down)
- **r (Resgate da Torre)**: Winner gives a previously won card to another player
- **p (Fada Solteira)**: Fixed — Fadas score +2 each in tricks without Príncipes (uses tricksWonGrouped)

## Running
- Workflow "Start application" runs `npm run dev`
- Vite serves `client/index.html` as the entry point
