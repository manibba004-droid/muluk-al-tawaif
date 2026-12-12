import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import { exportSave, importSave } from '../serialization';
import { BOOKMARKS } from '../data/factions';
import { STRINGS } from '../../i18n/strings';
import type { GameState } from '../types';

const tick = (s: GameState, n: number): GameState => {
  let state = s;
  for (let i = 0; i < n; i++) {
    if (state.pendingEvent) state = applyCommand(state, { type: 'eventChoice', choiceIndex: 0 });
    if (state.pendingMentalBreak) state = applyCommand(state, { type: 'mentalBreakChoice', choice: 2 });
    state = applyCommand(state, { type: 'tick' });
  }
  return state;
};
const finiteScan = (value: unknown): boolean => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(finiteScan);
  if (value && typeof value === 'object') return Object.values(value).every(finiteScan);
  return true;
};

describe('portable saves', () => {
  it('bit-for-bit round-trip: 20 ticks, save, load, 20 more = uninterrupted 40', () => {
    const start = createGame('fall-of-caliphate', 'seville', 'round-trip');
    const uninterrupted = tick(start, 40);
    const midway = tick(start, 20);
    const json = exportSave(midway, 'round-trip', '2026-12-12T00:00:00.000Z');
    const result = importSave(json);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.envelope.schemaVersion).toBe(1);
    expect(result.envelope.bookmarkId).toBe('fall-of-caliphate');
    expect(result.envelope.seed).toBe('round-trip');
    const restored = tick(result.envelope.state, 20);
    expect(stateHash(restored)).toBe(stateHash(uninterrupted));
    // Active systems survive serialization.
    expect(restored.characters).toEqual(uninterrupted.characters);
    expect(restored.schemes).toEqual(uninterrupted.schemes);
    expect(restored.perks).toEqual(uninterrupted.perks);
    expect(restored.log.length).toBe(uninterrupted.log.length);
  });

  it('corruption and schema guards reject cleanly', () => {
    const state = tick(createGame('92ah', 'tariq', 'guard'), 3);
    const json = exportSave(state, 'guard', '2026-12-12T00:00:00.000Z');
    expect(importSave('{not json')).toEqual({ ok: false, error: 'save.error.invalidJson' });
    const wrongVersion = JSON.parse(json);
    wrongVersion.schemaVersion = 99;
    expect(importSave(JSON.stringify(wrongVersion)))
      .toEqual({ ok: false, error: 'save.error.unsupportedVersion' });
    const missing = JSON.parse(json);
    delete missing.state.characters;
    expect(importSave(JSON.stringify(missing)))
      .toEqual({ ok: false, error: 'save.error.missingFields' });
    const tampered = JSON.parse(json);
    tampered.state.factions.tariq.treasury += 100000;
    expect(importSave(JSON.stringify(tampered)))
      .toEqual({ ok: false, error: 'save.error.hashMismatch' });
  });

  it('6-bookmark 120-tick soak: zero NaN, no determinism drift', () => {
    expect(BOOKMARKS.map((b) => b.id)).toEqual(
      ['92ah', '138ah', '300ah', '366ah', 'fall-of-caliphate', 'eve-of-zallaqa']);
    for (const bookmark of BOOKMARKS) {
      const run = () => tick(createGame(bookmark.id, bookmark.playable[0]!, 'soak-final'), 120);
      const a = run();
      expect(finiteScan(a)).toBe(true);
      expect(stateHash(a)).toBe(stateHash(run()));
      // And the soaked state round-trips through a save.
      const result = importSave(exportSave(a, 'soak-final', '2026-12-12T00:00:00.000Z'));
      expect(result.ok).toBe(true);
    }
  }, 60000);

  it('EN/AR localization parity for save/load labels and errors', () => {
    expect(Object.keys(STRINGS.en).sort()).toEqual(Object.keys(STRINGS.ar).sort());
    for (const key of Object.keys(STRINGS.en).filter((k) => k.startsWith('save.'))) {
      expect(STRINGS.ar[key as keyof typeof STRINGS.ar]).toBeTruthy();
    }
  });
});
