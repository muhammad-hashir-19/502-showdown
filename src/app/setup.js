// setup.js – New game screen
// Choose your name, how many players (2–6), whether each extra seat is a
// computer or another person on the same phone (pass-and-play), and how
// strong the computer opponents are.

import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, { FadeInRight, FadeOutLeft, LinearTransition } from 'react-native-reanimated';
import AppButton from '../components/AppButton';
import { MAX_PLAYERS, MIN_PLAYERS } from '../game/engine';
import { AVATARS, BOT_NAMES, colors, font, radius } from '../theme';

// Key used to remember the player's name on the device (AsyncStorage).
const NAME_KEY = '502:playerName';
const MAX_NAME = 14;

// Gives every seat a unique key, even after seats are removed and added again.
let seatCounter = 0;
// Makes one opponent seat. % keeps the index inside the list of names / avatars.
const newSeat = (isHuman, index) => ({
  key: `seat-${seatCounter++}`,
  isHuman,
  name: isHuman ? `Player ${index + 1}` : BOT_NAMES[index % BOT_NAMES.length],
  avatar: AVATARS[(index + 1) % AVATARS.length],
});

export default function Setup() {
  // useState = values this screen remembers. Calling a setter re-renders the screen.
  const [myName, setMyName] = useState('');
  // Passing a function to useState means it runs only on the first render.
  const [seats, setSeats] = useState(() => [newSeat(false, 0), newSeat(false, 1), newSeat(false, 2)]);
  const [difficulty, setDifficulty] = useState('smart');
  const [error, setError] = useState('');

  // [] = run once: load the saved name. catch ignores storage errors.
  useEffect(() => {
    AsyncStorage.getItem(NAME_KEY)
      .then((n) => n && setMyName(n))
      .catch(() => {});
  }, []);

  // +1 because "you" are not in the seats list.
  const total = seats.length + 1;

  const addSeat = () => {
    // Limits come from the engine (2 to 6 players).
    if (total >= MAX_PLAYERS) return;
    setSeats((s) => [...s, newSeat(false, s.length)]);
  };
  const removeSeat = (key) => {
    if (total <= MIN_PLAYERS) return;
    setSeats((s) => s.filter((x) => x.key !== key));
  };
  // Changes one seat: map() copies the list and replaces only the matching seat.
  const updateSeat = (key, patch) => setSeats((s) => s.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  // Switch a seat between CPU and Person (and give it a fitting default name).
  const toggleType = (seat, i) =>
    updateSeat(seat.key, {
      isHuman: !seat.isHuman,
      name: !seat.isHuman ? `Player ${i + 2}` : BOT_NAMES[i % BOT_NAMES.length],
    });

  // "Deal the cards": validate, remember the name, then open the game screen.
  const start = () => {
    // All names in seating order, with spaces at the ends removed.
    const names = [myName, ...seats.map((s) => s.name)].map((n) => n.trim());
    // VALIDATION: stop and show a message instead of starting a broken game.
    if (!names[0]) return setError('Please enter your name.');
    if (names.some((n) => !n)) return setError('Every player needs a name.');
    const lower = names.map((n) => n.toLowerCase());
    // A Set removes duplicates. A smaller size means two names are the same.
    if (new Set(lower).size !== lower.length) return setError('Player names must be different.');
    setError('');
    AsyncStorage.setItem(NAME_KEY, names[0]).catch(() => {});

    // The data passed to the game screen. Seat 0 is always you.
    const players = [
      { name: names[0], isHuman: true, avatar: AVATARS[0] },
      ...seats.map((s, i) => ({ name: names[i + 1], isHuman: s.isHuman, avatar: s.avatar })),
    ];
    // PASSING DATA BETWEEN SCREENS: route params are text, so the object is turned into
    // a JSON string here and parsed again in game.js (parseConfig).
    // replace (not push) = Back from the game does not return to this form.
    router.replace({ pathname: '/game', params: { config: JSON.stringify({ players, difficulty }) } });
  };

  // Show the difficulty choice only if at least one seat is a computer.
  const hasBots = seats.some((s) => !s.isHuman);

  return (
    // keyboardShouldPersistTaps: buttons still work while the keyboard is open
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Your name</Text>
      <View style={styles.inputRow}>
        <Text style={styles.avatar}>{AVATARS[0]}</Text>
        <TextInput
          value={myName}
          // Controlled input: the text shown is always the state value
          onChangeText={(t) => setMyName(t.slice(0, MAX_NAME))}
          placeholder="Enter your name"
          placeholderTextColor={colors.textDim}
          style={styles.input}
          maxLength={MAX_NAME}
          autoCapitalize="words"
          returnKeyType="done"
        />
      </View>

      <View style={styles.sectionHead}>
        <Text style={styles.label}>Opponents</Text>
        <Text style={styles.count}>
          {total} / {MAX_PLAYERS} players
        </Text>
      </View>

      {/* One row per opponent. entering / exiting / layout animate rows being added and removed */}
      {seats.map((seat, i) => (
        <Animated.View
          key={seat.key}
          entering={FadeInRight}
          exiting={FadeOutLeft}
          layout={LinearTransition}
          style={styles.seat}
        >
          <Text style={styles.avatar}>{seat.avatar}</Text>
          <TextInput
            value={seat.name}
            onChangeText={(t) => updateSeat(seat.key, { name: t.slice(0, MAX_NAME) })}
            style={[styles.input, styles.seatInput]}
            maxLength={MAX_NAME}
            placeholderTextColor={colors.textDim}
            placeholder="Name"
          />
          <Pressable onPress={() => toggleType(seat, i)} style={[styles.typePill, seat.isHuman && styles.typeHuman]}>
            <Text style={styles.typeText}>{seat.isHuman ? 'Person' : 'CPU'}</Text>
          </Pressable>
          <Pressable
            onPress={() => removeSeat(seat.key)}
            disabled={total <= MIN_PLAYERS}
            style={[styles.remove, total <= MIN_PLAYERS && { opacity: 0.3 }]}
            accessibilityLabel={`Remove ${seat.name}`}
          >
            <Text style={styles.removeText}>✕</Text>
          </Pressable>
        </Animated.View>
      ))}

      {/* "condition && <X/>" = show X only if the condition is true */}
      {total < MAX_PLAYERS && <AppButton title="Add player" icon="＋" variant="secondary" small onPress={addSeat} />}
      <Text style={styles.hint}>Tap CPU / Person to switch. “Person” seats share this phone (pass-and-play).</Text>

      {/* Difficulty choice */}
      {hasBots && (
        <>
          <Text style={[styles.label, { marginTop: 22 }]}>Computer strength</Text>
          <View style={styles.segment}>
            {[
              ['easy', 'Relaxed', 'Plays randomly'],
              ['smart', 'Sharp', 'Plays with strategy'],
            // Two options drawn from a small list: [value saved, title, subtitle]
            ].map(([value, title, sub]) => (
              <Pressable
                key={value}
                onPress={() => setDifficulty(value)}
                style={[styles.segItem, difficulty === value && styles.segActive]}
              >
                <Text style={[styles.segTitle, difficulty === value && { color: '#2A1A00' }]}>{title}</Text>
                <Text style={[styles.segSub, difficulty === value && { color: '#4A3300' }]}>{sub}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      {/* Validation message, if there is one */}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <AppButton title="Deal the cards" icon="🃏" onPress={start} style={{ marginTop: 24 }} />
    </ScrollView>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 48, width: '100%', maxWidth: 560, alignSelf: 'center' },
  label: { color: colors.textMuted, fontSize: font.small, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  count: { color: colors.textDim, fontSize: font.small, fontWeight: '700' },
  inputRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: { fontSize: 26, width: 40, textAlign: 'center' },
  input: {
    flex: 1,
    minWidth: 0,
    width: '100%',
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: font.body,
    fontWeight: '700',
  },
  seat: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  seatInput: { paddingVertical: 10 },
  typePill: {
    marginLeft: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
    minWidth: 70,
    alignItems: 'center',
  },
  typeHuman: { backgroundColor: colors.sky },
  typeText: { color: colors.text, fontWeight: '800', fontSize: font.small },
  remove: { marginLeft: 6, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: colors.textMuted, fontSize: 16, fontWeight: '900' },
  hint: { color: colors.textDim, fontSize: font.tiny, marginTop: 8 },
  segment: { flexDirection: 'row', gap: 10 },
  segItem: {
    flex: 1,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segActive: { backgroundColor: colors.amber, borderColor: colors.amber },
  segTitle: { color: colors.text, fontWeight: '900', fontSize: font.body },
  segSub: { color: colors.textMuted, fontSize: font.tiny, marginTop: 2 },
  error: { color: colors.coral, fontWeight: '800', marginTop: 16, textAlign: 'center' },
});
