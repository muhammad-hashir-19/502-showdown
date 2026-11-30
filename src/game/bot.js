// bot.js
// Computer opponents. A bot looks at the same game state a human sees for its
// own seat (its hand, the top card, opponents' card COUNTS – never their cards)
// and returns an action for the engine. Two levels:
//   easy   – plays a random legal card, sometimes draws on purpose
//   smart  – uses the strategy ideas below

import { legalCards, nextActiveIndex } from './engine';
import { cardPoints, handPoints, isSevenOfHearts, isAceOfSpades, isJack, SUITS } from './cards';

// Random item from an array.
const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Suit the bot holds the most of (ignoring Jacks, which are wild anyway).
function bestSuitFor(hand) {
  // Give each suit a weight: the points of its cards plus 10 for each card.
  const counts = { S: 0, H: 0, D: 0, C: 0 };
  hand.forEach((c) => {
    if (!isJack(c)) counts[c.suit] += cardPoints(c) + 10;
  });
  // Keep whichever suit has the highest weight.
  return SUITS.reduce((best, s) => (counts[s] > counts[best] ? s : best), 'S');
}

// Builds the PLAY action. A Jack also gets a suit, chosen from the cards left after it.
function play(player, card) {
  const action = { type: 'PLAY', playerId: player.id, cardId: card.id };
  if (isJack(card)) action.chosenSuit = bestSuitFor(player.hand.filter((c) => c.id !== card.id));
  return action;
}

// THE BOT'S BRAIN: looks at the state and returns ONE action (PLAY or DRAW).
// It does not change the state. The screen dispatches the returned action,
// so bots follow exactly the same rules as humans.
export function chooseBotAction(state, difficulty = 'smart') {
  const me = state.players[state.turn];
  const options = legalCards(state);
  const draw = { type: 'DRAW', playerId: me.id };

  // No legal card: draw (or accept the penalty).
  if (options.length === 0) return draw;

  // Under a penalty, answering it (passing it on) is almost always right.
  if (state.pending) {
    // Relaxed bots give up 30% of the time instead of answering.
    if (difficulty === 'easy' && Math.random() < 0.3) return draw;
    return play(me, pickRandom(options));
  }

  if (difficulty === 'easy') {
    // Relaxed bots draw on purpose 15% of the time, otherwise play a random legal card.
    if (Math.random() < 0.15) return draw;
    return play(me, pickRandom(options));
  }

  // ---- smart strategy ----
  // From here on: the "Sharp" bot. It may use card COUNTS of others, never their cards.
  const nextPlayer = state.players[nextActiveIndex(state.players, state.turn)];
  // Smallest hand among the other active players = how close someone is to going out.
  const minOpponentCards = Math.min(
    ...state.players.filter((p) => !p.eliminated && p.id !== me.id).map((p) => p.hand.length)
  );
  const seven = options.find(isSevenOfHearts);

  // Last card: just go out with it.
  if (me.hand.length === 1) return play(me, options[0]);

  // 7♥ ends the round. Use it when my leftover hand is cheap, or when an
  // opponent is about to go out anyway.
  if (seven) {
    // The points this bot would keep if it ends the round now (minus the 7♥ itself, worth 100).
    const leftover = handPoints(me.hand) - 100;
    if (leftover <= 35 || minOpponentCards <= 1) return play(me, seven);
  }

  // Playable cards that are not a Jack or the 7♥.
  const nonWild = options.filter((c) => !isJack(c) && !isSevenOfHearts(c));

  // Attack a player who is close to going out.
  if (nextPlayer.hand.length <= 2) {
    // First choice a 2, then the Ace of Spades, then an 8.
    const attack =
      nonWild.find((c) => c.rank === '2') || nonWild.find(isAceOfSpades) || nonWild.find((c) => c.rank === '8');
    if (attack) return play(me, attack);
  }

  if (nonWild.length > 0) {
    // Finish on a penalty card if possible: keep 2s / A♠ for the very end.
    // With 2 cards left, save a 2 or A♠ for last: going out on it makes the next player draw.
    const keepForLast = (c) => me.hand.length === 2 && (c.rank === '2' || isAceOfSpades(c));
    const candidates = nonWild.filter((c) => !keepForLast(c));
    const pool = candidates.length ? candidates : nonWild;
    // Dump the most expensive card first (fewer points if someone goes out).
    // Highest points first.
    const sorted = [...pool].sort((a, b) => cardPoints(b) - cardPoints(a));
    return play(me, sorted[0]);
  }

  // Only wild cards are playable. Keep a Jack for later if the hand is big
  // and drawing is cheap; otherwise use it.
  const jack = options.find(isJack);
  if (jack) {
    // With a big hand, sometimes keep the Jack and draw instead.
    if (me.hand.length >= 6 && Math.random() < 0.4) return draw;
    return play(me, jack);
  }
  if (seven) {
    // Only the 7♥ is playable – hold it unless the hand is getting expensive.
    // Play it if the rest of the hand is cheap, or the hand has grown to 9 or more cards.
    if (handPoints(me.hand) - 100 <= 60 || me.hand.length >= 9) return play(me, seven);
  }
  return draw;
}

// How long a bot "thinks" before moving (ms) – just for a natural pace.
export const botDelay = (state) => (state.pending ? 900 : 750) + Math.random() * 500;

// Used for "skip to result": let the bots play until the human is needed or the
// round / game is over. Returns the final state.
export function autoPlay(state, reducer, difficulty, maxSteps = 5000) {
  let s = state;
  // maxSteps is a safety limit. Stops at a human's turn or when the round ends.
  for (let i = 0; i < maxSteps && s.phase === 'playing' && !s.players[s.turn].isHuman; i++) {
    s = reducer(s, chooseBotAction(s, difficulty));
  }
  return s;
}
