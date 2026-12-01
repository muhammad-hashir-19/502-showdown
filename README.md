# 502 Showdown

A mobile version of the **502** shedding card game, built with React Native + Expo (SDK 58).
Play against 1–5 computer opponents, or pass one phone between friends.

## Run it

```bash
npm install
npx expo start        # scan the QR code with Expo Go, or press "a" / "w"
npm run test:engine   # rule tests (no phone needed)
npm run lint
```

## Firebase score history (bonus)

1. Create a project at console.firebase.google.com → **Build → Firestore Database → Create database** (start in *test mode*).
2. **Project settings → Your apps → Web app (`</>`)** → copy the config values.
3. Copy `.env.example` to `.env` and fill them in, then restart `npx expo start`.

Each finished game is written to the Firestore collection `games` (plus a copy on the device).
Without a `.env`, history is saved on the device only, and the History screen says so.

## How the game works (rules implemented)

- 52 cards, 2–6 players, 7 cards each. The start card is never a 2, Jack, Ace or 7♥.
- On your turn, **play** a card matching the top card's suit or value, **or draw one** (your turn ends).
- **Jack**: wild, you name the next suit. **7♥**: wild, ends the round and you win it.
- **2**: next player draws 2 (stacks 2, 4, 6…). **A♠**: next player draws 5 (pass on with any Ace).
  **8**: skips the next player (pass on with an 8). Penalties must be answered or accepted;
  a Jack or 7♥ can't cancel them.
- Going out on a 2 / A♠: the next player still draws, with no answer.
- Scoring: 7♥ and A♠ = 100, 2 / 8 / J = 30, other Aces = 20, 10 / Q / K = 10, the rest = 5.
- 502 or more is eliminated, except the round winner (safe that round). The last player standing wins;
  if only one player is still under 502 they win at once, and if everyone left crosses 502 together, the lowest total wins.

## Project files

| File | Purpose |
|---|---|
| `src/game/cards.js` | Deck, shuffle, card points, helpers |
| `src/game/engine.js` | **All rules.** Pure `gameReducer(state, action)` → new state. Validates every move |
| `src/game/bot.js` | Computer players ("Relaxed" = random, "Sharp" = strategy) |
| `src/app/_layout.js` | Expo Router stack navigator + theme |
| `src/app/index.js` | Home screen |
| `src/app/setup.js` | Name, players (CPU / Person), difficulty |
| `src/app/game.js` | The table: `useReducer` state, bot timers, pass-and-play, pop-ups, saving results |
| `src/app/history.js` | Past games from Firestore / the device |
| `src/app/rules.js` | How-to-play screen |
| `src/components/*` | Card, buttons, seats, score bar, modal sheet, suit picker, round summary, confirm dialog |
| `src/services/firebase.js` | Firebase / Firestore setup from `.env` |
| `src/services/history.js` | Save / load / clear game records (Firestore + AsyncStorage) |
| `src/services/savedGame.js` | Saves the unfinished game after every move, for Resume |
| `src/theme.js` | Colours, sizes, avatars |
| `scripts/test-engine.mjs` | Simulates 1500 games and checks each special rule |

Animations use **react-native-reanimated** (card lift/shake, discard zoom, hand reflow, pulsing turn ring, animated score bars, modal entrances).
