// ScoreBar.js
// A thin bar showing how close a player is to the 502 elimination line.
// Turns from mint → amber → coral as the score climbs, and animates its width.

import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { TARGET_SCORE } from '../game/engine';
import { colors } from '../theme';

export default function ScoreBar({ score, height = 5 }) {
  // Part of the way to 502, from 0 to 1 (never above 1, so the bar cannot overflow).
  const ratio = Math.min(score / TARGET_SCORE, 1);
  const progress = useSharedValue(0);

  useEffect(() => {
    // Animate to the new width in 0.7 seconds.
    progress.value = withTiming(ratio, { duration: 700 });
  }, [ratio, progress]);

  // Width as a percentage, e.g. 0.5 -> '50%'.
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  // Below 50% green, below 80% amber, otherwise red.
  const color = ratio < 0.5 ? colors.mint : ratio < 0.8 ? colors.amber : colors.coral;

  return (
    <View style={[styles.track, { height, borderRadius: height }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color, borderRadius: height }, fill]} />
    </View>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  track: { width: '100%', backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  fill: { height: '100%' },
});
