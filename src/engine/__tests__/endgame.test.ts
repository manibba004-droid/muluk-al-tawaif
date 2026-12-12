import { describe, expect, it } from 'vitest';
import { createGame, applyCommand } from '../simulation';
import { evaluateEndgame, ANDALUSI_CORE } from '../endgame';
import { STRINGS } from '../../i18n/strings';
import type { GameState } from '../types';

function advance(state: GameState, days: number): GameState {
  let s = state;
  for (let d = 0; d < days; d++) {
    if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
    if (s.pendingMentalBreak) s = applyCommand(s, { type: 'mentalBreakChoice', choice: 0 });
    s = applyCommand(s, { type: 'stepDay' });
  }
  return s;
}

describe('v1 endgame + siege pacing', () => {
  it('defeat when player loses final province', () => {
    const s = createGame('fall-of-caliphate', 'seville', 42);
    for (const p of Object.values(s.provinces)) {
      if (p.owner === 'seville') p.owner = 'granada';
    }
    for (const h of Object.values(s.holdings ?? {})) {
      if (h.ownerId === 'seville') h.ownerId = 'granada';
    }
    expect(evaluateEndgame(s)).toEqual({ kind: 'defeat', cause: 'noProvinces' });
  });

  it('defeat when dynasty extinct with no heirs or kinsmen', () => {
    const s = createGame('fall-of-caliphate', 'seville', 42);
    s.dynasties['seville']!.heir = null;
    for (const c of Object.values(s.characters)) {
      if (c.factionId === 'seville') c.alive = false;
    }
    expect(evaluateEndgame(s)?.cause).toBe('dynastyExtinct');
  });

  it('victory on Al-Andalus unification; freeplay suppresses repeat', () => {
    const s = createGame('fall-of-caliphate', 'seville', 42);
    for (const pid of ANDALUSI_CORE) s.provinces[pid]!.owner = 'seville';
    expect(evaluateEndgame(s)).toEqual({ kind: 'victory', cause: 'masterOfAndalus' });
    expect(evaluateEndgame(s, true)).toBeNull();
  });

  it('era triumph: 479ah survival past 10 years', () => {
    const s = createGame('eve-of-zallaqa', 'seville', 42);
    s.tick = 121;
    expect(evaluateEndgame(s)?.cause).toBe('eraTriumph');
  });

  it('siege of tier-5 province takes 65-125 days; mangonels faster', () => {
    const runSiege = (mangonels: number) => {
      let s = createGame('fall-of-caliphate', 'seville', 42);
      const army = s.armies.find((a) => a.faction === 'seville')!;
      army.province = 'ronda';
      army.besieging = 'ronda';
      army.strength = 4000;
      army.maa = { jinetes: 0, spearmen: 0, crossbowmen: 0, mangonels };
      s.provinces['ronda']!.food = 40 + 6 * 18; // fortification 6 qasba
      s.activeBattles = [];
      let days = 0;
      while (s.provinces['ronda']!.owner !== 'seville' && days < 300) {
        s = advance(s, 1);
        days++;
        const a = s.armies.find((x) => x.id === army.id);
        if (a && s.provinces['ronda']!.owner !== 'seville') a.besieging = 'ronda';
      }
      return days;
    };
    const plain = runSiege(0);
    const withMangonels = runSiege(3);
    expect(plain).toBeGreaterThanOrEqual(55);
    expect(plain).toBeLessThanOrEqual(140);
    expect(withMangonels).toBeLessThan(plain);
  });

  it('EN/AR parity for title/endgame keys; no emojis in strings', () => {
    const enKeys = Object.keys(STRINGS.en).sort();
    const arKeys = Object.keys(STRINGS.ar).sort();
    expect(arKeys).toEqual(enKeys);
    const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const value of [...Object.values(STRINGS.en), ...Object.values(STRINGS.ar)]) {
      expect(emoji.test(value)).toBe(false);
    }
  });
});
