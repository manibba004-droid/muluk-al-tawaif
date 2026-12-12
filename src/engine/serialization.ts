/**
 * Versioned deterministic save serialization (pure headless TS).
 * Envelope: schemaVersion, savedAtIso, bookmarkId, seed, stateHash, state.
 * Import validates structure and recomputes the deterministic state hash;
 * tampered/corrupt saves are rejected with localized error codes.
 */
import type { GameState } from './types';
import { stateHash } from './simulation';

export const SAVE_SCHEMA_VERSION = 2;

export interface SaveEnvelope {
  schemaVersion: number;
  savedAtIso: string;
  bookmarkId: string;
  seed: string;
  stateHash: string;
  state: GameState;
}

export type SaveErrorCode =
  | 'save.error.invalidJson'
  | 'save.error.unsupportedVersion'
  | 'save.error.missingFields'
  | 'save.error.hashMismatch';

export type ImportResult =
  | { ok: true; envelope: SaveEnvelope }
  | { ok: false; error: SaveErrorCode };

/** Serialize a game state into a portable JSON save string. */
export function exportSave(state: GameState, seed: string, savedAtIso: string): string {
  const envelope: SaveEnvelope = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAtIso,
    bookmarkId: state.bookmarkId,
    seed,
    stateHash: stateHash(state),
    state,
  };
  return JSON.stringify(envelope);
}

const REQUIRED_STATE_FIELDS = [
  'version', 'bookmarkId', 'playerFaction', 'tick', 'yearCE', 'monthCE',
  'rngState', 'factions', 'provinces', 'armies', 'tributes', 'truces',
  'leagues', 'mercenaries', 'log', 'dynasties', 'marriages', 'flags',
  'triggeredEventIds', 'pendingEvent', 'characters', 'stress', 'schemes',
  'lifestyle', 'perks', 'prisoners', 'totalDays', 'dayCE', 'activeBattles',
] as const;

/** Parse + validate a save JSON string. Never throws. */
export function importSave(rawJson: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'save.error.invalidJson' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'save.error.missingFields' };
  }
  const envelope = parsed as Partial<SaveEnvelope>;
  if (envelope.schemaVersion !== SAVE_SCHEMA_VERSION) {
    return { ok: false, error: 'save.error.unsupportedVersion' };
  }
  if (typeof envelope.bookmarkId !== 'string' ||
      typeof envelope.seed !== 'string' ||
      typeof envelope.stateHash !== 'string' ||
      typeof envelope.savedAtIso !== 'string' ||
      !envelope.state || typeof envelope.state !== 'object') {
    return { ok: false, error: 'save.error.missingFields' };
  }
  const state = envelope.state as unknown as Record<string, unknown>;
  for (const field of REQUIRED_STATE_FIELDS) {
    if (!(field in state)) return { ok: false, error: 'save.error.missingFields' };
  }
  if (state.bookmarkId !== envelope.bookmarkId) {
    return { ok: false, error: 'save.error.missingFields' };
  }
  const recomputed = stateHash(envelope.state);
  if (recomputed !== envelope.stateHash) {
    return { ok: false, error: 'save.error.hashMismatch' };
  }
  return { ok: true, envelope: envelope as SaveEnvelope };
}
