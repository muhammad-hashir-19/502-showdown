// PlayingCard.js
// Draws one card (face up or face down). Playable cards in your hand lift up,
// and a card shakes when you try an illegal move. Built only from Views and
// Text – no image assets.

import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { SUIT_SYMBOL, isAceOfSpades, isSevenOfHearts } from '../game/cards';
import { colors, suitColor } from '../theme';

// Small tag shown on special cards so their effect is obvious at a glance.
// Returns the tag text, or null for a normal card (null draws nothing).
function specialTag(card) {
  if (isSevenOfHearts(card)) return 'WIN';
  if (isAceOfSpades(card)) return '+5';
  if (card.rank === '2') return '+2';
  if (card.rank === '8') return 'SKIP';
  if (card.rank === 'J') return 'WILD';
  return null;
}

// PROPS (with default values):
//   card      the card object          width     size in pixels
//   faceDown  show the back            playable  lift up with an amber border
//   dimmed    darken it                onPress   called when tapped
//   shakeKey  change this number to make the card shake
export default function PlayingCard({
  card,
  width = 70,
  faceDown = false,
  playable = false,
  dimmed = false,
  onPress,
  shakeKey = 0,
  style,
}) {
  // Real playing cards are about 1.4 times taller than wide.
  const height = Math.round(width * 1.42);
  // Shared values live on the UI thread, so these animations stay smooth.
  const lift = useSharedValue(0);
  const shake = useSharedValue(0);

  // When "playable" changes, spring up 10 pixels or back down.
  useEffect(() => {
    lift.value = withSpring(playable ? -10 : 0, { damping: 14, stiffness: 180 });
  }, [playable, lift]);

  useEffect(() => {
    // 0 means "never shaken yet".
    if (!shakeKey) return;
    // Left, right, left, right, centre: a quick wobble for an illegal move.
    shake.value = withSequence(
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 60 }),
      withTiming(-6, { duration: 60 }),
      withTiming(6, { duration: 60 }),
      withTiming(0, { duration: 50 })
    );
  }, [shakeKey, shake]);

  // Connects the shared values to the card's position.
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.value }, { translateX: shake.value }],
  }));

  const r = width / 70; // scale factor for text sizes
  // Choose what to draw: the purple back or the white face.
  const body = faceDown ? (
    <LinearGradient
      colors={[colors.cardBackA, colors.cardBackB]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.card, { width, height, borderRadius: 8 * r }]}
    >
      <View style={[styles.backInner, { borderRadius: 6 * r }]}>
        <Text style={[styles.backMark, { fontSize: 18 * r }]}>502</Text>
      </View>
    </LinearGradient>
  ) : (
    <View
      style={[
        styles.card,
        styles.face,
        { width, height, borderRadius: 8 * r },
        playable && styles.playable,
      ]}
    >
      {/* Rank and suit in the top-left corner */}
      <View style={styles.corner}>
        <Text style={[styles.rank, { color: suitColor(card.suit), fontSize: 15 * r }]}>{card.rank}</Text>
        <Text style={[styles.cornerSuit, { color: suitColor(card.suit), fontSize: 12 * r }]}>
          {SUIT_SYMBOL[card.suit]}
        </Text>
      </View>
      <Text style={[styles.center, { color: suitColor(card.suit), fontSize: 30 * r }]}>
        {SUIT_SYMBOL[card.suit]}
      </Text>
      {/* Tag such as +2 or WILD, only on special cards */}
      {specialTag(card) && (
        <View style={[styles.tag, { borderRadius: 4 * r }]}>
          <Text style={[styles.tagText, { fontSize: 8 * r }]}>{specialTag(card)}</Text>
        </View>
      )}
      {/* Dark overlay; pointerEvents="none" lets taps pass through it */}
      {dimmed && <View pointerEvents="none" style={[styles.shade, { borderRadius: 8 * r }]} />}
    </View>
  );

  // Text for screen readers (accessibility).
  const label = faceDown ? 'Face-down card' : `${card.rank} of ${card.suit}`;
  return (
    <Animated.View style={[animated, style]}>
      {/* Only tappable if the parent passed an onPress function */}
      {onPress ? (
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}>
          {body}
        </Pressable>
      ) : (
        body
      )}
    </Animated.View>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  face: {
    backgroundColor: colors.cardFace,
    borderWidth: 1,
    borderColor: colors.cardEdge,
  },
  playable: {
    borderColor: colors.amber,
    borderWidth: 2,
  },
  // Darkens cards you can't play right now (an overlay, so overlapping
  // cards don't show through like they would with opacity).
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,14,40,0.38)' },
  corner: { position: 'absolute', top: 4, left: 6, alignItems: 'center' },
  rank: { fontWeight: '800' },
  cornerSuit: { marginTop: -3 },
  center: { fontWeight: '700' },
  tag: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    backgroundColor: colors.cardBlack,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  tagText: { color: colors.amber, fontWeight: '900', letterSpacing: 0.5 },
  backInner: {
    position: 'absolute',
    top: 5,
    left: 5,
    right: 5,
    bottom: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backMark: { color: 'rgba(255,255,255,0.85)', fontWeight: '900', transform: [{ rotate: '-20deg' }] },
});
