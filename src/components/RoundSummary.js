// RoundSummary.js
// Pop-up after each round: who won it, the cards everyone was left holding,
// the points those cards cost, new totals and who got eliminated.
// Also used (with isFinal) as the base of the game-over screen.

import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { cardLabel, cardPoints } from '../game/cards';
import { TARGET_SCORE } from '../game/engine';
import { colors, radius, font, suitColor } from '../theme';
import ScoreBar from './ScoreBar';

// result comes from endRound() in engine.js.
export function ResultRows({ result }) {
  // Copy, then sort by this round's points, lowest first.
  const rows = [...result.rows].sort((a, b) => a.points - b.points);
  return rows.map((row, i) => (
    <Animated.View key={row.id} entering={FadeInDown.delay(80 * i)} style={styles.row}>
      <View style={styles.rowTop}>
        <Text style={styles.name} numberOfLines={1}>
          {/* Crown for the round winner */}
          {row.id === result.winnerId ? '👑 ' : ''}
          {row.name}
        </Text>
        <Text style={[styles.points, row.points === 0 && { color: colors.mint }]}>+{row.points}</Text>
        <Text style={styles.total}>{row.total}</Text>
      </View>
      <View style={styles.cards}>
        {row.hand.length === 0 ? (
          <Text style={styles.empty}>No cards left</Text>
        ) : (
          // Every leftover card with the points it cost
          row.hand.map((c) => (
            <View key={c.id} style={styles.chip}>
              <Text style={[styles.chipText, { color: suitColor(c.suit) }]}>{cardLabel(c)}</Text>
              <Text style={styles.chipPts}>{cardPoints(c)}</Text>
            </View>
          ))
        )}
      </View>
      <ScoreBar score={row.total} height={4} />
      {/* Only for players who were just knocked out */}
      {row.eliminated && <Text style={styles.elim}>Reached {TARGET_SCORE} – eliminated</Text>}
      {/* Round winner above 502: explain why they are still in the game */}
      {!row.eliminated && row.total >= TARGET_SCORE && (
        <Text style={styles.safe}>Over {TARGET_SCORE}, but safe – won this round</Text>
      )}
    </Animated.View>
  ));
}

export default function RoundSummary({ result }) {
  return (
    <View>
      <View style={styles.header}>
        <Text style={[styles.hcell, { flex: 1, textAlign: 'left' }]}>Player</Text>
        <Text style={styles.hcell}>Round</Text>
        <Text style={[styles.hcell, { width: 50 }]}>Total</Text>
      </View>
      <ResultRows result={result} />
    </View>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  header: { flexDirection: 'row', paddingHorizontal: 12, marginBottom: 6 },
  hcell: { color: colors.textDim, fontSize: font.tiny, fontWeight: '800', width: 56, textAlign: 'right', textTransform: 'uppercase' },
  row: { backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, marginBottom: 8 },
  rowTop: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1, color: colors.text, fontWeight: '800', fontSize: font.body },
  points: { width: 56, textAlign: 'right', color: colors.coral, fontWeight: '800' },
  total: { width: 50, textAlign: 'right', color: colors.text, fontWeight: '900' },
  cards: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 8 },
  empty: { color: colors.mint, fontSize: font.small, fontWeight: '700' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardFace,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginRight: 5,
    marginBottom: 5,
  },
  chipText: { fontWeight: '800', fontSize: font.small },
  chipPts: { color: '#8A829E', fontSize: 10, marginLeft: 4, fontWeight: '700' },
  safe: { color: colors.amber, fontSize: font.small, fontWeight: '800', marginTop: 6 },
  elim: { color: colors.coral, fontSize: font.small, fontWeight: '800', marginTop: 6 },
});
