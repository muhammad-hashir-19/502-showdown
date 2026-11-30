// SuitPicker.js
// Shown after you tap a Jack: pick the suit the next player must follow.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Sheet from './Sheet';
import AppButton from './AppButton';
import { SUITS, SUIT_NAME, SUIT_SYMBOL } from '../game/cards';
import { colors, radius, suitColor } from '../theme';

// onPick(suit) and onCancel() are callbacks: they tell game.js what was chosen.
export default function SuitPicker({ visible, onPick, onCancel, hand = [] }) {
  return (
    <Sheet visible={visible} title="Name a suit" subtitle="The next player must follow it" onRequestClose={onCancel}>
      <View style={styles.grid}>
        {/* One button per suit */}
        {SUITS.map((s) => {
          // How many cards of this suit you hold (Jacks not counted), to help you choose.
          const held = hand.filter((c) => c.suit === s && c.rank !== 'J').length;
          return (
            <Pressable key={s} onPress={() => onPick(s)} style={styles.suit} accessibilityRole="button" accessibilityLabel={SUIT_NAME[s]}>
              <Text style={[styles.symbol, { color: suitColor(s) }]}>{SUIT_SYMBOL[s]}</Text>
              <Text style={styles.name}>{SUIT_NAME[s]}</Text>
              <Text style={styles.held}>{held} in hand</Text>
            </Pressable>
          );
        })}
      </View>
      <AppButton title="Cancel" variant="ghost" onPress={onCancel} />
    </Sheet>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 8 },
  suit: {
    width: '48%',
    backgroundColor: colors.cardFace,
    borderRadius: radius.md,
    alignItems: 'center',
    paddingVertical: 14,
    marginBottom: 12,
  },
  symbol: { fontSize: 38, fontWeight: '700' },
  name: { color: colors.cardBlack, fontWeight: '800', marginTop: 2 },
  held: { color: '#7A7290', fontSize: 11, marginTop: 2 },
});
