// Sheet.js
// A reusable pop-up panel (built on React Native's Modal) that fades in.
// Used for the suit picker, round summary, game over and confirm
// dialogs so all pop-ups look the same.

import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, font } from '../theme';

// children = the content the parent puts inside the pop-up.
export default function Sheet({ visible, title, subtitle, children, onRequestClose, scroll }) {
  // Pick the container: ScrollView for long content, View for short.
  const Body = scroll ? ScrollView : View;
  return (
    // Modal draws above everything. onRequestClose handles Android's back button.
    // animationType="fade" is the Modal's own (native) fade. The content inside is
    // shown directly, with no Reanimated "entering" animations: on Android those
    // sometimes never start inside a Modal, which left the panel or its rows invisible.
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose} statusBarTranslucent>
      {visible && (
        <View style={styles.backdrop}>
          <View style={styles.panel}>
            {title ? <Text style={styles.title}>{title}</Text> : null}
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            <Body style={scroll ? { maxHeight: 420 } : null} contentContainerStyle={scroll ? { paddingBottom: 4 } : null}>
              {children}
            </Body>
          </View>
        </View>
      )}
    </Modal>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5,3,12,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  panel: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.bgSoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
  },
  title: { color: colors.text, fontSize: font.title, fontWeight: '900', textAlign: 'center' },
  subtitle: { color: colors.textMuted, fontSize: font.body, textAlign: 'center', marginTop: 6, marginBottom: 12 },
});
