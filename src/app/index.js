// index.js – Home screen
// Title with a floating fan of cards, and buttons to start a game, open the
// score history or read the rules.

import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import PlayingCard from '../components/PlayingCard';
import AppButton from '../components/AppButton';
import { makeCard } from '../game/cards';
import { loadProgress } from '../services/savedGame';
import { colors, font } from '../theme';

// The five cards shown as decoration on the home screen.
const HERO_CARDS = [makeCard('2', 'C'), makeCard('J', 'D'), makeCard('7', 'H'), makeCard('A', 'S'), makeCard('8', 'H')];

export default function Home() {
  // An unfinished game, if there is one. Checked every time Home comes into view.
  const [saved, setSaved] = useState(null);
  useFocusEffect(
    useCallback(() => {
      let open = true;
      loadProgress().then((s) => open && setSaved(s));
      return () => {
        open = false;
      };
    }, [])
  );

  // Shared value: a number that lives on the UI thread, so animating it does not re-render React.
  const float = useSharedValue(0);
  // Runs once when the screen opens. withRepeat(..., -1) = repeat forever: up, then down.
  useEffect(() => {
    float.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.sin) })
      ),
      -1
    );
  }, [float]);
  // Turns the shared value (0 to 1) into a style: moves up by 8 pixels and back.
  const floating = useAnimatedStyle(() => ({ transform: [{ translateY: -8 * float.value }] }));

  return (
    <LinearGradient colors={[colors.bg, '#1B1238', colors.bg]} style={styles.fill}>
      <SafeAreaView style={styles.safe}>
        {/* The floating fan of cards. Each card is rotated by its distance from the middle one */}
        <Animated.View style={[styles.fan, floating]}>
          {HERO_CARDS.map((c, i) => (
            // Each card appears 100 ms after the previous one (delay(100 * i))
            <Animated.View key={c.id} entering={FadeInUp.delay(100 * i).springify()} style={{ marginLeft: i === 0 ? 0 : -34 }}>
              <View style={{ transform: [{ rotate: `${(i - 2) * 12}deg` }, { translateY: Math.abs(i - 2) * 10 }] }}>
                <PlayingCard card={c} width={74} />
              </View>
            </Animated.View>
          ))}
        </Animated.View>

        {/* Title block */}
        <Animated.View entering={FadeInDown.delay(250)} style={styles.titleBlock}>
          <Text style={styles.kicker}>THE SHEDDING CARD GAME</Text>
          <Text style={styles.title}>
            502<Text style={styles.titleAccent}> Showdown</Text>
          </Text>
          <Text style={styles.tagline}>Empty your hand first. Stay under 502. Outlast everyone.</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(400)} style={styles.buttons}>
          {/* router.push adds the new screen on top, so Back returns here */}
          {/* Resume appears only when an unfinished game is saved on this device */}
          {saved && (
            <View>
              <AppButton
                title="Resume game"
                icon="▶"
                onPress={() => router.push({ pathname: '/game', params: { resume: '1' } })}
              />
              <Text style={styles.resumeNote}>
                Round {saved.state.round} · starting a new game replaces it
              </Text>
            </View>
          )}
          <AppButton
            title={saved ? 'New game' : 'Play'}
            icon={saved ? '＋' : '▶'}
            variant={saved ? 'secondary' : 'primary'}
            onPress={() => router.push('/setup')}
          />
          <AppButton title="Score history" icon="🏆" variant="secondary" onPress={() => router.push('/history')} />
          <AppButton title="How to play" icon="📖" variant="secondary" onPress={() => router.push('/rules')} />
        </Animated.View>
      </SafeAreaView>
    </LinearGradient>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  fill: { flex: 1 },
  safe: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  fan: { flexDirection: 'row', marginBottom: 36, height: 130, alignItems: 'center' },
  titleBlock: { alignItems: 'center', marginBottom: 36 },
  kicker: { color: colors.amber, fontSize: font.tiny, letterSpacing: 3, fontWeight: '800' },
  title: { color: colors.text, fontSize: font.hero, fontWeight: '900', marginTop: 6, textAlign: 'center' },
  titleAccent: { color: colors.amber },
  tagline: { color: colors.textMuted, fontSize: font.body, textAlign: 'center', marginTop: 8, maxWidth: 300 },
  resumeNote: { color: colors.textMuted, fontSize: font.small, textAlign: 'center', marginTop: 6 },
  buttons: { width: '100%', maxWidth: 340, gap: 12 },
});
