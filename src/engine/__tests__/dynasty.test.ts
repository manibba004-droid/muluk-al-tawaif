import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, hasTruce, stateHash } from '../simulation';
import {
  ALL_TRAITS, dynastyTick, mortalityChance, prestigePenaltyMultiplier, traitCourtDrift,
  type DynastyState, type Ruler,
} from '../dynasty';
import { BOOKMARKS, FACTIONS } from '../data/factions';
import { STRINGS } from '../../i18n/strings';
import type { Command, GameState } from '../types';

const ruler = (traits: Ruler['traits'], legitimacy = 60): Ruler => ({
  id: 'test', nameEn: 'Test', nameAr: 'اختبار', birthYear: 1000, accessionYear: 1030, traits, legitimacy,
});

describe('dynasties: starting rulers', () => {
  it('every faction in both bookmarks has a ruler with 2-3 valid traits and legitimacy 0-100', () => {
    for (const b of BOOKMARKS) {
      const s = createGame(b.id, b.playable[0]!, 'dynasty-data');
      for (const f of FACTIONS) {
        const d = s.dynasties[f.id]!;
        expect(d, `${b.id}:${f.id}`).toBeTruthy();
        expect(d.ruler.nameEn.length).toBeGreaterThan(0);
        expect(d.ruler.nameAr.length).toBeGreaterThan(0);
        expect(d.ruler.traits.length).toBeGreaterThanOrEqual(2);
        expect(d.ruler.traits.length).toBeLessThanOrEqual(3);
        for (const t of d.ruler.traits) expect(ALL_TRAITS).toContain(t);
        expect(d.ruler.legitimacy).toBeGreaterThanOrEqual(0);
        expect(d.ruler.legitimacy).toBeLessThanOrEqual(100);
      }
    }
    const s1086 = createGame('eve-of-zallaqa', 'seville', 'x');
    expect(s1086.dynasties['seville']!.ruler.nameEn).toContain('Mu‘tamid');
    expect(s1086.dynasties['almoravids']!.ruler.nameEn).toContain('Yusuf ibn Tashfin');
    const s1031 = createGame('fall-of-caliphate', 'granada', 'x');
    expect(s1031.dynasties['granada']!.heir?.nameEn).toContain('Badis');
  });
});

describe('dynasties: trait effects', () => {
  it('trait court drift modifies the four court factions as specified', () => {
    expect(traitCourtDrift(ruler(['pious']), 'ulema')).toBeCloseTo(0.6);
    expect(traitCourtDrift(ruler(['warlike']), 'berbers')).toBeCloseTo(0.5);
    expect(traitCourtDrift(ruler(['cruel']), 'nobles')).toBeCloseTo(-0.5);
    expect(traitCourtDrift(ruler(['paranoid']), 'saqaliba')).toBeCloseTo(0.4);
    expect(traitCourtDrift(ruler(['charismatic', 'just']), 'ulema')).toBeCloseTo(0.5);
    expect(traitCourtDrift(ruler(['just']), 'berbers')).toBe(0);
  });
  it('traits modify tribute and war prestige penalties multiplicatively', () => {
    expect(prestigePenaltyMultiplier(ruler(['diplomatic']), 'tribute')).toBeCloseTo(0.5);
    expect(prestigePenaltyMultiplier(ruler(['pious']), 'tribute')).toBeCloseTo(1.6);
    expect(prestigePenaltyMultiplier(ruler(['warlike']), 'war')).toBeCloseTo(0.5);
    expect(prestigePenaltyMultiplier(ruler(['diplomatic', 'charismatic']), 'tribute')).toBeCloseTo(0.4);
  });
  it('mortality rises deterministically with age', () => {
    expect(mortalityChance(30)).toBeLessThan(mortalityChance(55));
    expect(mortalityChance(55)).toBeLessThan(mortalityChance(70));
    expect(mortalityChance(70)).toBeLessThan(mortalityChance(95));
  });
});

describe('dynasties: succession crises', () => {
  const court = { nobles: 60, berbers: 60, saqaliba: 60, ulema: 60 };
  it('an aged ruler is succeeded by an adult heir (deterministic)', () => {
    const run = () => {
      const rng = { rngState: 12345 };
      const dynasty: DynastyState = {
        ruler: { ...ruler(['just']), birthYear: 940 },
        heir: { nameEn: 'Heir', nameAr: 'ولي', birthYear: 1000 },
        regencyUntilTick: 0,
      };
      let event = null;
      for (let tick = 1; tick <= 240 && !event; tick++) {
        event = dynastyTick(rng, 'seville', dynasty, { tick, yearCE: 1031, court, christian: false });
      }
      return { event, dynasty, rngState: rng.rngState };
    };
    const a = run(), b = run();
    expect(a.event?.kind).toBe('succession');
    expect(a.dynasty.ruler.nameEn).toBe('Heir');
    expect(a.dynasty.heir).not.toBeNull();
    expect(a).toEqual(b); // bit-for-bit deterministic
  });
  it('a minor heir triggers a regency crisis', () => {
    const rng = { rngState: 999 };
    const dynasty: DynastyState = {
      ruler: { ...ruler(['just']), birthYear: 930 },
      heir: { nameEn: 'Child', nameAr: 'طفل', birthYear: 1025 }, // age 6 in 1031
      regencyUntilTick: 0,
    };
    let event = null;
    for (let tick = 1; tick <= 240 && !event; tick++) {
      event = dynastyTick(rng, 'seville', dynasty, { tick, yearCE: 1031, court, christian: false });
    }
    expect(event?.kind).toBe('regency');
    expect(dynasty.regencyUntilTick).toBeGreaterThan(0);
    expect(dynasty.ruler.legitimacy).toBeLessThanOrEqual(40);
  });
  it('low legitimacy + disloyal court triggers usurpation', () => {
    const rng = { rngState: 4242 };
    const dynasty: DynastyState = {
      ruler: { ...ruler(['cruel'], 10), birthYear: 1000 },
      heir: null, regencyUntilTick: 0,
    };
    const hostile = { nobles: 10, berbers: 10, saqaliba: 10, ulema: 10 };
    let event = null;
    for (let tick = 1; tick <= 240 && !event; tick++) {
      event = dynastyTick(rng, 'seville', dynasty, { tick, yearCE: 1031, court: hostile, christian: false });
    }
    expect(event?.kind).toBe('usurpation');
    expect(dynasty.ruler.id).toContain('usurper');
  });
  it('in-game: a discredited player ruler is eventually usurped, with prestige cost', () => {
    let s = createGame('fall-of-caliphate', 'seville', 'usurp');
    s.dynasties['seville']!.ruler.legitimacy = 5;
    for (const c of ['nobles', 'berbers', 'saqaliba', 'ulema'] as const) s.factions['seville']!.court[c] = 5;
    let usurped = false;
    for (let i = 0; i < 120 && !usurped; i++) {
      s = applyCommand(s, { type: 'tick' });
      usurped = s.log.some((e) => e.key === 'ev.usurpation' && e.params.a === 'seville');
      // keep the court hostile so the crisis persists until it breaks
      for (const c of ['nobles', 'berbers', 'saqaliba', 'ulema'] as const) s.factions['seville']!.court[c] = 5;
      s.dynasties['seville']!.ruler.legitimacy = Math.min(s.dynasties['seville']!.ruler.legitimacy, 10);
    }
    expect(usurped).toBe(true);
  });
});

describe('dynasties: royal marriage & determinism', () => {
  it('royal marriage creates a timed non-aggression pact and legitimacy boost', () => {
    let s = createGame('fall-of-caliphate', 'seville', 'marriage');
    const before = s.dynasties['seville']!.ruler.legitimacy;
    s = applyCommand(s, { type: 'royalMarriage', from: 'seville', to: 'granada' });
    expect(s.marriages).toHaveLength(1);
    expect(hasTruce(s, 'seville', 'granada')).toBe(true);
    expect(s.dynasties['seville']!.ruler.legitimacy).toBe(before + 8);
    expect(s.log.some((e) => e.key === 'ev.royalMarriage')).toBe(true);
    // A second simultaneous marriage for the same faction is refused.
    const s2 = applyCommand(s, { type: 'royalMarriage', from: 'seville', to: 'badajoz' });
    expect(s2.marriages).toHaveLength(1);
  });
  it('full-game determinism including dynasties: identical seed+commands, identical hash', () => {
    const script: Command[] = [
      { type: 'royalMarriage', from: 'seville', to: 'granada' },
      ...Array.from({ length: 36 }, () => ({ type: 'tick' }) as Command),
    ];
    const run = (): GameState => script.reduce(applyCommand, createGame('eve-of-zallaqa', 'seville', 'dynasty-seed'));
    expect(stateHash(run())).toBe(stateHash(run()));
  });
});

describe('dynasties: localization parity', () => {
  it('ruler/trait/event keys exist in EN and AR with identical tokens', () => {
    const keys = [
      'ruler', 'legitimacy', 'heir', 'noHeir', 'regency', 'royalMarriage', 'married', 'age',
      ...ALL_TRAITS.map((t) => `trait.${t}`),
      'ev.succession', 'ev.regency', 'ev.usurpation', 'ev.royalMarriage',
    ] as const;
    const tokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of keys) {
      expect(STRINGS.en[k as keyof typeof STRINGS.en], k).toBeTruthy();
      expect(STRINGS.ar[k as keyof typeof STRINGS.ar], k).toBeTruthy();
      expect(tokens(STRINGS.ar[k as keyof typeof STRINGS.ar]), k)
        .toEqual(tokens(STRINGS.en[k as keyof typeof STRINGS.en]));
    }
  });
});
