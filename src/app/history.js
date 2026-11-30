// history.js – Score history screen (bonus task)
// Lists past games loaded from Firebase Firestore (or from the device when
// offline / not configured): date, winner, rounds and every player's score.

import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import AppButton from '../components/AppButton';
import ConfirmDialog from '../components/ConfirmDialog';
import { clearHistory, isFirebaseConfigured, loadHistory } from '../services/history';
import { colors, font, radius } from '../theme';

// Turns '2026-11-30T14:44:22Z' into a readable local date. Bad dates give a safe text.
function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown date';
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// 259 seconds -> '4m 19s'.  sec = 0 is a default value.
function formatDuration(sec = 0) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m}m ${s}s` : `${s}s`;
}

export default function History() {
  // games = the list to show; source = 'cloud' or 'device'
  const [games, setGames] = useState([]);
  const [source, setSource] = useState('device');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // useCallback keeps the same function between renders, so the effect below
  // does not run again and again.
  const load = useCallback(async () => {
    try {
      // await pauses here until Firestore (or the device) answers.
      const res = await loadHistory();
      setGames(res.games);
      setSource(res.source);
      setError(res.error ?? null);
    } catch (e) {
      setError(e?.message || 'Could not load history');
    // finally runs whether it worked or failed: always stop the spinners.
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload every time the screen is opened.
  // useFocusEffect runs whenever this screen comes into view, not only the first time.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Statistics. youWon is null for pass-and-play games, so those are left out of the win rate.
  const wins = games.filter((g) => g.youWon === true).length;
  const solo = games.filter((g) => g.youWon !== null && g.youWon !== undefined).length;

  // Loading: show a spinner instead of the list.
  if (loading) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator color={colors.amber} size="large" />
        <Text style={styles.muted}>Loading history…</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {/* FlatList draws only the rows near the screen, so long lists stay fast */}
      <FlatList
        data={games}
        // A unique key for each row
        keyExtractor={(g, i) => g.cloudId || g.localId || String(i)}
        contentContainerStyle={styles.list}
        // Pull down to refresh
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.amber} />}
        // Shown above the rows: totals and where the data came from
        ListHeaderComponent={
          <View>
            <View style={styles.stats}>
              <Stat label="Games" value={games.length} />
              <Stat label="Your wins" value={wins} />
              <Stat label="Win rate" value={solo ? `${Math.round((wins / solo) * 100)}%` : '–'} />
            </View>
            <Text style={styles.source}>
              {source === 'cloud' ? '☁️ Synced with Firebase' : isFirebaseConfigured ? '📱 Offline – showing games saved on this device' : '📱 Saved on this device (Firebase not configured)'}
            </Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        }
        // Shown when there are no games
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🃏</Text>
            <Text style={styles.emptyTitle}>No games yet</Text>
            <Text style={styles.muted}>Finish a game and it will show up here.</Text>
            <AppButton title="Play now" onPress={() => router.replace('/setup')} style={{ marginTop: 16 }} />
          </View>
        }
        // How to draw ONE game. "item" is that game's record
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 60)} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.date}>{formatDate(item.playedAt)}</Text>
                <Text style={styles.meta}>
                  {item.rounds} rounds · {item.playerCount} players · {formatDuration(item.durationSec)}
                  {item.mode === 'pass-and-play' ? ' · pass-and-play' : ''}
                </Text>
              </View>
              {item.youWon !== null && item.youWon !== undefined && (
                <View style={[styles.result, { backgroundColor: item.youWon ? colors.mint : colors.coral }]}>
                  <Text style={styles.resultText}>{item.youWon ? 'WON' : 'LOST'}</Text>
                </View>
              )}
            </View>
            {/* Final table of this game. "|| []" protects against a missing list */}
            {(item.standings || []).map((s) => (
              <View key={`${s.place}-${s.name}`} style={styles.line}>
                <Text style={styles.place}>{s.place === 1 ? '👑' : `#${s.place}`}</Text>
                <Text style={[styles.player, s.isHuman && { color: colors.amber }]} numberOfLines={1}>
                  {s.avatar ?? '🙂'} {s.name}
                </Text>
                <Text style={styles.out}>{s.eliminatedInRound ? `out R${s.eliminatedInRound}` : ''}</Text>
                <Text style={styles.score}>{s.score}</Text>
              </View>
            ))}
          </Animated.View>
        )}
        // Shown under the rows
        ListFooterComponent={
          games.length ? (
            <AppButton title="Clear history" variant="secondary" small onPress={() => setConfirmClear(true)} style={{ marginTop: 8 }} />
          ) : null
        }
      />
      <ConfirmDialog
        visible={confirmClear}
        title="Clear all history?"
        message="This deletes every saved game for this device. It can't be undone."
        confirmText="Delete"
        danger
        onCancel={() => setConfirmClear(false)}
        // Delete everything for this device, then load the (now empty) list again
        onConfirm={async () => {
          setConfirmClear(false);
          setLoading(true);
          await clearHistory();
          load();
        }}
      />
    </View>
  );
}

// Small helper component for one number box.
function Stat({ label, value }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 640, alignSelf: 'center' },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 14, alignItems: 'center' },
  statValue: { color: colors.amber, fontSize: font.title, fontWeight: '900' },
  statLabel: { color: colors.textMuted, fontSize: font.tiny, fontWeight: '700', marginTop: 2, textTransform: 'uppercase' },
  source: { color: colors.textMuted, fontSize: font.small, marginVertical: 12, textAlign: 'center' },
  error: { color: colors.coral, fontSize: font.small, textAlign: 'center', marginBottom: 8 },
  muted: { color: colors.textMuted, marginTop: 8, textAlign: 'center' },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyIcon: { fontSize: 48 },
  emptyTitle: { color: colors.text, fontSize: font.heading, fontWeight: '900', marginTop: 8 },
  card: { backgroundColor: colors.bgSoft, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  date: { color: colors.text, fontWeight: '800', fontSize: font.body },
  meta: { color: colors.textDim, fontSize: font.tiny, marginTop: 2 },
  result: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  resultText: { color: '#10091F', fontWeight: '900', fontSize: font.tiny, letterSpacing: 1 },
  line: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  place: { width: 32, color: colors.textMuted, fontWeight: '800', fontSize: font.small },
  player: { flex: 1, color: colors.text, fontWeight: '700' },
  out: { color: colors.textDim, fontSize: font.tiny, marginRight: 10 },
  score: { color: colors.text, fontWeight: '900', width: 44, textAlign: 'right' },
});
