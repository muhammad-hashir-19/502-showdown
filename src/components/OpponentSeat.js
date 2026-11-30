// OpponentSeat.js
// One player's seat at the top of the table: avatar, name, how many cards
// they hold (cards stay hidden), score toward 502. The seat whose turn it is
// glows with a pulsing ring.

import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import ScoreBar from './ScoreBar';
import { colors, radius, font } from '../theme';

// player = the player object, active = it is their turn, thinking = it is a bot's turn.
// Note: only hand.length is used, so the cards themselves stay secret.
export default function OpponentSeat({ player, active, thinking }) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    // Active: pulse forever (-1). Not active: stop the animation and fade out.
    if (active) {
      pulse.value = withRepeat(
        withSequence(withTiming(1, { duration: 650 }), withTiming(0, { duration: 650 })),
        -1
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 200 });
    }
  }, [active, pulse]);

  // The pulse (0 to 1) changes the ring's transparency and size.
  const ring = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.65,
    transform: [{ scale: 1 + pulse.value * 0.08 }],
  }));

  const count = player.hand.length;
  // Draw at most 6 little card backs; the badge shows the real number.
  const fan = Math.min(count, 6);

  return (
    <View style={[styles.seat, player.eliminated && styles.out]}>
      <View style={styles.avatarWrap}>
        {active && <Animated.View style={[styles.ring, ring]} />}
        <View style={[styles.avatar, active && styles.avatarActive]}>
          <Text style={styles.avatarText}>{player.avatar || player.name[0]}</Text>
        </View>
        {!player.eliminated && (
          <View style={styles.countBadge}>
            <Text style={styles.countText}>{count}</Text>
          </View>
        )}
      </View>
      <Text style={styles.name} numberOfLines={1}>
        {player.name}
      </Text>
      {player.eliminated ? (
        <Text style={styles.outText}>OUT</Text>
      ) : (
        <View style={styles.fan}>
          {/* Make "fan" small cards, each rotated a little more than the last */}
          {Array.from({ length: fan }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.mini,
                { marginLeft: i === 0 ? 0 : -9, transform: [{ rotate: `${(i - (fan - 1) / 2) * 7}deg` }] },
              ]}
            />
          ))}
        </View>
      )}
      {/* Shows "thinking…" or the score */}
      <Text style={styles.score}>{thinking ? 'thinking…' : `${player.score} pts`}</Text>
      <View style={{ width: '100%' }}>
        <ScoreBar score={player.score} height={4} />
      </View>
    </View>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  seat: {
    width: 84,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    marginHorizontal: 4,
    borderRadius: radius.md,
    backgroundColor: 'rgba(14,11,26,0.45)',
  },
  out: { opacity: 0.4 },
  avatarWrap: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 3,
    borderColor: colors.amber,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarActive: { backgroundColor: colors.amberDeep },
  avatarText: { fontSize: 22, color: colors.text },
  countBadge: {
    position: 'absolute',
    right: -4,
    bottom: -2,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.feltBottom,
  },
  countText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  name: { color: colors.text, fontSize: font.small, fontWeight: '700', marginTop: 4, maxWidth: 76 },
  fan: { flexDirection: 'row', height: 18, marginTop: 4 },
  mini: {
    width: 12,
    height: 17,
    borderRadius: 2,
    backgroundColor: colors.cardBackA,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  outText: { color: colors.coral, fontWeight: '900', fontSize: font.small, marginTop: 4, height: 18 },
  score: { color: colors.textMuted, fontSize: font.tiny, marginVertical: 3 },
});
