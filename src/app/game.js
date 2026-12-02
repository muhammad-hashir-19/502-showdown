// game.js – The game table
// Holds the game state with useReducer(gameReducer) and turns it into UI:
// opponents at the top, draw + discard piles in the middle, your hand at the
// bottom. Also runs the bots' turns on a timer, handles pass-and-play
// hand-offs, and saves the result to history when the game ends.

// VIVA SUMMARY OF THIS FILE
//   - The game state comes from useReducer(gameReducer). This file holds no rules.
//   - Humans: tap -> onCardPress -> act -> dispatch
//   - Bots:   useEffect timer -> chooseBotAction -> dispatch
//   - Everything drawn on screen is calculated from "state" on every render.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown, FadeInUp, FadeOut, LinearTransition, ZoomIn, ZoomOut } from 'react-native-reanimated';

import { canPlayCard, createGame, drawActionLabel, gameReducer, topCard, MAX_PLAYERS, MIN_PLAYERS } from '../game/engine';
import { chooseBotAction, botDelay, autoPlay } from '../game/bot';
import { SUIT_NAME, SUIT_SYMBOL, sortHand, handPoints } from '../game/cards';
import { buildRecord, saveGame } from '../services/history';
import { clearProgress, loadProgress, saveProgress } from '../services/savedGame';

import PlayingCard from '../components/PlayingCard';
import OpponentSeat from '../components/OpponentSeat';
import ScoreBar from '../components/ScoreBar';
import Sheet from '../components/Sheet';
import SuitPicker from '../components/SuitPicker';
import ConfirmDialog from '../components/ConfirmDialog';
import RoundSummary from '../components/RoundSummary';
import AppButton from '../components/AppButton';
import { colors, font, radius, suitColor } from '../theme';

// The setup screen passes the players as a JSON string in the route params.
// RECEIVING DATA: turns the JSON text back into an object and checks it.
function parseConfig(raw) {
  try {
    // JSON.parse throws if the text is not valid; the catch below then returns null.
    const cfg = JSON.parse(raw);
    const ok =
      Array.isArray(cfg.players) &&
      cfg.players.length >= MIN_PLAYERS &&
      cfg.players.length <= MAX_PLAYERS &&
      cfg.players.some((p) => p.isHuman);
    // Anything other than 'easy' becomes 'smart', so a wrong value cannot break the bots.
    return ok ? { difficulty: cfg.difficulty === 'easy' ? 'easy' : 'smart', players: cfg.players } : null;
  } catch {
    return null;
  }
}

// Wrap the engine reducer so the screen can also swap in a whole new state
// (used by "skip to result").
function screenReducer(state, action) {
  // REPLACE swaps in a finished state. Every other action goes to the rules engine.
  if (action.type === 'REPLACE') return action.state;
  return gameReducer(state, action);
}

// Phone vibration: a strong one for errors, a light one for taps. Not available on web.
const buzz = (type) => {
  if (Platform.OS === 'web') return;
  (type === 'error'
    ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
  ).catch(() => {});
};

// Small stable tilt for each card on the discard pile so it looks tossed.
const tiltFor = (id) => ((id.charCodeAt(0) * 7 + id.charCodeAt(id.length - 1) * 13) % 17) - 8;

export default function GameScreen() {
  // Reads the params that setup.js sent with router.replace.
  const params = useLocalSearchParams();
  // useMemo: parse again only if the text changes, not on every render.
  const config = useMemo(() => parseConfig(params.config), [params.config]);

  // RESUME: Home opens this screen with ?resume=1. The saved game is read from
  // the device, which takes a moment: undefined = still loading, null = none found.
  const resuming = params.resume === '1';
  const [saved, setSaved] = useState(undefined);
  useEffect(() => {
    if (!resuming) return;
    let open = true; // becomes false if the screen closes before loading finishes
    loadProgress().then((s) => open && setSaved(s));
    return () => {
      open = false;
    };
  }, [resuming]);

  if (resuming && saved === undefined) {
    return <View style={[styles.fill, { backgroundColor: colors.bg }]} />;
  }
  if (resuming && saved) {
    return <Game config={saved.config} savedState={saved.state} />;
  }

  // Opened with missing or bad data: show a message instead of crashing.
  if (!config) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: colors.bg }]}>
        <Text style={styles.bigText}>No game set up</Text>
        <AppButton title="Go to setup" onPress={() => router.replace('/setup')} style={{ marginTop: 16 }} />
      </View>
    );
  }
  return <Game config={config} />;
}

// savedState is only passed when resuming.
function Game({ config, savedState }) {
  // useReducer(reducer, initialArg, init): the first state = createGame(config.players).
  // dispatch(action) runs the reducer, then React re-renders with the new state.
  const [state, dispatch] = useReducer(screenReducer, config.players, (players) => savedState ?? createGame(players));
  // Screen width (for responsive card sizes) and safe-area insets (notch, home bar).
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  // DERIVED VALUES: worked out from state on each render, so they can never be out of date.
  const humans = state.players.filter((p) => p.isHuman);
  const passAndPlay = humans.length > 1;
  const current = state.players[state.turn];
  const humanAlive = humans.some((p) => !p.eliminated);
  const spectating = !humanAlive && state.phase !== 'gameOver';

  // Whose hand is on screen. With one human it is always that human; in
  // pass-and-play it changes only when the next person confirms they have the phone.
  // Resuming pass-and-play starts with nobody (null), so the "Pass the phone" screen
  // appears first and no one's cards are shown by accident.
  const [viewerId, setViewerId] = useState(savedState && passAndPlay ? null : humans[0].id);
  const [jackCardId, setJackCardId] = useState(null); // Jack waiting for a suit choice
  // Which confirm dialog is open (null = none).
  const [confirm, setConfirm] = useState(null); // 'quit' | 'restart'
  // Which card should shake. Changing "key" restarts the shake animation.
  const [shake, setShake] = useState({ id: null, key: 0 });
  // The short message at the bottom (illegal move, not your turn).
  const [toast, setToast] = useState(null);
  // 'saving' | 'cloud' | 'device' | 'failed' (shown on the game-over pop-up)
  const [saveStatus, setSaveStatus] = useState('saving');
  // useRef remembers a value between renders WITHOUT causing a re-render.
  const savedRef = useRef(false);
  const keyRef = useRef(0); // increasing ids for toasts / shake animations
  const nextKey = () => ++keyRef.current;

  // Pass-and-play: it's another person's turn, so hide the cards until they take the phone.
  // (Calculated, not stored in useState, so it always agrees with the game state.)
  const handoffTo =
    passAndPlay && state.phase === 'playing' && current.isHuman && current.id !== viewerId ? current.id : null;

  const viewer = state.players.find((p) => p.id === viewerId);
  // True only when the person holding the phone may act right now.
  const myTurn = state.phase === 'playing' && current.id === viewerId && !handoffTo;

  /* ---- open the round-over / game-over pop-up 0.6 s after the round ends.
     The last card's animations finish first, so on Android they cannot be drawn
     over the pop-up, and players see the final card land. */
  const endKey = state.phase === 'playing' ? null : `${state.round}-${state.phase}`;
  const [shownEndKey, setShownEndKey] = useState(null);
  useEffect(() => {
    if (!endKey) return;
    const t = setTimeout(() => setShownEndKey(endKey), 600);
    return () => clearTimeout(t);
  }, [endKey]);
  const showEnd = endKey !== null && shownEndKey === endKey;

  /* ---- bots take their turn after a short "thinking" delay */
  useEffect(() => {
    // Do nothing if: round over, a human's turn, the phone is being passed, or a dialog is open.
    if (state.phase !== 'playing' || current.isHuman || handoffTo || confirm) return;
    const delay = spectating ? 350 : botDelay(state);
    // Wait, then let the bot choose an action and send it to the reducer.
    const timer = setTimeout(() => dispatch(chooseBotAction(state, config.difficulty)), delay);
    // CLEANUP: runs before the next effect or when leaving the screen. It cancels the old timer,
    // so a bot can never move in a game that was restarted or closed.
    return () => clearTimeout(timer);
  // Dependency list: the effect runs again whenever one of these changes.
  }, [state, current.isHuman, handoffTo, confirm, spectating, config.difficulty]);

  /* ---- remember the unfinished game after every move, for the Resume button */
  useEffect(() => {
    if (state.phase === 'gameOver') clearProgress(); // finished: nothing left to resume
    else if (!savedRef.current) saveProgress(config, state);
  }, [state, config]);

  /* ---- save to history once when the game ends */
  useEffect(() => {
    // savedRef makes sure one game is saved only once.
    if (state.phase !== 'gameOver' || savedRef.current) return;
    savedRef.current = true;
    // Promise: .then runs when saving finishes, .catch if it fails.
    saveGame(buildRecord(state))
      .then((r) => setSaveStatus(r.savedToCloud ? 'cloud' : 'device'))
      .catch(() => setSaveStatus('failed'));
  }, [state]);

  /* ---- Android back button asks before leaving a game */
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // return false = let Android go back as usual; return true = we handled it.
      if (state.phase === 'gameOver') return false;
      setConfirm('quit');
      return true;
    });
    // CLEANUP: stop listening when the screen closes.
    return () => sub.remove();
  }, [state.phase]);

  /* ---- toast auto-hide */
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  function showToast(text) {
    setToast({ text, key: nextKey() });
  }

  // Send a human move to the engine. The engine is pure, so we can first check
  // whether the move is legal; if not, show why and shake the card instead.
  function act(action, cardId) {
    // Trial run: the result is only used to look for an error.
    const result = gameReducer(state, action);
    if (result.error) {
      showToast(result.error.message);
      if (cardId) setShake({ id: cardId, key: nextKey() });
      buzz('error');
      return;
    }
    buzz('tap');
    // Legal: now do it for real.
    dispatch(action);
  }

  /* ------------------------------------------------------------ handlers */

  // A card in the hand was tapped.
  function onCardPress(card) {
    if (!myTurn) {
      showToast(state.phase === 'playing' ? `Wait – it's ${current.name}'s turn.` : 'The round is over.');
      setShake({ id: card.id, key: nextKey() });
      return;
    }
    // A legal Jack first asks which suit to name.
    if (card.rank === 'J' && canPlayCard(state, card)) {
      setJackCardId(card.id);
      return;
    }
    act({ type: 'PLAY', playerId: viewerId, cardId: card.id }, card.id);
  }

  // A suit was chosen for the waiting Jack: close the picker, then play the Jack.
  function onPickSuit(suit) {
    const id = jackCardId;
    setJackCardId(null);
    act({ type: 'PLAY', playerId: viewerId, cardId: id, chosenSuit: suit }, id);
  }

  // Draw pile or the Draw / Take / Accept button. The engine decides what DRAW means.
  function onDraw() {
    if (!myTurn) return showToast(`Wait – it's ${current.name}'s turn.`);
    act({ type: 'DRAW', playerId: viewerId });
  }

  // Restart and Play again: reset this screen's own values and build a new game.
  function restart() {
    setConfirm(null);
    savedRef.current = false;
    setSaveStatus('saving');
    setJackCardId(null);
    setViewerId(humans[0].id);
    dispatch({ type: 'NEW_GAME', players: config.players });
  }

  // Back to the home screen. replace = the finished game is not kept underneath.
  function quit() {
    setConfirm(null);
    // Already eliminated and leaving early: finish the game in the background,
    // so the result is still saved to history.
    if (spectating && !savedRef.current) {
      savedRef.current = true;
      saveGame(buildRecord(playToEnd())).catch(() => {});
      clearProgress();
    }
    router.replace('/');
  }

  // All humans are out: let the bots finish instantly. Returns the final state.
  function playToEnd() {
    let s = state;
    // A normal loop, no timers, so it finishes at once. guard is a safety limit.
    for (let guard = 0; guard < 1000 && s.phase !== 'gameOver'; guard++) {
      s = s.phase === 'roundOver' ? gameReducer(s, { type: 'NEXT_ROUND' }) : autoPlay(s, gameReducer, config.difficulty);
    }
    return s;
  }

  // "Skip to result" button: show that final state.
  function skipToResult() {
    dispatch({ type: 'REPLACE', state: playToEnd() });
  }

  /* ------------------------------------------------------------- derived */

  // Card on top of the discard pile.
  const top = topCard(state);
  // Sort only when the hand changes. "viewer?.hand ?? []" = empty list if there is no viewer.
  const hand = useMemo(() => sortHand(viewer?.hand ?? []), [viewer?.hand]);
  // Everyone except the person whose hand is shown.
  const others = state.players.filter((p) => p.id !== viewerId);
  const hidden = !!handoffTo;

  // RESPONSIVE SIZES: card width follows the screen but stays between 56 and 84.
  const tableW = Math.min(width, 640);
  const cardW = Math.round(Math.min(84, Math.max(56, (tableW - 32) / 6.2)));
  const avail = tableW - 44;
  // How much neighbouring cards overlap so the hand fits (limited to 55% of a card).
  const overlap =
    hand.length > 1
      ? Math.max(-6, Math.min((hand.length * cardW - avail) / (hand.length - 1), cardW * 0.55))
      : -6; // -6 is a small gap, used when there's room

  const youOrName = (p) => (p.id === viewerId ? 'You' : p.name);
  // The sentence above the hand. Written as a function that runs immediately,
  // so it can use early returns: the first matching case wins.
  const status = (() => {
    if (state.phase !== 'playing') return 'Round over';
    if (handoffTo) return `Pass the phone to ${current.name}`;
    const who = youOrName(current);
    const p = state.pending;
    if (p?.type === 'draw2') return `${who} must play a 2 or take ${p.amount}`;
    if (p?.type === 'ace') return `${who} must play an Ace or take 5`;
    if (p?.type === 'skip') return `${who} must play an 8 or be skipped`;
    if (!myTurn) return `${current.name} is thinking…`;
    if (state.declaredSuit) return `Your turn · follow ${SUIT_SYMBOL[state.declaredSuit]} ${SUIT_NAME[state.declaredSuit]}, a Jack or 7♥`;
    return `Your turn · match ${SUIT_SYMBOL[top.suit]} or ${top.rank}, or draw`;
  })();

  // "a && b" gives b only if a exists, so these are safe before a round has ended.
  const roundWinner = state.roundResult && state.players.find((p) => p.id === state.roundResult.winnerId);
  const champion = state.winnerId && state.players.find((p) => p.id === state.winnerId);
  const finalStandings = state.phase === 'gameOver' ? buildRecord(state).standings : [];

  return (
    <LinearGradient colors={[colors.feltTop, colors.feltBottom, '#071E22']} style={styles.fill}>
      <View style={[styles.fill, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 8 }]}>
        {/* ---------- top bar */}
        <View style={styles.topBar}>
          <Pressable onPress={() => setConfirm('quit')} style={styles.iconBtn} accessibilityLabel="Quit game">
            <Text style={styles.iconText}>✕</Text>
          </Pressable>
          <View style={styles.center}>
            <Text style={styles.roundText}>ROUND {state.round}</Text>
            <Text style={styles.subText}>
              {state.players.filter((p) => !p.eliminated).length} players left · out at 502
            </Text>
          </View>
          <Pressable onPress={() => setConfirm('restart')} style={styles.iconBtn} accessibilityLabel="Restart game">
            <Text style={styles.iconText}>↻</Text>
          </Pressable>
        </View>

        {/* ---------- opponents */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.seats}>
          {/* One seat per other player. key lets React match each seat between renders */}
          {others.map((p) => (
            <OpponentSeat
              key={p.id}
              player={p}
              active={state.phase === 'playing' && current.id === p.id}
              thinking={state.phase === 'playing' && current.id === p.id && !p.isHuman}
            />
          ))}
        </ScrollView>

        {/* ---------- table */}
        <View style={styles.table}>
          <View style={styles.piles}>
            {/* Draw pile: up to two cards peeking out behind make it look like a stack */}
            <Pressable onPress={onDraw} disabled={!myTurn} accessibilityLabel="Draw pile" style={styles.pile}>
              <View>
                {state.deck.length > 2 && <PlayingCard faceDown width={cardW + 6} style={styles.stackBehind2} />}
                {state.deck.length > 1 && <PlayingCard faceDown width={cardW + 6} style={styles.stackBehind} />}
                {state.deck.length > 0 ? (
                  <PlayingCard faceDown width={cardW + 6} />
                ) : (
                  <View style={[styles.emptyPile, { width: cardW + 6, height: (cardW + 6) * 1.42 }]} />
                )}
              </View>
              <Text style={styles.pileLabel}>{state.deck.length} left</Text>
            </Pressable>

            <View style={styles.pile}>
              <View style={{ width: cardW + 16, height: (cardW + 16) * 1.42 }}>
                {/* The two cards under the top one */}
                {state.discard.slice(-3, -1).map((c) => (
                  <View key={c.id} style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${tiltFor(c.id)}deg` }] }]}>
                    <PlayingCard card={c} width={cardW + 16} />
                  </View>
                ))}
                <Animated.View
                  // A new key on every play makes React mount this again, so ZoomIn runs each time
                  key={`${top.id}-${state.discard.length}`}
                  entering={ZoomIn.springify().damping(14)}
                  style={StyleSheet.absoluteFill}
                >
                  <View style={{ transform: [{ rotate: `${tiltFor(top.id)}deg` }] }}>
                    <PlayingCard card={top} width={cardW + 16} />
                  </View>
                </Animated.View>
              </View>
              <Text style={styles.pileLabel}>discard</Text>
            </View>
          </View>

          {/* suit named by a Jack / pending penalty */}
          <View style={styles.badges}>
            {/* Shown after a Jack */}
            {state.declaredSuit && state.phase === 'playing' && (
              <Animated.View key={`suit-${state.declaredSuit}`} entering={ZoomIn} exiting={FadeOut} style={styles.suitBadge}>
                <Text style={[styles.suitBadgeSymbol, { color: suitColor(state.declaredSuit) }]}>{SUIT_SYMBOL[state.declaredSuit]}</Text>
                <Text style={styles.suitBadgeText}>{SUIT_NAME[state.declaredSuit]} named</Text>
              </Animated.View>
            )}
            {/* Shown while a 2, A♠ or 8 is waiting for an answer */}
            {state.pending && state.phase === 'playing' && (
              <Animated.View
                key={`pend-${state.pending.type}-${state.pending.amount ?? 0}-${state.discard.length}`}
                entering={ZoomIn.springify()}
                exiting={FadeOut}
                style={styles.pendingBadge}
              >
                <Text style={styles.pendingText}>
                  {state.pending.type === 'skip' ? '⦸ SKIP' : `+${state.pending.amount} PENALTY`}
                </Text>
              </Animated.View>
            )}
          </View>

          {/* recent moves */}
          <View style={styles.log}>
            {/* The 3 newest moves; older ones are more transparent */}
            {state.log.slice(0, 3).map((entry, i) => (
              <Animated.View key={entry.id} entering={FadeInDown.duration(250)} layout={LinearTransition}>
                <Text
                  numberOfLines={1}
                  style={[styles.logText, { opacity: 1 - i * 0.3 }, entry.kind === 'penalty' && { color: colors.coral }, entry.kind === 'win' && { color: colors.amber }]}
                >
                  {entry.text}
                </Text>
              </Animated.View>
            ))}
          </View>
        </View>

        {/* All humans are out: offer to jump to the end */}
        {spectating && (
          <Animated.View entering={FadeInUp} style={styles.spectate}>
            <Text style={styles.spectateText}>You’ve been eliminated. The others play on…</Text>
            <AppButton title="Skip to result" small onPress={skipToResult} />
          </Animated.View>
        )}

        {/* ---------- your area */}
        <View style={[styles.statusPill, myTurn && styles.statusPillActive]}>
          <Text style={[styles.statusText, myTurn && { color: '#2A1A00' }]} numberOfLines={2}>
            {status}
          </Text>
        </View>

        {/* Your hand, score and button (hidden once you are eliminated) */}
        {viewer && !viewer.eliminated && (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.hand, { minWidth: tableW, paddingTop: 16 }]}
              style={{ flexGrow: 0, alignSelf: 'center', maxWidth: tableW }}
            >
              {hand.map((card, i) => {
                // Ask the engine if this card can be played; legal cards lift up.
                const legal = myTurn && canPlayCard(state, card);
                return (
                  <Animated.View
                    // key = the card's id (not its index), so animations follow the right card
                    key={card.id}
                    entering={FadeInUp.springify().damping(16)}
                    exiting={ZoomOut.duration(160)}
                    layout={LinearTransition.springify().damping(18)}
                    style={{ marginLeft: i === 0 ? 0 : -overlap, zIndex: i }}
                  >
                    <PlayingCard
                      card={card}
                      width={cardW}
                      // Props: data goes DOWN to PlayingCard; taps come back UP through onPress
                      faceDown={hidden}
                      playable={!hidden && legal}
                      dimmed={!hidden && myTurn && !legal}
                      onPress={hidden ? undefined : () => onCardPress(card)}
                      shakeKey={shake.id === card.id ? shake.key : 0}
                    />
                  </Animated.View>
                );
              })}
            </ScrollView>

            {/* Name, score bar and the Draw button (its text changes with the situation) */}
            <View style={styles.footer}>
              <View style={styles.me}>
                <Text style={styles.meName} numberOfLines={1}>
                  {viewer.avatar} {viewer.name}
                </Text>
                <Text style={styles.meScore}>
                  {viewer.score} pts · hand {hidden ? '?' : handPoints(viewer.hand)}
                </Text>
                <ScoreBar score={viewer.score} />
              </View>
              <AppButton
                title={myTurn ? drawActionLabel(state) : 'Draw a card'}
                variant={state.pending && myTurn ? 'danger' : 'primary'}
                disabled={!myTurn}
                onPress={onDraw}
                small
                style={{ marginLeft: 12 }}
              />
            </View>
          </>
        )}

        {/* Short message that hides itself after 2.4 seconds */}
        {toast && (
          <Animated.View key={toast.key} entering={FadeInDown} exiting={FadeOut} style={[styles.toast, { bottom: insets.bottom + 230 }]} pointerEvents="none">
            <Text style={styles.toastText}>{toast.text}</Text>
          </Animated.View>
        )}
      </View>

      {/* ---------- pop-ups */}
      {/* Opens when a Jack is waiting. !! turns the id into true / false */}
      <SuitPicker visible={!!jackCardId} hand={viewer?.hand ?? []} onPick={onPickSuit} onCancel={() => setJackCardId(null)} />

      {/* Pass-and-play: cards stay face down until the next person confirms */}
      <Sheet visible={!!handoffTo && state.phase === 'playing' && !confirm} title="Pass the phone" subtitle={`Hand the device to ${current.name}. No peeking!`}>
        <View style={styles.handoffAvatar}>
          <Text style={{ fontSize: 56 }}>{current.avatar}</Text>
        </View>
        <AppButton
          title={`I'm ${current.name} – show my cards`}
          onPress={() => setViewerId(handoffTo)}
        />
      </Sheet>

      {/* Round summary. "Deal next round" sends NEXT_ROUND to the reducer */}
      <Sheet
        visible={state.phase === 'roundOver' && showEnd && !confirm}
        title={roundWinner ? `${roundWinner.id === viewerId && !passAndPlay ? 'You win' : `${roundWinner.name} wins`} round ${state.roundResult?.round}` : ''}
        subtitle={
          state.roundResult?.reason === 'seven'
            ? 'Finished with the 7♥ – everyone counts their cards'
            : 'Went out with an empty hand'
        }
        scroll
      >
        {state.roundResult && <RoundSummary result={state.roundResult} />}
        <AppButton title="Deal next round" icon="🃏" onPress={() => dispatch({ type: 'NEXT_ROUND' })} style={{ marginTop: 8 }} />
      </Sheet>

      {/* Game over: final standings, save result, Play again / History / Home */}
      <Sheet
        visible={state.phase === 'gameOver' && showEnd && !confirm}
        title={champion ? (champion.isHuman && !passAndPlay ? '🏆 You win the game!' : `🏆 ${champion.name} wins!`) : 'Game over'}
        subtitle={`${state.round} rounds · last player under 502`}
        scroll
      >
        {finalStandings.map((s, i) => (
          // Plain View: entering animations inside a Modal can stay invisible on Android
          <View key={s.name} style={[styles.standing, i === 0 && styles.standingWin]}>
            <Text style={styles.place}>{i === 0 ? '👑' : `#${s.place}`}</Text>
            <Text style={styles.standName} numberOfLines={1}>
              {s.avatar ?? '🤖'} {s.name}
            </Text>
            <Text style={styles.standScore}>{s.score}</Text>
          </View>
        ))}
        <Text style={styles.saveText}>
          {/* Exactly one of these four lines is shown */}
          {saveStatus === 'saving' && 'Saving result…'}
          {saveStatus === 'cloud' && '✓ Saved to cloud history'}
          {saveStatus === 'device' && '✓ Saved on this device'}
          {saveStatus === 'failed' && 'Could not save this result'}
        </Text>
        <AppButton title="Play again" icon="↻" onPress={restart} style={{ marginTop: 8 }} />
        <View style={styles.row}>
          <AppButton title="History" variant="secondary" onPress={() => router.replace('/history')} style={styles.flex} />
          <AppButton title="Home" variant="secondary" onPress={quit} style={styles.flex} />
        </View>
      </Sheet>

      {/* Leave and restart dialogs */}
      <ConfirmDialog
        visible={confirm === 'quit'}
        title="Leave this game?"
        message={spectating ? 'The result will be saved to your history.' : 'Your game is saved. Tap Resume on the home screen to continue.'}
        confirmText="Leave"
        onConfirm={quit}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        visible={confirm === 'restart'}
        title="Restart the game?"
        message="Scores reset to 0 and new cards are dealt."
        confirmText="Restart"
        onConfirm={restart}
        onCancel={() => setConfirm(null)}
      />
    </LinearGradient>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  bigText: { color: colors.text, fontSize: font.title, fontWeight: '900' },
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  flex: { flex: 1 },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(14,11,26,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { color: colors.text, fontSize: 18, fontWeight: '900' },
  roundText: { color: colors.amber, fontWeight: '900', letterSpacing: 2, fontSize: font.small },
  subText: { color: 'rgba(255,255,255,0.6)', fontSize: font.tiny, marginTop: 2 },

  seats: { paddingHorizontal: 8, paddingVertical: 10, flexGrow: 1, justifyContent: 'center' },

  table: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 200 },
  piles: { flexDirection: 'row', alignItems: 'flex-end', gap: 36 },
  pile: { alignItems: 'center' },
  pileLabel: { color: 'rgba(255,255,255,0.65)', fontSize: font.tiny, marginTop: 8, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  stackBehind: { position: 'absolute', top: -3, left: 2 },
  stackBehind2: { position: 'absolute', top: -6, left: 4 },
  emptyPile: { borderRadius: 8, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.3)' },

  badges: { flexDirection: 'row', gap: 8, marginTop: 14, minHeight: 32, alignItems: 'center' },
  suitBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardFace,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  suitBadgeSymbol: { fontSize: 18, fontWeight: '900', marginRight: 6 },
  suitBadgeText: { color: colors.cardBlack, fontWeight: '800', fontSize: font.small },
  pendingBadge: { backgroundColor: colors.coral, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6 },
  pendingText: { color: '#fff', fontWeight: '900', letterSpacing: 1, fontSize: font.small },

  log: { marginTop: 10, alignItems: 'center', paddingHorizontal: 20, minHeight: 54 },
  logText: { color: 'rgba(255,255,255,0.85)', fontSize: font.small, marginVertical: 1 },

  spectate: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: 'rgba(14,11,26,0.6)',
    alignItems: 'center',
    gap: 8,
  },
  spectateText: { color: colors.text, fontWeight: '700' },

  statusPill: {
    alignSelf: 'center',
    backgroundColor: 'rgba(14,11,26,0.55)',
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginHorizontal: 16,
    maxWidth: 600,
  },
  statusPillActive: { backgroundColor: colors.amber },
  statusText: { color: colors.text, fontWeight: '800', fontSize: font.small, textAlign: 'center' },

  hand: { paddingHorizontal: 16, paddingBottom: 6, justifyContent: 'center', alignItems: 'flex-end' },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 6,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  me: { flex: 1 },
  meName: { color: colors.text, fontWeight: '900', fontSize: font.body },
  meScore: { color: 'rgba(255,255,255,0.7)', fontSize: font.tiny, marginVertical: 4 },

  toast: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: colors.bg,
    borderColor: colors.coral,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxWidth: '90%',
  },
  toastText: { color: colors.text, fontWeight: '700', textAlign: 'center' },

  handoffAvatar: { alignItems: 'center', marginVertical: 12 },
  standing: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 8,
  },
  standingWin: { borderWidth: 1.5, borderColor: colors.amber },
  place: { width: 34, color: colors.textMuted, fontWeight: '900' },
  standName: { flex: 1, color: colors.text, fontWeight: '800' },
  standScore: { color: colors.text, fontWeight: '900' },
  saveText: { color: colors.mint, textAlign: 'center', fontWeight: '700', marginVertical: 8, fontSize: font.small },
});
