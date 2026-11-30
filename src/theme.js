// theme.js
// One place for the app's colours, spacing and type sizes so every screen
// looks consistent. Visual direction: a midnight "card club" – deep ink
// background, teal felt table, warm amber highlights.

// To restyle the whole app, change the values here. Every screen imports this object.
export const colors = {
  // Backgrounds, from darkest to lightest
  bg: '#0E0B1A',
  bgSoft: '#1A1530',
  surface: '#221C3D',
  surfaceHigh: '#2E2652',
  border: '#3B3266',

  // The teal table (used as a gradient from top to bottom)
  feltTop: '#0F5257',
  feltBottom: '#0A3237',
  feltEdge: '#1C7A7F',

  // Text, from brightest to dimmest
  text: '#F5F1FF',
  textMuted: '#A9A0CC',
  textDim: '#6E6596',

  // Accents: amber = your turn / main button, coral = penalty, mint = good
  amber: '#FFB547',
  amberDeep: '#E08A00',
  coral: '#FF5C7A',
  mint: '#3DDC97',
  sky: '#59B8FF',

  // Playing cards
  cardFace: '#FFFBF2',
  cardEdge: '#E4DCC8',
  cardRed: '#D7263D',
  cardBlack: '#1B1830',
  cardBackA: '#5B3FD9',
  cardBackB: '#2B1A7A',
};

// Red for Hearts and Diamonds, black for Spades and Clubs.
export const suitColor = (suit) => (suit === 'H' || suit === 'D' ? colors.cardRed : colors.cardBlack);

// Corner roundness. 'pill' is a huge number, which makes a fully rounded shape.
export const radius = { sm: 8, md: 14, lg: 22, pill: 999 };

// Spacing helper: space(2) = 8. Keeps gaps in multiples of 4.
export const space = (n) => n * 4;

// Font sizes
export const font = {
  hero: 44,
  title: 26,
  heading: 19,
  body: 15,
  small: 13,
  tiny: 11,
};

// Avatar choices for players (plain emoji, no image assets needed).
export const AVATARS = ['🦊', '🐼', '🦉', '🐯', '🐙', '🦄', '🐸', '🐺', '🦁', '🐨'];

// Names given to computer players on the setup screen.
export const BOT_NAMES = ['Nova', 'Rook', 'Pixel', 'Juniper', 'Blaze', 'Echo', 'Maple', 'Orion'];
