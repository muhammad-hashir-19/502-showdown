// ConfirmDialog.js
// A yes/no pop-up (React Native's Alert does nothing on web, so we use our own).

import { StyleSheet, View } from 'react-native';
import Sheet from './Sheet';
import AppButton from './AppButton';

// The parent decides what happens through onConfirm / onCancel.
export default function ConfirmDialog({ visible, title, message, confirmText = 'Yes', onConfirm, onCancel, danger }) {
  return (
    <Sheet visible={visible} title={title} subtitle={message} onRequestClose={onCancel}>
      {/* Two buttons side by side; flex: 1 gives them equal width */}
      <View style={styles.row}>
        <AppButton title="Cancel" variant="secondary" onPress={onCancel} style={styles.btn} />
        <AppButton title={confirmText} variant={danger ? 'danger' : 'primary'} onPress={onConfirm} style={styles.btn} />
      </View>
    </Sheet>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  btn: { flex: 1, marginHorizontal: 4 },
});
