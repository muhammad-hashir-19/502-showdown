// rules.js – How to play
// A short, scrollable summary of the 502 rules and the scoring table, built
// from the same card helpers the engine uses.

import { ScrollView, StyleSheet, Text, View } from 'react-native';
import PlayingCard from '../components/PlayingCard';
import { makeCard, cardPoints } from '../game/cards';
import { colors, font, radius } from '../theme';

// The content is data: [card to show, title, explanation]. The screen loops over it.
const SPECIALS = [
  [makeCard('J', 'C'), 'Jack – wild', 'Play on anything, then name the suit the next player must follow.'],
  [makeCard('7', 'H'), '7♥ – instant win', 'Play on anything. The round ends at once and you win it (your other cards still count).'],
  [makeCard('2', 'D'), '2 – draw two', 'Next player draws 2 – unless they add another 2. It stacks: 2, 4, 6, 8…'],
  [makeCard('A', 'S'), 'A♠ – draw five', 'Next player draws 5 – unless they pass it on with another Ace. It never grows.'],
  [makeCard('8', 'S'), '8 – skip', 'Next player loses their turn – unless they pass the skip on with an 8.'],
];

// [example cards, label]. The points shown come from cardPoints(), the same function
// the engine uses, so this page cannot disagree with the real scoring.
const POINTS = [
  [[makeCard('7', 'H'), makeCard('A', 'S')], '7♥, A♠'],
  [[makeCard('2', 'C'), makeCard('8', 'D'), makeCard('J', 'H')], '2, 8, Jack'],
  [[makeCard('A', 'H')], 'Other Aces'],
  [[makeCard('10', 'S'), makeCard('Q', 'H'), makeCard('K', 'C')], '10, Q, K'],
  [[makeCard('3', 'D'), makeCard('9', 'C')], '3–6, 9, other 7s'],
];

// children = whatever is written between <Section> and </Section>.
function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.h2}>{title}</Text>
      {children}
    </View>
  );
}

// One bullet line.
const Bullet = ({ children }) => (
  <View style={styles.bullet}>
    <Text style={styles.dot}>•</Text>
    <Text style={styles.p}>{children}</Text>
  </View>
);

export default function Rules() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.lead}>
        Be the first to empty your hand each round. Cards left in your hand become penalty points. Reach 502 and you’re out – the last player under 502 wins.
      </Text>

      <Section title="Each round">
        <Bullet>Everyone gets 7 cards. One card is turned up to start the discard pile (never a 2, Jack, Ace or 7♥).</Bullet>
        <Bullet>The winner of the last round goes first. Play always moves in the same direction.</Bullet>
      </Section>

      <Section title="Your turn – do one thing">
        <Bullet>Play a card that matches the top card by suit or value, or</Bullet>
        <Bullet>Draw one card. Your turn ends – you can’t play it until next turn. You may draw even if you could play.</Bullet>
      </Section>

      <Section title="Special cards">
        {/* One row per special card */}
        {SPECIALS.map(([card, title, text]) => (
          <View key={card.id} style={styles.special}>
            <PlayingCard card={card} width={46} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.h3}>{title}</Text>
              <Text style={styles.p}>{text}</Text>
            </View>
          </View>
        ))}
        <View style={styles.note}>
          <Text style={styles.noteText}>
            Penalties come first: when a 2, A♠ or 8 is waiting for you, you may only answer with the same kind of card or accept it. A Jack or 7♥ can’t cancel it.
          </Text>
        </View>
      </Section>

      <Section title="Ending a round">
        <Bullet>The round ends when someone plays their last card, or plays the 7♥.</Bullet>
        <Bullet>Going out on a 2 or A♠? The next player still draws the penalty and can’t answer it.</Bullet>
        <Bullet>If the draw pile runs out, the discards (except the top card) are reshuffled.</Bullet>
      </Section>

      <Section title="Scoring">
        {/* One row per point value */}
        {POINTS.map(([cards, label]) => (
          <View key={label} style={styles.pointRow}>
            <View style={styles.pointCards}>
              {cards.map((c, i) => (
                <PlayingCard key={c.id} card={c} width={30} style={{ marginLeft: i ? -10 : 0 }} />
              ))}
            </View>
            <Text style={[styles.p, { flex: 1 }]}>{label}</Text>
            <Text style={styles.pts}>{cardPoints(cards[0])}</Text>
          </View>
        ))}
      </Section>

      <Section title="Elimination">
        <Bullet>Scores carry over. After each round, anyone at 502 or more is eliminated.</Bullet>
        <Bullet>The round’s winner is never eliminated in that round, even past 502.</Bullet>
        <Bullet>If only one player is still under 502, that player wins the game at once.</Bullet>
        <Bullet>If everyone left crosses 502 together, the lowest total wins.</Bullet>
      </Section>
    </ScrollView>
  );
}

// -------------------------------------------------------------- styles
// Looks only (colours, spacing, sizes) - no game logic below this line.
// StyleSheet.create is React Native's version of a CSS file: each key is a "class".
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 48, width: '100%', maxWidth: 640, alignSelf: 'center' },
  lead: { color: colors.text, fontSize: font.body + 1, lineHeight: 23, fontWeight: '600' },
  section: { marginTop: 24 },
  h2: { color: colors.amber, fontSize: font.heading, fontWeight: '900', marginBottom: 10 },
  h3: { color: colors.text, fontSize: font.body, fontWeight: '800', marginBottom: 2 },
  p: { color: colors.textMuted, fontSize: font.body, lineHeight: 21, flexShrink: 1 },
  bullet: { flexDirection: 'row', marginBottom: 6 },
  dot: { color: colors.amber, marginRight: 8, fontSize: font.body, lineHeight: 21 },
  special: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, padding: 10, marginBottom: 8 },
  note: { backgroundColor: 'rgba(255,92,122,0.12)', borderLeftWidth: 3, borderLeftColor: colors.coral, padding: 12, borderRadius: radius.sm, marginTop: 4 },
  noteText: { color: colors.text, fontSize: font.small, lineHeight: 19 },
  pointRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.surface },
  pointCards: { flexDirection: 'row', width: 90 },
  pts: { color: colors.text, fontWeight: '900', fontSize: font.heading, width: 48, textAlign: 'right' },
});
