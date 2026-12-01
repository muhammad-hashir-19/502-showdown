// history.js
// Saves finished games and loads them for the History screen.
//
// Every game is saved to Firestore (collection "games") when Firebase is
// configured, AND to AsyncStorage on the device as a backup, so history still
// works offline. Each device gets a random id so it only sees its own games.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, deleteDoc, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase';

// Names of the two saved items on the device, and of the Firestore collection.
const LOCAL_KEY = '502:history';
const DEVICE_KEY = '502:deviceId';
const COLLECTION = 'games';

// Firestore calls can hang without network – give up after a few seconds.
function withTimeout(promise, ms = 8000) {
  // Promise.race: whichever finishes first wins, the request or the timer.
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Request timed out')), ms)),
  ]);
}

// DEVICE ID: there is no login, so a random id stands in for "this user".
// Created once, then read from the device every time.
export async function getDeviceId() {
  try {
    let id = await AsyncStorage.getItem(DEVICE_KEY);
    if (!id) {
      // Time + random text, so two devices practically never get the same id.
      id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      await AsyncStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'unknown-device';
  }
}

// Reads the list saved on the device. Any problem gives an empty list, never a crash.
async function readLocal() {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_KEY);
    // AsyncStorage stores text only, so lists are saved as JSON.
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// Saves at most the 100 newest games.
async function writeLocal(list) {
  try {
    await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {
    // Storage full or unavailable – nothing else we can do.
  }
}

// Turn the final game state into a small record worth storing.
export function buildRecord(state) {
  const human = state.players.find((p) => p.isHuman);
  const winner = state.players.find((p) => p.id === state.winnerId);
  // Final order: winner first, then whoever lasted longest, then the lower score.
  const standings = [...state.players]
    .sort((a, b) => {
      if (a.id === state.winnerId) return -1;
      if (b.id === state.winnerId) return 1;
      // players eliminated later rank higher; then by lower score
      // ?? Infinity = a player who was never eliminated counts as lasting longest.
      const ra = a.eliminatedInRound ?? Infinity;
      const rb = b.eliminatedInRound ?? Infinity;
      if (ra !== rb) return rb - ra;
      return a.score - b.score;
    })
    .map((p, i) => ({
      place: i + 1,
      name: p.name,
      avatar: p.avatar,
      isHuman: p.isHuman,
      score: p.score,
      eliminatedInRound: p.eliminatedInRound,
    }));
  const humans = state.players.filter((p) => p.isHuman);
  // (This object is exactly what you see as fields in the Firebase console.)
  return {
    // ISO text sorts correctly as plain text: newer dates are "bigger".
    playedAt: new Date(state.finishedAt || Date.now()).toISOString(),
    durationSec: Math.round(((state.finishedAt || Date.now()) - state.startedAt) / 1000),
    rounds: state.round,
    playerCount: state.players.length,
    mode: humans.length > 1 ? 'pass-and-play' : 'vs-computer',
    winnerName: winner?.name ?? '—',
    winnerIsHuman: !!winner?.isHuman,
    // Pass-and-play has several humans, so "you won" has no meaning: null.
    youWon: humans.length === 1 ? winner?.id === human?.id : null,
    standings,
  };
}

// Uploads one record. The document id is our own localId, so uploading the same
// game twice only overwrites it and can never create a duplicate.
async function uploadGame(game) {
  const { cloudId, ...data } = game; // cloudId is only a note for this device
  await withTimeout(setDoc(doc(db, COLLECTION, game.localId), data));
}

// Remember (on the device) that these games have reached the cloud.
async function markUploaded(localIds) {
  const list = await readLocal();
  await writeLocal(list.map((g) => (localIds.includes(g.localId) ? { ...g, cloudId: g.localId } : g)));
}

// Returns { savedToCloud: boolean }.
// SAVING: the device copy is written FIRST, so a slow or missing connection can
// never lose a game. The upload comes after.
export async function saveGame(record) {
  const deviceId = await getDeviceId();
  // The record plus who saved it and a unique id for this game.
  const full = { ...record, deviceId, localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` };

  // Newest game goes to the front of the list.
  await writeLocal([full, ...(await readLocal())]);

  if (!db) return { savedToCloud: false };
  try {
    await uploadGame(full);
    await markUploaded([full.localId]);
    return { savedToCloud: true };
  } catch (e) {
    // It stays on the device and is tried again by loadHistory().
    console.warn('Could not save to Firestore:', e?.message);
    return { savedToCloud: false };
  }
}

// Try again to upload games that never reached the cloud (played offline).
async function uploadPending(local) {
  const pending = local.filter((g) => !g.cloudId && g.localId);
  const results = await Promise.allSettled(pending.map(uploadGame));
  const done = pending.filter((_, i) => results[i].status === 'fulfilled').map((g) => g.localId);
  if (done.length) await markUploaded(done);
}

// Returns { games, source: 'cloud' | 'device', error? } newest first.
export async function loadHistory() {
  const local = await readLocal();
  // Firebase not set up: use the device's games only.
  if (!db) return { games: local, source: 'device' };

  try {
    const deviceId = await getDeviceId();
    // QUERY: only documents whose deviceId equals ours. Firebase still stores everyone's games.
    // Remove the where(...) part to show every device's games.
    const snap = await withTimeout(getDocs(query(collection(db, COLLECTION), where('deviceId', '==', deviceId))));
    // We are online: upload games saved while offline. Not awaited, so the list shows at once.
    uploadPending(local).catch(() => {});
    // d.data() = the document's fields, d.id = the document's id.
    const cloud = snap.docs.map((d) => ({ ...d.data(), cloudId: d.id }));
    // Merge in any local games that never reached the cloud (saved offline).
    const cloudIds = new Set(cloud.map((g) => g.localId));
    const merged = [...cloud, ...local.filter((g) => !cloudIds.has(g.localId))];
    // Newest first.
    merged.sort((a, b) => (b.playedAt || '').localeCompare(a.playedAt || ''));
    return { games: merged, source: 'cloud' };
  } catch (e) {
    // Cloud failed (no internet, for example): fall back to the device copy.
    return { games: local, source: 'device', error: e?.message || 'Could not reach Firebase' };
  }
}

// Deletes this device's games from the device and from Firestore.
export async function clearHistory() {
  const local = await readLocal();
  await AsyncStorage.removeItem(LOCAL_KEY).catch(() => {});
  if (db) {
    const ids = local.map((g) => g.cloudId).filter(Boolean);
    try {
      const deviceId = await getDeviceId();
      const snap = await withTimeout(getDocs(query(collection(db, COLLECTION), where('deviceId', '==', deviceId))));
      snap.docs.forEach((d) => ids.push(d.id));
      // Promise.all deletes them all at the same time; Set removes repeated ids.
      await withTimeout(Promise.all([...new Set(ids)].map((id) => deleteDoc(doc(db, COLLECTION, id)))));
    } catch (e) {
      console.warn('Could not clear cloud history:', e?.message);
    }
  }
}

export { isFirebaseConfigured };
