# 502 Showdown 🃏

A mobile version of **502**, a shedding card game: empty your hand first, stay under 502 points and be the last player left. Built with React Native and Expo.

**Course:** Software for Mobile Devices, semester project

| Team member | Roll number |
|---|---|
| Muhammad Hashir | 23i-3047 |
| Hussnain Haider | 23i-0695 |

## Screenshots

| Home | Setup | Game table |
|:---:|:---:|:---:|
| <img src="screenshots/01-home.png" width="220" alt="Home screen"> | <img src="screenshots/04-setup.png" width="220" alt="Setup screen"> | <img src="screenshots/05-game-table.png" width="220" alt="Game table"> |
| **Penalty** | **Choosing a suit** | **Round summary** |
| <img src="screenshots/07-penalty.png" width="220" alt="Ace of Spades penalty"> | <img src="screenshots/08-suit-picker.png" width="220" alt="Suit picker"> | <img src="screenshots/09-round-summary.png" width="220" alt="Round summary"> |
| **Game over** | **Score history** | **Resume** |
| <img src="screenshots/11-game-over.png" width="220" alt="Game over"> | <img src="screenshots/12-history.png" width="220" alt="Score history"> | <img src="screenshots/15-resume.png" width="220" alt="Home screen with Resume game"> |

A finished game stored in Firestore:

<img src="screenshots/14-firestore-result.jpg" width="640" alt="Saved game in Firebase Firestore">

🎥 **Gameplay recording:** [recording/gameplay.mp4](recording/gameplay.mp4) (a full game, recorded before Resume was added)

## Features

- Complete 502 rules, scoring, eliminations and win conditions
- 2 to 6 players: computer opponents, or friends sharing one phone (pass-and-play with hidden cards)
- Two computer levels: **Relaxed** (random) and **Sharp** (uses strategy)
- Restart, Play again, and **Resume** for a game left in the middle
- Illegal moves are refused with a message, a card shake and a vibration
- If you are eliminated, watch the others or skip to the result
- Score history in Firebase, with a copy on the phone for offline use
- Own interface design, animated with Reanimated, sized to fit different screens

## Technologies

| Technology | Used for |
|---|---|
| React Native 0.88, Expo SDK 58 | The app |
| Expo Router | Screens and navigation |
| React hooks (`useReducer`, `useEffect`, ...) | State management |
| React Native Reanimated | Animations |
| Firebase Cloud Firestore | Score history in the cloud |
| AsyncStorage | Saved game, offline history, player name |
| Expo Haptics, Linear Gradient | Vibration, table background |

## How to run

You need [Node.js](https://nodejs.org) and the **Expo Go** app (a version that supports SDK 58).

```bash
git clone https://github.com/muhammad-hashir-19/502-showdown.git
cd 502-showdown
npm install
npx expo start
```

Then scan the QR code with Expo Go (phone and computer on the same Wi-Fi), or press `w` for web. If the phone cannot connect, use `npx expo start --tunnel`.

### Firebase setup (optional)

The keys are not in this repository. Without them the app works and keeps history on the device only.

1. In the [Firebase console](https://console.firebase.google.com), create a project and a **Firestore Database**.
2. Add a **Web app** in Project settings and copy its config values.
3. Copy `.env.example` to `.env`, fill in the values and restart `npx expo start`.
4. Set these Firestore rules:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /games/{gameId} {
      allow read, write: if true;
    }
  }
}
```

These rules are open because the app has no login. They are meant for a class demo, not a public release.

## Game rules

Everyone gets 7 cards. On your turn, **play** a card that matches the top card's suit or value, or **draw** one card and end your turn.

| Card | Effect | How to answer |
|---|---|---|
| Jack | Wild: name the next suit | Follow the suit, play a Jack or 7♥, or draw |
| 7♥ | Wild: ends the round, and you win it | Cannot be answered |
| 2 | Next player draws 2 | Play a 2: it stacks (2, 4, 6, ...) and passes on |
| A♠ | Next player draws 5 | Play any Ace: it passes on and stays at 5 |
| 8 | Next player is skipped | Play an 8: the skip passes on |

- A Jack or 7♥ cannot cancel a waiting penalty.
- If you go out on a 2 or A♠, the next player still draws.
- If the draw pile runs out, the discards are reshuffled, except the top card.

**Points for cards left in hand**

| Cards | Points each |
|---|---|
| 7♥, A♠ | 100 |
| 2, 8, Jack | 30 |
| Other Aces | 20 |
| 10, Queen, King | 10 |
| 3, 4, 5, 6, 9, other 7s | 5 |

**Winning the game**

- A player on **502 or more** after a round is eliminated. The round's winner is safe for that round.
- If **only one player is still under 502**, that player wins at once.
- If **everyone left** reaches 502 in the same round, the lowest total wins.

## Project structure

```
src/
├── app/                  Screens (each file is a route)
│   ├── _layout.js        Stack navigator shared by all screens
│   ├── index.js          Home
│   ├── setup.js          Names, players and difficulty
│   ├── game.js           Game table
│   ├── history.js        Score history
│   └── rules.js          How to play
├── components/           Card, seats, buttons, score bar, pop-ups
├── game/                 Game logic, no UI code
│   ├── cards.js          Deck, shuffle and card points
│   ├── engine.js         All rules: gameReducer(state, action)
│   └── bot.js            Computer players
├── services/
│   ├── firebase.js       Firestore connection
│   ├── history.js        Save, load and clear finished games
│   └── savedGame.js      Unfinished game, for Resume
└── theme.js              Colours, sizes and names
scripts/test-engine.mjs   Rule tests
```

## How it works

The whole game is one plain object. Every move, by a person or a bot, is an action sent to one pure function that checks the rules and returns a new state:

```
tap or bot → dispatch(action) → gameReducer → new state → screen re-renders
```

- **Navigation:** Expo Router. Setup sends the players to the game screen as JSON route params.
- **Bots:** a timer in `game.js` asks `chooseBotAction` for a move and dispatches it, so bots follow the same rules as people.
- **Resume:** the state object is saved on the device after every move.
- **History:** a finished game is saved on the device first, then uploaded. Games finished offline are uploaded later.

## Tests

```bash
npm run test:engine
npm run lint
```

`test:engine` plays 1,500 games between bots, checks that all 52 cards are always accounted for, and tests the special cards and elimination rules.

## Credits

Game rules follow the original [502 game on SuitSaga Arena](https://502-game.vercel.app/). The interface is a separate design, not a copy of that site.
