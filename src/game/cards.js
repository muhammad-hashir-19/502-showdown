// cards.js
// Everything about a single playing card: building the deck, shuffling,
// point values and small helpers used by the engine, the bots and the UI.

// Suits are stored as one letter: S = Spades, H = Hearts, D = Diamonds, C = Clubs.
// Ranks are strings, so '10' is text here, not a number.
export const SUITS = ['S', 'H', 'D', 'C'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

// Lookup tables: give them a suit letter and they return the symbol or the name.
// Example: SUIT_SYMBOL['H'] -> '♥', SUIT_NAME['H'] -> 'Hearts'
export const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const SUIT_NAME = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };

// Small arrow function: returns true for Hearts and Diamonds.
export const isRed = (suit) => suit === 'H' || suit === 'D';

// A card is a plain object, e.g. { id: '7H', rank: '7', suit: 'H' }.
export function makeCard(rank, suit) {
  return { id: `${rank}${suit}`, rank, suit };
}

// One standard 52-card deck, no jokers.
// Two nested loops: 4 suits x 13 ranks = 52 cards.
export function makeDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push(makeCard(rank, suit));
  }
  return deck;
}

// Fisher–Yates shuffle. Returns a new array, never mutates the input.
export function shuffle(cards) {
  // [...cards] copies the array, so the caller's original array is not changed.
  const a = [...cards];
  // Walk from the last card to the first. Each card swaps places with a random
  // card at or before it (j), so every order is equally likely.
  for (let i = a.length - 1; i > 0; i--) {
    // Math.random() is 0 to 0.999..., times (i + 1), rounded down = a whole number from 0 to i.
    const j = Math.floor(Math.random() * (i + 1));
    // Array destructuring: swaps two items without a temporary variable.
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// These three answer yes/no questions about one card.
// They are named so the rules in engine.js read like English.
export const isSevenOfHearts = (c) => c.rank === '7' && c.suit === 'H';
export const isAceOfSpades = (c) => c.rank === 'A' && c.suit === 'S';
export const isJack = (c) => c.rank === 'J';

// Special cards have an effect when played (used for UI hints and bots).
export const isSpecial = (c) =>
  isSevenOfHearts(c) || isAceOfSpades(c) || ['2', '8', 'J'].includes(c.rank);

// Penalty points for a card left in hand at the end of a round.
//   7♥ and A♠ ............... 100
//   2, 8, Jack .............. 30
//   other Aces .............. 20
//   10, Queen, King ......... 10
//   3, 4, 5, 6, 9, other 7s . 5
export function cardPoints(card) {
  // ORDER MATTERS: the 100-point cards are checked first. Otherwise A♠ would be
  // caught by the "Ace = 20" line and 7♥ by the final "return 5".
  if (isSevenOfHearts(card) || isAceOfSpades(card)) return 100;
  if (['2', '8', 'J'].includes(card.rank)) return 30;
  if (card.rank === 'A') return 20;
  if (['10', 'Q', 'K'].includes(card.rank)) return 10;
  return 5;
}

// reduce() adds up the points of every card in a hand, starting from 0.
export const handPoints = (hand) => hand.reduce((sum, c) => sum + cardPoints(c), 0);

// Text version of a card for messages, e.g. '7♥'.
export const cardLabel = (c) => `${c.rank}${SUIT_SYMBOL[c.suit]}`;

// The round may only start on a "neutral" card: not a 2, Jack, Ace or 7♥.
export const isNeutralStart = (c) =>
  !(c.rank === '2' || c.rank === 'J' || c.rank === 'A' || isSevenOfHearts(c));

// Sort a hand for display: by suit, then by rank order.
export function sortHand(hand) {
  // sort() changes the array it is called on, so we sort a copy.
  // Negative result = a comes first, positive = b comes first.
  return [...hand].sort((a, b) => {
    if (a.suit !== b.suit) return SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit);
    return RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank);
  });
}
