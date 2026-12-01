// test-engine.mjs  –  run with:  npm run test:engine
// Checks the game rules without the UI: plays thousands of bot-only games and
// a set of hand-made situations, and fails loudly if a rule is broken.
//
// The app's source uses extension-less imports (fine for Metro, not for Node),
// so the three game files are copied to a temp folder with the imports fixed.

// node:fs = files, node:os = temp folder, node:path = paths, node:assert = checks that throw if wrong.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

// Find src/game relative to this file, so the script works from any folder.
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'game');
const out = mkdtempSync(join(tmpdir(), 'engine-'));
// Copy the three files and add ".mjs" to their imports.
for (const f of ['cards', 'engine', 'bot']) {
  const src = readFileSync(join(root, `${f}.js`), 'utf8').replace(/from '\.\/(cards|engine|bot)'/g, "from './$1.mjs'");
  writeFileSync(join(out, `${f}.mjs`), src);
}
// Dynamic import: loads a module while the program is running.
const load = (f) => import(pathToFileURL(join(out, `${f}.mjs`)).href);
const { createGame, gameReducer, canPlayCard } = await load('engine');
const { chooseBotAction } = await load('bot');
const { makeCard } = await load('cards');

// Total cards in deck + discard + all hands. Must always be 52.
const cardsInPlay = (s) => s.deck.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length, 0);

// 1. Random bot games: every game must finish with exactly one winner, no
//    rule errors, and all 52 cards always accounted for.
let rounds = 0;
const GAMES = 1500;
for (let g = 0; g < GAMES; g++) {
  // Cycles through 2, 3, 4, 5 and 6 players.
  const n = 2 + (g % 5);
  let s = createGame(Array.from({ length: n }, (_, i) => ({ name: `Bot${i}` })));
  for (let steps = 0; s.phase !== 'gameOver'; steps++) {
    // If a game never ends, fail instead of looping forever.
    assert.ok(steps < 200000, 'game got stuck');
    if (s.phase === 'roundOver') {
      assert.ok(s.players.filter((p) => !p.eliminated && p.score < 502).length >= 2, 'game should have ended');
      s = gameReducer(s, { type: 'NEXT_ROUND' });
      rounds++;
      continue;
    }
    assert.equal(cardsInPlay(s), 52, 'cards lost or duplicated');
    // Odd-numbered games use easy bots, even-numbered games use sharp ones.
    s = gameReducer(s, chooseBotAction(s, g % 2 ? 'easy' : 'smart'));
    assert.equal(s.error, null, `bot made an illegal move: ${s.error?.message}`);
  }
  const alive = s.players.filter((p) => !p.eliminated);
  assert.equal(alive.length, 1);
  assert.equal(alive[0].id, s.winnerId);
}
console.log(`✓ ${GAMES} simulated games (${rounds} rounds) finished correctly`);

// Helper: build an exact table situation.
const base = createGame([{ name: 'A', isHuman: true }, { name: 'B' }, { name: 'C' }]);
// hands = one list per player of [rank, suit] pairs; top = the card on the discard pile.
const table = (hands, top, extra = {}) => ({
  ...base,
  players: base.players.map((p, i) => ({ ...p, hand: hands[i].map(([r, su]) => makeCard(r, su)) })),
  discard: [makeCard(...top)],
  turn: 0,
  ...extra,
});
// Runs one test. If an assert inside fails, it throws and the script stops.
const check = (name, fn) => {
  fn();
  console.log(`✓ ${name}`);
};

check('2s stack and the next player must answer or draw the total', () => {
  let t = table([[['2', 'S'], ['5', 'H']], [['2', 'H'], ['9', 'C']], [['K', 'D'], ['3', 'D']]], ['9', 'S']);
  t = gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: '2S' });
  t = gameReducer(t, { type: 'PLAY', playerId: 'p1', cardId: '2H' });
  assert.deepEqual(t.pending, { type: 'draw2', amount: 4 });
  t = gameReducer(t, { type: 'PLAY', playerId: 'p2', cardId: 'KD' });
  assert.ok(t.error, 'non-2 must be rejected under a draw-2');
  t = gameReducer(t, { type: 'DRAW', playerId: 'p2' });
  assert.equal(t.players[2].hand.length, 6);
  assert.equal(t.turn, 0);
});

check('Jack needs a suit and forces that suit', () => {
  let t = table([[['J', 'C'], ['5', 'H']], [['9', 'D'], ['9', 'C']], [['K', 'D']]], ['4', 'S']);
  assert.ok(gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: 'JC' }).error);
  t = gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: 'JC', chosenSuit: 'D' });
  assert.equal(canPlayCard(t, makeCard('9', 'C')), false);
  assert.equal(canPlayCard(t, makeCard('9', 'D')), true);
  assert.equal(canPlayCard(t, makeCard('7', 'H')), true);
});

check('Jack and 7♥ cannot cancel a pending penalty', () => {
  const t = table([[['J', 'C'], ['7', 'H']], [['3', 'C']], [['K', 'D']]], ['2', 'S'], { pending: { type: 'draw2', amount: 2 } });
  assert.equal(canPlayCard(t, makeCard('J', 'C')), false);
  assert.equal(canPlayCard(t, makeCard('7', 'H')), false);
});

check('Going out on A♠ makes the next player draw 5 with no answer', () => {
  let t = table([[['A', 'S']], [['A', 'D']], [['K', 'D']]], ['4', 'S']);
  t = gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: 'AS' });
  assert.equal(t.phase, 'roundOver');
  assert.equal(t.players[1].hand.length, 6);
  assert.equal(t.players[0].score, 0);
});

check('Ace penalty passes on but stays at 5', () => {
  let t = table([[['A', 'S'], ['3', 'S']], [['A', 'D'], ['4', 'C']], [['K', 'D']]], ['4', 'S']);
  t = gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: 'AS' });
  t = gameReducer(t, { type: 'PLAY', playerId: 'p1', cardId: 'AD' });
  assert.deepEqual(t.pending, { type: 'ace', amount: 5 });
  t = gameReducer(t, { type: 'DRAW', playerId: 'p2' });
  assert.equal(t.players[2].hand.length, 6);
});

check('7♥ ends the round but its holder still counts remaining cards', () => {
  let t = table([[['7', 'H'], ['K', 'S']], [['9', 'D']], [['K', 'D']]], ['4', 'C']);
  t = gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: '7H' });
  assert.equal(t.phase, 'roundOver');
  assert.deepEqual(t.players.map((p) => p.score), [10, 5, 10]);
});

check('8 skips, and another 8 passes the skip on', () => {
  let t = table([[['8', 'S'], ['3', 'H']], [['8', 'D'], ['9', 'D']], [['K', 'D']]], ['4', 'S']);
  t = gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: '8S' });
  t = gameReducer(t, { type: 'PLAY', playerId: 'p1', cardId: '8D' });
  assert.equal(t.turn, 2);
  t = gameReducer(t, { type: 'DRAW', playerId: 'p2' });
  assert.equal(t.turn, 0);
  assert.equal(t.players[2].hand.length, 1, 'skipped player does not draw');
});

check('Round winner over 502 is safe while two others are under', () => {
  let t = table([[['7', 'H'], ['A', 'S']], [['9', 'D']], [['K', 'D']]], ['4', 'C']);
  t = { ...t, players: t.players.map((p, i) => ({ ...p, score: [450, 400, 300][i] })) };
  t = gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: '7H' });
  assert.deepEqual(t.players.map((p) => p.eliminated), [false, false, false]);
  assert.equal(t.players[0].score, 550);
  assert.equal(t.phase, 'roundOver');
});

check('502+ is eliminated; the game goes on with two players left', () => {
  let t = table([[['3', 'S']], [['9', 'D']], [['K', 'D']]], ['4', 'S']);
  t = { ...t, players: t.players.map((p, i) => ({ ...p, score: [100, 200, 495][i] })) };
  t = gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: '3S' });
  assert.deepEqual(t.players.map((p) => p.eliminated), [false, false, true]);
  assert.equal(t.phase, 'roundOver');
});

check('Only one player under 502 → game ends, even if the round winner is over', () => {
  let t = table([[['9', 'D']], [['7', 'H'], ['A', 'S']], [['K', 'D']]], ['4', 'C']);
  t = { ...t, turn: 1, players: t.players.map((p, i) => ({ ...p, score: [300, 450, 495][i] })) };
  t = gameReducer(t, { type: 'PLAY', playerId: 'p1', cardId: '7H' });
  assert.equal(t.phase, 'gameOver');
  assert.equal(t.winnerId, 'p0');
  assert.deepEqual(t.players.map((p) => p.eliminated), [false, true, true]);
});

check('Two-player game ends as soon as one player is over 502', () => {
  const two = createGame([{ name: 'You', isHuman: true }, { name: 'Bot' }]);
  const hands = [[makeCard('9', 'D')], [makeCard('7', 'H'), makeCard('K', 'S')]];
  let t = { ...two, turn: 1, discard: [makeCard('4', 'C')], players: two.players.map((p, i) => ({ ...p, hand: hands[i], score: [100, 495][i] })) };
  t = gameReducer(t, { type: 'PLAY', playerId: 'p1', cardId: '7H' });
  assert.equal(t.phase, 'gameOver');
  assert.equal(t.winnerId, 'p0');
});

check('Everyone over 502 together → lowest total wins', () => {
  let t = table([[['7', 'H'], ['K', 'S']], [['9', 'D']], [['K', 'D']]], ['4', 'C']);
  t = { ...t, players: t.players.map((p, i) => ({ ...p, score: [520, 510, 499][i] })) };
  t = gameReducer(t, { type: 'PLAY', playerId: 'p0', cardId: '7H' });
  assert.equal(t.phase, 'gameOver');
  assert.equal(t.winnerId, 'p2'); // 509 vs 530 vs 515
});

check('Playing out of turn is rejected', () => {
  const t = table([[['3', 'S']], [['4', 'S']], [['K', 'D']]], ['9', 'S']);
  assert.ok(gameReducer(t, { type: 'PLAY', playerId: 'p1', cardId: '4S' }).error);
});

console.log('All engine checks passed.');
