// AppButton.js
// The app's standard button: springs down slightly when pressed.
// variants: 'primary' (amber), 'secondary' (outlined), 'danger' (coral), 'ghost'.

import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { colors, radius, font } from '../theme';

// Reusable button: the parent passes the text, a variant and what to do (onPress).
export default function AppButton({ title, onPress, variant = 'primary', icon, disabled, style, small }) {
  // 1 = normal size. Pressing shrinks it to 0.95.
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={[animated, style]}>
      <Pressable
        // A disabled button has no action at all
        onPress={disabled ? undefined : onPress}
        // Finger down: shrink. Finger up: grow back. (.set() changes a shared value)
        onPressIn={() => scale.set(withSpring(0.95))}
        onPressOut={() => scale.set(withSpring(1))}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!disabled }}
        // Style array: later styles win. styles[variant] picks styles.primary, styles.danger...
        style={[styles.base, small && styles.small, styles[variant], disabled && styles.disabled]}
      >
        <Text style={[styles.text, small && styles.smallText, variant === 'primary' && styles.primaryText]}>
          {icon ? `${icon}  ` : ''}
          {title}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  base: {
    paddingVertical: 14,
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { paddingVertical: 9, paddingHorizontal: 16 },
  primary: { backgroundColor: colors.amber },
  secondary: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  danger: { backgroundColor: colors.coral },
  ghost: { backgroundColor: 'transparent' },
  disabled: { opacity: 0.4 },
  text: { color: colors.text, fontSize: font.body, fontWeight: '800', letterSpacing: 0.3 },
  smallText: { fontSize: font.small },
  primaryText: { color: '#2A1A00' },
});
