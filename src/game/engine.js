// engine.js
// The complete rules of 502 as pure functions.
//
// The whole game lives in ONE plain state object. Every move is an "action"
// passed to gameReducer(state, action), which returns a NEW state object
// (the old one is never changed). React's useReducer drives the UI with it,
// and the bots use the same functions, so humans and bots follow identical rules.
//
// Actions:
//   { type: 'PLAY', playerId, cardId, chosenSuit? }  play a card (chosenSuit for Jacks)
//   { type: 'DRAW', playerId }                        draw 1 card, or accept a pending penalty
//   { type: 'NEXT_ROUND' }                            deal the next round after scoring
//   { type: 'NEW_GAME', players }                     restart with a fresh game

// HOW TO READ THIS FILE (viva summary)
// 1. createGame()   builds the first state object.
// 2. gameReducer()  (at the bottom) receives every action and picks a function.
// 3. playCard() / drawOrAccept() apply one move and return a NEW state.
// 4. endRound()     scores the round and decides eliminations and the winner.
// No React, no screen code here. That is why it can be tested from Node.
import {
  makeDeck,
  shuffle,
  handPoints,
  cardLabel,
  isNeutralStart,
  isSevenOfHearts,
  isAceOfSpades,
  isJack,
  SUIT_NAME,
  SUIT_SYMBOL,
} from './cards';

// All rule numbers in one place. Change them here to change the game.
export const TARGET_SCORE = 502;
export const HAND_SIZE = 7;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/* ------------------------------------------------------------------ helpers */

// The LAST item of the discard array is the card on top of the pile.
export const topCard = (state) => state.discard[state.discard.length - 1];
// state.turn is an index (0, 1, 2...) into the players array.
export const currentPlayer = (state) => state.players[state.turn];
export const activePlayers = (state) => state.players.filter((p) => !p.eliminated);

// Index of the next player still in the game, moving in one fixed direction.
export function nextActiveIndex(players, fromIndex) {
  // % (modulo) wraps around the table: with 4 players, seat 3 + 1 = 4, and 4 % 4 = seat 0.
  // Eliminated players are stepped over.
  for (let step = 1; step <= players.length; step++) {
    const i = (fromIndex + step) % players.length;
    if (!players[i].eliminated) return i;
  }
  return fromIndex;
}

// Adds one message to the move list shown on the table.
// seq is a counter that only goes up, so every message has a unique id (used as a React key).
// slice(0, 40) keeps only the newest 40 messages.
function addLog(state, text, kind = 'info') {
  const seq = state.seq + 1;
  return { ...state, seq, log: [{ id: seq, text, kind }, ...state.log].slice(0, 40) };
}

// An illegal move returns the SAME game plus an error message. Nothing else changes,
// so a wrong tap can never damage the game.
function withError(state, message) {
  return { ...state, seq: state.seq + 1, error: { message, nonce: state.seq + 1 } };
}

// Draw n cards for one player. If the draw pile runs out, every discard except
// the top card is shuffled into a new draw pile. If there are still not enough
// cards, the player simply gets as many as exist.
function drawCards(state, playerIndex, n) {
  // Copy first, then change the copies. The old state stays untouched (immutability).
  let deck = [...state.deck];
  let discard = [...state.discard];
  let reshuffled = false;
  const drawn = [];
  // Take one card at a time, so the reshuffle can happen in the middle of a penalty.
  for (let k = 0; k < n; k++) {
    // RULE: pile empty -> keep the top card, shuffle all the other discards into a new pile.
    if (deck.length === 0 && discard.length > 1) {
      const top = discard[discard.length - 1];
      deck = shuffle(discard.slice(0, -1));
      discard = [top];
      reshuffled = true;
    }
    // Still nothing to draw (all cards are in hands): stop early instead of crashing.
    if (deck.length === 0) break;
    // shift() removes and returns the FIRST card of the deck (the top of the draw pile).
    drawn.push(deck.shift());
  }
  const players = state.players.map((p, i) =>
    // Only the drawing player gets a new object; everyone else is reused as is.
    i === playerIndex ? { ...p, hand: [...p.hand, ...drawn] } : p
  );
  let next = { ...state, players, deck, discard };
  if (reshuffled) next = addLog(next, 'Draw pile ran out – discards reshuffled.', 'system');
  return { state: next, drawn };
}

/* ------------------------------------------------------------- game setup */

// players: [{ name, isHuman, avatar? }] in seating order (2–6 of them).
export function createGame(playerConfigs) {
  // Guard clauses: refuse impossible games straight away with a clear error.
  if (!Array.isArray(playerConfigs) || playerConfigs.length < MIN_PLAYERS) {
    throw new Error(`502 needs at least ${MIN_PLAYERS} players`);
  }
  if (playerConfigs.length > MAX_PLAYERS) {
    throw new Error(`502 allows at most ${MAX_PLAYERS} players`);
  }
  // Turn the setup data (name, isHuman, avatar) into full player objects.
  const players = playerConfigs.map((p, i) => ({
    // Unique id per seat: p0, p1, p2...
    id: `p${i}`,
    // ?. = do not crash if name is missing.  || = use the default if the name is empty.
    name: p.name?.trim() || `Player ${i + 1}`,
    // !! turns any value into a real true / false.
    isHuman: !!p.isHuman,
    avatar: p.avatar ?? null,
    hand: [],
    score: 0,
    eliminated: false,
    eliminatedInRound: null,
  }));
  // THE STATE OBJECT: everything about the game lives in here.
  const base = {
    players,
    // deck = draw pile, discard = played cards (last one is on top)
    deck: [],
    discard: [],
    // declaredSuit = suit named by a Jack; pending = penalty waiting for the current player
    declaredSuit: null,
    pending: null,
    turn: 0,
    // phase is one of: 'playing' -> 'roundOver' -> (next round) ... -> 'gameOver'
    phase: 'playing',
    round: 0,
    rounds: [],
    roundResult: null,
    winnerId: null,
    log: [],
    lastPlay: null,
    error: null,
    seq: 0,
    startedAt: Date.now(),
    finishedAt: null,
  };
  // In the very first round the first player at the table starts.
  return startRound(base, players[0].id);
}

// Shuffle, deal 7 cards to everyone still in, and turn up a neutral start card.
export function startRound(state, starterId) {
  // A fresh, shuffled 52-card deck every round.
  let deck = shuffle(makeDeck());
  const players = state.players.map((p) => {
    // Players who are out get no cards.
    if (p.eliminated) return { ...p, hand: [] };
    // Give this player the first 7 cards, then remove those 7 from the deck.
    const hand = deck.slice(0, HAND_SIZE);
    deck = deck.slice(HAND_SIZE);
    return { ...p, hand };
  });

  // If the start card is a 2, Jack, Ace or 7♥ it goes to the bottom of the
  // deck and another card is turned up.
  // Turn up the first card of the discard pile.
  let start = deck.shift();
  // The tries counter is a safety limit so this loop can never run forever.
  for (let tries = 0; !isNeutralStart(start) && tries < deck.length + 1; tries++) {
    deck.push(start);
    start = deck.shift();
  }

  // findIndex returns -1 when nobody matches. Then we use the first active player.
  let starter = players.findIndex((p) => p.id === starterId && !p.eliminated);
  if (starter === -1) starter = nextActiveIndex(players, -1);

  // Build the new round: scores are kept (inside players), everything else is reset.
  const round = state.round + 1;
  let next = {
    ...state,
    players,
    deck,
    discard: [start],
    declaredSuit: null,
    pending: null,
    turn: starter,
    phase: 'playing',
    round,
    roundResult: null,
    lastPlay: null,
    error: null,
  };
  next = addLog(next, `Round ${round} – start card ${cardLabel(start)}. ${players[starter].name} goes first.`, 'system');
  return next;
}

/* ----------------------------------------------------------- move checks */

// Is this card a legal play right now (for whoever's turn it is)?
export function canPlayCard(state, card) {
  // Nothing can be played while a pop-up (round over / game over) is showing.
  if (state.phase !== 'playing') return false;
  const top = topCard(state);

  // Penalties come first: only the matching card type may answer.
  if (state.pending) {
    // Each line returns at once, so nothing below runs while a penalty is waiting.
    if (state.pending.type === 'draw2') return card.rank === '2';
    if (state.pending.type === 'ace') return card.rank === 'A';
    if (state.pending.type === 'skip') return card.rank === '8';
  }

  // Jacks and the 7♥ are wild and can be played on anything.
  if (isJack(card) || isSevenOfHearts(card)) return true;

  // After a Jack, the named suit must be followed.
  if (state.declaredSuit) return card.suit === state.declaredSuit;

  // The normal rule: same suit OR same value.
  return card.suit === top.suit || card.rank === top.rank;
}

// All playable cards of one player. Bots use this to choose a move.
// Returns an empty list when it is not that player's turn.
export function legalCards(state, playerIndex = state.turn) {
  const p = state.players[playerIndex];
  if (!p || playerIndex !== state.turn) return [];
  return p.hand.filter((c) => canPlayCard(state, c));
}

// Text for the "no play" button: what happens if the current player doesn't play.
export function drawActionLabel(state) {
  // Same idea as the rules: no penalty, a skip, or a number of cards to take.
  const pending = state.pending;
  if (!pending) return 'Draw a card';
  if (pending.type === 'skip') return 'Accept skip';
  return `Take ${pending.amount} cards`;
}

/* ---------------------------------------------------------------- actions */

// PLAY a card. Steps: check -> move the card -> apply its effect -> next turn or end of round.
// { playerId, cardId, chosenSuit } pulls those fields out of the action (destructuring).
function playCard(state, { playerId, cardId, chosenSuit }) {
  // ---- 1. CHECKS: any failure returns an error and changes nothing
  if (state.phase !== 'playing') return withError(state, 'The round is not in progress.');
  const turn = state.turn;
  const player = state.players[turn];
  if (player.id !== playerId) return withError(state, "It's not your turn.");

  // find() returns the card object, or undefined if it is not in the hand.
  const card = player.hand.find((c) => c.id === cardId);
  if (!card) return withError(state, 'That card is not in your hand.');

  if (!canPlayCard(state, card)) {
    // Pick the message that explains exactly why the move is not allowed.
    if (state.pending?.type === 'draw2') return withError(state, 'A draw-2 is pending: answer with a 2 or take the cards.');
    if (state.pending?.type === 'ace') return withError(state, 'Ace of Spades penalty: answer with an Ace or take 5.');
    if (state.pending?.type === 'skip') return withError(state, "You're skipped: answer with an 8 or accept.");
    if (state.declaredSuit) return withError(state, `You must follow ${SUIT_NAME[state.declaredSuit]} (or play a Jack / 7♥).`);
    return withError(state, `${cardLabel(card)} doesn't match ${cardLabel(topCard(state))}.`);
  }
  // A Jack must come with a valid suit letter. SUIT_NAME[undefined] is undefined -> error.
  if (isJack(card) && !SUIT_NAME[chosenSuit]) return withError(state, 'Choose a suit for your Jack.');

  // ---- 2. MOVE THE CARD: hand without it, discard pile with it on top
  const hand = player.hand.filter((c) => c.id !== cardId);
  let players = state.players.map((p, i) => (i === turn ? { ...p, hand } : p));
  let next = {
    ...state,
    players,
    discard: [...state.discard, card],
    error: null,
    // Remembers the latest move.
    lastPlay: { playerId, cardId, nonce: state.seq + 1 },
  };

  // 7♥: the round ends immediately and this player wins it.
  if (isSevenOfHearts(card)) {
    next = addLog(next, `${player.name} plays 7♥ and wins the round!`, 'win');
    return endRound(next, turn, 'seven');
  }

  // Work out the new penalty / suit state created by this card.
  // ---- 3. EFFECT: start with "no effect", then change it for special cards
  // A normal card leaves both as null, which also clears an old named suit.
  let pending = null;
  let declaredSuit = null;
  let text = `${player.name} plays ${cardLabel(card)}`;
  // STACKING: if a draw-2 was already waiting, add to it (2, 4, 6, 8); otherwise start at 2.
  if (card.rank === '2') {
    const amount = (state.pending?.type === 'draw2' ? state.pending.amount : 0) + 2;
    pending = { type: 'draw2', amount };
    text += ` – next player owes ${amount}`;
  } else if (isAceOfSpades(card) || (card.rank === 'A' && state.pending?.type === 'ace')) {
    // A♠ starts a 5-card penalty; any other Ace can only pass it on (it never grows).
    pending = { type: 'ace', amount: 5 };
    text += state.pending?.type === 'ace' ? ' – passes the 5 cards on' : ' – next player owes 5';
  } else if (card.rank === '8') {
    pending = { type: 'skip' };
    text += ' – next player is skipped';
  } else if (isJack(card)) {
    // The next player must follow this suit (see canPlayCard).
    declaredSuit = chosenSuit;
    text += ` and names ${SUIT_SYMBOL[chosenSuit]} ${SUIT_NAME[chosenSuit]}`;
  }
  // Save the effect into the new state and write the move in the log.
  next = addLog({ ...next, pending, declaredSuit }, text, card.rank === 'J' || pending ? 'special' : 'play');

  // ---- 4. NEXT TURN or END OF ROUND
  const nextIndex = nextActiveIndex(players, turn);

  // Played the last card: the round ends. If that last card created a draw
  // penalty, the next player must take it with no chance to answer.
  if (hand.length === 0) {
    if (pending && pending.type !== 'skip') {
      // The drawn cards go into the victim's hand BEFORE scoring, so they count against them.
      const victim = next.players[nextIndex];
      next = drawCards(next, nextIndex, pending.amount).state;
      next = addLog(next, `${victim.name} must draw ${pending.amount} – no answer allowed.`, 'penalty');
    }
    next = addLog({ ...next, pending: null }, `${player.name} is out of cards!`, 'win');
    return endRound(next, turn, 'out');
  }

  return { ...next, turn: nextIndex };
}

// DRAW button. One action, three meanings, depending on state.pending:
//   skip pending    -> lose the turn, draw nothing
//   penalty pending -> draw all the penalty cards
//   nothing pending -> draw one card
function drawOrAccept(state, { playerId }) {
  if (state.phase !== 'playing') return withError(state, 'The round is not in progress.');
  const turn = state.turn;
  const player = state.players[turn];
  if (player.id !== playerId) return withError(state, "It's not your turn.");

  const nextIndex = nextActiveIndex(state.players, turn);
  const pending = state.pending;
  let next = { ...state, error: null };

  if (pending?.type === 'skip') {
    // Skipped: lose the turn but don't draw.
    next = addLog({ ...next, pending: null }, `${player.name} is skipped.`, 'penalty');
    return { ...next, turn: nextIndex };
  }

  if (pending) {
    // Accept a stacked 2-penalty or the Ace of Spades penalty.
    // pending.amount is 2, 4, 6... for twos, or 5 for the Ace of Spades.
    const res = drawCards(next, turn, pending.amount);
    next = addLog({ ...res.state, pending: null }, `${player.name} draws ${res.drawn.length} penalty cards.`, 'penalty');
    return { ...next, turn: nextIndex };
  }

  // Normal draw: one card, and the turn ends immediately.
  // The drawn card cannot be played now, because the turn moves on straight away.
  const res = drawCards(next, turn, 1);
  next = res.state;
  next = addLog(next, res.drawn.length ? `${player.name} draws a card.` : `${player.name} can't draw – the pile is empty.`, 'draw');
  return { ...next, turn: nextIndex };
}

/* ------------------------------------------------------- scoring / ending */

// Called when someone goes out ('out') or plays the 7♥ ('seven').
// Order: add points -> tie-break -> eliminations -> build the summary -> set the phase.
function endRound(state, winnerIndex, reason) {
  const winner = state.players[winnerIndex];

  // Everyone adds up the cards left in their hand.
  let players = state.players.map((p) => {
    if (p.eliminated) return p;
    // An empty hand is 0 points, so a player who went out scores nothing.
    const points = handPoints(p.hand);
    return { ...p, lastRoundPoints: points, score: p.score + points };
  });

  // Check the tie-break first: did EVERY remaining player reach 502?
  const active = players.filter((p) => !p.eliminated);
  const everyoneOver = active.every((p) => p.score >= TARGET_SCORE);
  // Players still below 502 after this round.
  const under = active.filter((p) => p.score < TARGET_SCORE);

  let winnerId = null;
  if (under.length === 1) {
    // Only one player is still under 502: that player wins the GAME at once.
    // This comes before immunity, so a round winner above 502 cannot keep the game going.
    winnerId = under[0].id;
    players = players.map((p) =>
      !p.eliminated && p.id !== winnerId ? { ...p, eliminated: true, eliminatedInRound: state.round } : p
    );
  } else if (everyoneOver) {
    // Tie-break: everybody crossed 502 together → lowest total wins.
    // Sort a copy by score, lowest first, and take the first one.
    const best = [...active].sort((a, b) => a.score - b.score)[0];
    winnerId = best.id;
    players = players.map((p) =>
      !p.eliminated && p.id !== best.id ? { ...p, eliminated: true, eliminatedInRound: state.round } : p
    );
  } else {
    // Two or more players are still under 502, so the game goes on.
    // 502 or more is out – except the round winner, who is safe this round.
    players = players.map((p) =>
      !p.eliminated && p.id !== winner.id && p.score >= TARGET_SCORE
        // p.id !== winner.id above is the round winner's immunity.
        ? { ...p, eliminated: true, eliminatedInRound: state.round }
        : p
    );
  }

  // Data for the round summary pop-up: each player's leftover cards, points and total.
  const roundResult = {
    round: state.round,
    winnerId: winner.id,
    reason, // 'out' | 'seven'
    rows: state.players
      .filter((p) => !p.eliminated)
      .map((p) => {
        // "p" is the player before scoring (has the hand); "after" has the new totals.
        const after = players.find((x) => x.id === p.id);
        return {
          id: p.id,
          name: p.name,
          hand: p.hand,
          points: after.lastRoundPoints ?? 0,
          total: after.score,
          eliminated: after.eliminated,
        };
      }),
  };

  let next = {
    ...state,
    players,
    pending: null,
    declaredSuit: null,
    roundResult,
    // Keep every round's result (spread = old list plus the new item).
    rounds: [...state.rounds, roundResult],
  };

  const out = roundResult.rows.filter((r) => r.eliminated).map((r) => r.name);
  if (out.length) next = addLog(next, `${out.join(', ')} reached ${TARGET_SCORE} and ${out.length > 1 ? 'are' : 'is'} eliminated.`, 'penalty');

  // A winner means the game is finished; otherwise show the round summary.
  if (winnerId) {
    const champ = players.find((p) => p.id === winnerId);
    next = addLog(next, `${champ.name} wins the game!`, 'win');
    return { ...next, phase: 'gameOver', winnerId, finishedAt: Date.now() };
  }
  return { ...next, phase: 'roundOver' };
}

/* ---------------------------------------------------------------- reducer */

// THE REDUCER: the single entry point for every change to the game.
// (state, action) => new state. React calls it through dispatch(); tests call it directly.
export function gameReducer(state, action) {
  switch (action.type) {
    case 'PLAY':
      return playCard(state, action);
    case 'DRAW':
      return drawOrAccept(state, action);
    case 'NEXT_ROUND':
      // Ignore double taps on "Deal next round".
      if (state.phase !== 'roundOver') return state;
      // The last round's winner starts the next round.
      return startRound(state, state.roundResult.winnerId);
    case 'NEW_GAME':
      return createGame(action.players);
    case 'CLEAR_ERROR':
      return state.error ? { ...state, error: null } : state;
    // Unknown action: return the same state, so nothing happens.
    default:
      return state;
  }
}
