// savedGame.js – Resume a game
// Keeps ONE unfinished game on the device (AsyncStorage).
//   saveProgress()  called by game.js after every move
//   loadProgress()  called by the Home screen (to show Resume) and by game.js
//   clearProgress() called when the game is over
//
// This works because the whole game is one plain object (see engine.js):
// turn it into JSON text to save it, parse the text to get it back.

import AsyncStorage from '@react-native-async-storage/async-storage';

const SAVE_KEY = '502:savedGame';

// Every save / clear waits for the one before it, so an older save can never
// land after a newer one (or after a clear).
let queue = Promise.resolve();
function enqueue(task) {
  queue = queue.then(task).catch(() => {}); // a storage error must not stop the game
  return queue;
}

// config = players and difficulty (needed for Restart), state = the engine's state object
export function saveProgress(config, state) {
  const text = JSON.stringify({ config, state, savedAt: Date.now() });
  return enqueue(() => AsyncStorage.setItem(SAVE_KEY, text));
}

export function clearProgress() {
  return enqueue(() => AsyncStorage.removeItem(SAVE_KEY));
}

// Returns { config, state } or null if there is nothing (valid) to resume.
export async function loadProgress() {
  await queue; // let a save that is still running finish first
  try {
    const saved = JSON.parse(await AsyncStorage.getItem(SAVE_KEY));
    const ok =
      saved &&
      Array.isArray(saved.config?.players) &&
      Array.isArray(saved.state?.players) &&
      saved.state.players.some((p) => p.isHuman) &&
      ['playing', 'roundOver'].includes(saved.state.phase);
    if (!ok) return null;
    // Move the start time forward by the time spent away, so the game's
    // duration in History does not count it.
    const away = Math.max(0, Date.now() - saved.savedAt);
    return { config: saved.config, state: { ...saved.state, startedAt: saved.state.startedAt + away } };
  } catch {
    return null; // damaged save: behave as if there is none
  }
}
