import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import { HISTORICAL_EVENTS } from '../data/events';
import { BOOKMARKS, FACTION_BY_ID } from '../data/factions';
import { PROVINCE_BY_ID } from '../data/provinces';
import { COURT_FACTIONS, type GameState } from '../types';
import { STRINGS } from '../../i18n/strings';
import { CHARACTER_PACKS } from '../data/characters';

const tickResolving = (s: GameState, choice = 0): GameState => {
  let next = applyCommand(s, { type: 'tick' });
  if (next.pendingEvent) next = applyCommand(next, { type: 'eventChoice', choiceIndex: choice });
  return next;
};

describe('historical events: static lint', () => {
  it('24 events across 6 bookmarks, all references exist, 2-3 choices each', () => {
    expect(HISTORICAL_EVENTS).toHaveLength(24);
    const bookmarkIds = new Set(BOOKMARKS.map((b) => b.id));
    const expected: Record<string, number> = {
      '92ah': 3, '138ah': 3, '300ah': 6, '366ah': 6,
      'fall-of-caliphate': 3, 'eve-of-zallaqa': 3,
    };
    for (const b of BOOKMARKS) {
      expect(HISTORICAL_EVENTS.filter((e) => e.bookmarkIds.includes(b.id)), b.id)
        .toHaveLength(expected[b.id]!);
    }
    const ids = HISTORICAL_EVENTS.map((e) => e.id);
    expect(new Set(ids).size).toBe(24);
    for (const ev of HISTORICAL_EVENTS) {
      for (const bid of ev.bookmarkIds) expect(bookmarkIds.has(bid), `${ev.id}:${bid}`).toBe(true);
      expect(ev.choices.length).toBeGreaterThanOrEqual(2);
      expect(ev.choices.length).toBeLessThanOrEqual(3);
      for (const fid of ev.triggers.factionIds ?? []) expect(FACTION_BY_ID.has(fid), `${ev.id}:${fid}`).toBe(true);
      for (const pid of [...(ev.triggers.controlsProvinces ?? []), ...(ev.triggers.lostProvinces ?? [])]) {
        expect(PROVINCE_BY_ID.has(pid), `${ev.id}:${pid}`).toBe(true);
      }
      for (const court of Object.keys(ev.triggers.courtLoyaltyMin ?? {})) {
        expect(COURT_FACTIONS).toContain(court);
      }
      const packIds = new Set(ev.bookmarkIds.flatMap(
        (bid) => (CHARACTER_PACKS[bid] ?? []).map((c) => c.id)));
      for (const cid of ev.characterIds ?? []) {
        expect(packIds.has(cid), `${ev.id}:${cid}`).toBe(true);
      }
      const flagsOf = (t: typeof ev.triggers): string[] => [
        ...(t.requiredFlags ?? []), ...(t.forbiddenFlags ?? []),
        ...(t.anyOf ?? []).flatMap(flagsOf),
      ];
      for (const flag of flagsOf(ev.triggers)) expect(flag).toMatch(/^[a-z0-9_]+$/);
      for (const choice of ev.choices) {
        for (const effect of choice.effects) {
          if (effect.type === 'setFlag' || effect.type === 'clearFlag') {
            expect(effect.flag).toMatch(/^[a-z0-9_]+$/);
          }
          if (effect.type === 'marryCharacters') {
            expect(packIds.has(effect.a), ev.id).toBe(true);
            expect(packIds.has(effect.b), ev.id).toBe(true);
          }
          if (effect.type === 'characterLoyaltyDelta') {
            expect(packIds.has(effect.characterId), ev.id).toBe(true);
          }
          if (effect.type === 'garrisonDelta') expect(PROVINCE_BY_ID.has(effect.province), ev.id).toBe(true);
          if (effect.type === 'courtLoyaltyDelta') expect(COURT_FACTIONS).toContain(effect.court);
          if (effect.type === 'spawnArmy') {
            expect(FACTION_BY_ID.has(effect.faction), ev.id).toBe(true);
            expect(PROVINCE_BY_ID.has(effect.province), ev.id).toBe(true);
          }
          if (effect.type === 'relationDelta') expect(FACTION_BY_ID.has(effect.faction), ev.id).toBe(true);
          if (effect.type === 'transferProvince') expect(PROVINCE_BY_ID.has(effect.province), ev.id).toBe(true);
        }
      }
    }
  });
  it('unique events never trigger twice and pending event pauses the tick', () => {
    let s = createGame('92ah', 'tariq', 'unique');
    s = applyCommand(s, { type: 'tick' });
    expect(s.pendingEvent?.eventId).toBe('92_council_of_the_strait');
    const pausedTick = s.tick;
    const paused = applyCommand(s, { type: 'tick' });
    expect(paused.tick).toBe(pausedTick); // paused until choice
    s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
    expect(s.pendingEvent).toBeNull();
    expect(s.triggeredEventIds).toContain('92_council_of_the_strait');
    for (let i = 0; i < 24; i++) s = tickResolving(s);
    expect(s.triggeredEventIds.filter((id) => id === '92_council_of_the_strait')).toHaveLength(1);
    expect(s.log.some((e) => e.key === 'ev.eventResolved')).toBe(true);
  });
});

describe('historical events: determinism & flag chaining', () => {
  it('almoravid_invited unlocks the Post-Zallaqa Ultimatum; identical hashes', () => {
    const run = (): GameState => {
      let s = createGame('eve-of-zallaqa', 'seville', 'chain-seed');
      // Resolve shockwave, then embassy (invite), then drop legitimacy.
      for (let i = 0; i < 6 && !s.flags.includes('almoravid_invited'); i++) s = tickResolving(s, 0);
      expect(s.flags).toContain('almoravid_invited');
      s.dynasties['seville']!.ruler.legitimacy = 40;
      s.yearCE = 1088; // 481 AH approx: past ultimatum window
      s = applyCommand(s, { type: 'tick' });
      expect(s.pendingEvent?.eventId).toBe('479_almoravid_ultimatum');
      s = applyCommand(s, { type: 'eventChoice', choiceIndex: 1 });
      for (let i = 0; i < 6; i++) s = tickResolving(s, 0);
      return s;
    };
    expect(stateHash(run())).toBe(stateHash(run()));
  });
  it('without the flag, the ultimatum never triggers', () => {
    let s = createGame('eve-of-zallaqa', 'seville', 'no-chain');
    s = tickResolving(s, 1); // embassy first (lexicographic): mercenaries, no flag
    s = tickResolving(s, 0); // shockwave
    expect(s.flags).not.toContain('almoravid_invited');
    s.dynasties['seville']!.ruler.legitimacy = 30;
    s.yearCE = 1090;
    for (let i = 0; i < 6; i++) s = tickResolving(s, 0);
    expect(s.triggeredEventIds).not.toContain('479_almoravid_ultimatum');
  });
});

describe('historical events: localization parity', () => {
  it('all event titles/descriptions/choices/tooltips exist in EN and AR', () => {
    for (const ev of HISTORICAL_EVENTS) {
      const keys = [ev.titleKey, ev.descKey,
        ...ev.choices.flatMap((c) => [c.labelKey, c.tooltipKey])];
      for (const k of keys) {
        expect(STRINGS.en[k as keyof typeof STRINGS.en], k).toBeTruthy();
        expect(STRINGS.ar[k as keyof typeof STRINGS.ar], k).toBeTruthy();
      }
    }
    expect(STRINGS.en['ev.eventResolved']).toBeTruthy();
    expect(STRINGS.ar['ev.eventResolved']).toBeTruthy();
    expect(Object.keys(STRINGS.ar).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
});

describe('historical events: 300ah/366ah chains', () => {
  it('366ah chain: al-Mughira -> al-Mushafi marriage -> army reform, deterministic', () => {
    const run = (): GameState => {
      let s = createGame('366ah', 'caliphate366', 'chain-366');
      for (let i = 0; i < 40; i++) s = tickResolving(s, 0);
      return s;
    };
    const a = run();
    expect(stateHash(a)).toBe(stateHash(run()));
    expect(a.flags).toContain('amirid_ascendancy');
    expect(a.flags).toContain('mushafi_sidelined');
    expect(a.characters['al_mansur']!.spouseIds).toContain('asma_bint_ghalib');
    expect(a.characters['asma_bint_ghalib']!.spouseIds).toContain('al_mansur');
    expect(a.regencyControl).toBeGreaterThan(45);
  });
  it('300ah chain: amnesty, Bobastro fall, Caliphate proclamation via flag', () => {
    let s = createGame('300ah', 'emirate300', 'chain-300');
    for (let i = 0; i < 14; i++) s = tickResolving(s, 0);
    expect(s.flags).toContain('amnesty_cordoba');
    s.provinces['ronda']!.owner = 'emirate300';
    for (let i = 0; i < 6; i++) s = tickResolving(s, 0);
    expect(s.flags).toContain('bobastro_pacified');
    expect(s.flags).toContain('caliphate_proclaimed');
  });
});

describe('historical events: 48-tick soak across all bookmarks', () => {
  it('no NaN, no exceptions, events resolve', () => {
    for (const b of BOOKMARKS) {
      let s = createGame(b.id, b.playable[0]!, `soak-${b.id}`);
      for (let i = 0; i < 48; i++) s = tickResolving(s, i % 2);
      const json = JSON.stringify(s);
      expect(json).not.toContain('NaN');
      expect(json).not.toContain('null,null'); // sanity: state serializes
      const scan = (v: unknown): void => {
        if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
        else if (Array.isArray(v)) v.forEach(scan);
        else if (v && typeof v === 'object') Object.values(v).forEach(scan);
      };
      scan(s);
      expect(s.tick).toBe(48);
    }
  });
});
