import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import { getChildren, getLineOfSuccession, getLivingMembersOfDynasty, getSiblings } from '../characters';
import { generateAndalusiName } from '../onomastics';
import { BOOKMARKS, FACTION_BY_ID } from '../data/factions';
import { PROVINCE_BY_ID } from '../data/provinces';
import { BOOKMARK_YEAR_HIJRI, CHARACTER_PACKS } from '../data/characters/index';
import { DYNASTIES } from '../data/characters/dynasties';
import { STRINGS } from '../../i18n/strings';
import type { GameState } from '../types';

const tick = (s: GameState): GameState => {
  const next = applyCommand(s, { type: 'tick' });
  return next.pendingEvent ? applyCommand(next, { type: 'eventChoice', choiceIndex: 0 }) : next;
};

describe('characters: genealogy invariants across all bookmarks', () => {
  it('dense historical roster per era (55-70 in 422/479 AH, 45-55 in 92/138/300/366 AH, 20-30 later), DAG parentage, parent age gap >= 13', () => {
    for (const b of BOOKMARKS) {
      const pack = CHARACTER_PACKS[b.id]!;
      const [min, max] = (b.id === 'fall-of-caliphate' || b.id === 'eve-of-zallaqa') ? [55, 70]
        : (b.id === '92ah' || b.id === '138ah' || b.id === '300ah' || b.id === '366ah') ? [45, 55] : [20, 30];
      expect(pack.length, b.id).toBeGreaterThanOrEqual(min);
      expect(pack.length, b.id).toBeLessThanOrEqual(max);
      const byId = new Map(pack.map((c) => [c.id, c]));
      expect(byId.size).toBe(pack.length);
      for (const c of pack) {
        for (const parentId of [c.fatherId, c.motherId]) {
          if (!parentId) continue;
          const parent = byId.get(parentId);
          expect(parent, `${b.id}:${c.id} parent ${parentId}`).toBeTruthy();
          expect(c.birthYearHijri - parent!.birthYearHijri, `${b.id}:${c.id}`).toBeGreaterThanOrEqual(13);
        }
        // DAG: walking ancestors never revisits a node.
        const seen = new Set<string>();
        const stack = [c.fatherId, c.motherId].filter(Boolean) as string[];
        while (stack.length) {
          const id = stack.pop()!;
          expect(seen.has(id), `${b.id}:${c.id} cycle at ${id}`).toBe(false);
          seen.add(id);
          const node = byId.get(id);
          if (node?.fatherId) stack.push(node.fatherId);
          if (node?.motherId) stack.push(node.motherId);
        }
      }
    }
  });
  it('zero anachronisms and zero orphan foreign keys in loaded state', () => {
    for (const b of BOOKMARKS) {
      const s = createGame(b.id, b.playable[0]!, 'chars');
      const year = BOOKMARK_YEAR_HIJRI[b.id]!;
      const chars = Object.values(s.characters);
      expect(chars.length, b.id).toBeGreaterThanOrEqual(20);
      for (const c of chars) {
        expect(c.birthYearHijri, `${b.id}:${c.id}`).toBeLessThanOrEqual(year);
        if (c.historicalDeathYearHijri) expect(c.historicalDeathYearHijri).toBeGreaterThan(year);
        if (c.dynastyId) expect(DYNASTIES[c.dynastyId], `${b.id}:${c.id}`).toBeTruthy();
        expect(FACTION_BY_ID.has(c.factionId), `${b.id}:${c.id}`).toBe(true);
        expect(PROVINCE_BY_ID.has(c.locationProvinceId), `${b.id}:${c.id}`).toBe(true);
        for (const spouseId of c.spouseIds) {
          const spouse = s.characters[spouseId];
          expect(spouse, `${b.id}:${c.id} spouse`).toBeTruthy();
          expect(spouse!.spouseIds).toContain(c.id); // symmetry
        }
        expect(c.martial).toBeGreaterThanOrEqual(1); expect(c.martial).toBeLessThanOrEqual(10);
        expect(c.loyalty).toBeGreaterThanOrEqual(0); expect(c.loyalty).toBeLessThanOrEqual(100);
      }
    }
  });
  it('family graph queries: children, siblings, dynasty, succession line', () => {
    const s = createGame('eve-of-zallaqa', 'seville', 'graph');
    const children = getChildren(s.characters, 'al_mutamid').map((c) => c.id);
    expect(children).toContain('al_rashid_abbad');
    expect(getSiblings(s.characters, 'al_radi_abbad').map((c) => c.id)).toContain('al_rashid_abbad');
    expect(getLivingMembersOfDynasty(s.characters, 'abbadid').length).toBeGreaterThanOrEqual(5);
    const line = getLineOfSuccession(s.characters, 'al_mutamid', 479);
    expect(line[0]!.id).toBe('al_rashid_abbad'); // eldest living son first
  });
});

describe('characters: gameplay integration & determinism', () => {
  it('onomastics generator is seeded and bilingual', () => {
    const a = generateAndalusiName({ rngState: 42 }, 'M', 'Yusuf');
    const b = generateAndalusiName({ rngState: 42 }, 'M', 'Yusuf');
    expect(a).toEqual(b);
    expect(a.en).toContain('ibn Yusuf');
    expect(a.ar).toContain('بن يوسف');
    const f = generateAndalusiName({ rngState: 7 }, 'F', 'Muhammad');
    expect(f.en).toContain('bint Muhammad');
  });
  it('commander assignment, scholar appointment/invitation, marriage links spouses', () => {
    let s = createGame('eve-of-zallaqa', 'seville', 'integrate');
    const army = s.armies.find((a) => a.faction === 'seville')!;
    s = applyCommand(s, { type: 'assignCommander', characterId: 'al_radi_abbad', armyId: army.id });
    expect(s.armies.find((a) => a.id === army.id)!.commanderId).toBe('al_radi_abbad');
    s = applyCommand(s, { type: 'appointScholar', characterId: 'al_bakri', office: 'qadi' });
    expect(s.characters['al_bakri']!.courtOffice).toBe('qadi');
    const goldBefore = s.factions['seville']!.treasury;
    s = applyCommand(s, { type: 'inviteScholar', characterId: 'ibn_bassam' });
    expect(s.factions['seville']!.treasury).toBe(goldBefore - 80);
    // Royal marriage links two real character IDs.
    let m = createGame('fall-of-caliphate', 'seville', 'marry-chars');
    m = applyCommand(m, { type: 'royalMarriage', from: 'seville', to: 'granada' });
    const linked = Object.values(m.characters).filter((c) => c.spouseIds.length > 0);
    expect(linked.length).toBeGreaterThanOrEqual(2);
  });
  it('pretender emerges when legitimacy collapses', () => {
    let s = createGame('eve-of-zallaqa', 'seville', 'pretender');
    s.characters['al_radi_abbad']!.loyalty = 20;
    s.dynasties['seville']!.ruler.legitimacy = 10;
    s = tick(s);
    expect(s.characters['al_radi_abbad']!.isClaimant).toBe(true);
    expect(s.log.some((e) => e.key === 'ev.pretender')).toBe(true);
  });
  it('bit-for-bit determinism across 24 ticks in every bookmark', () => {
    for (const b of BOOKMARKS) {
      const run = (): GameState => {
        let s = createGame(b.id, b.playable[0]!, `det-${b.id}`);
        const scholar = Object.values(s.characters)
          .find((c) => c.role === 'scholar' && c.factionId === b.playable[0]);
        if (scholar) s = applyCommand(s, { type: 'appointScholar', characterId: scholar.id, office: 'qadi' });
        for (let i = 0; i < 24; i++) s = tick(s);
        return s;
      };
      expect(stateHash(run()), b.id).toBe(stateHash(run()));
    }
  });
});

describe('characters: localization parity', () => {
  it('directory/office/event keys exist in EN and AR; full parity holds', () => {
    const keys = ['characters', 'directory', 'familyTree', 'tabDynasty', 'tabCommanders',
      'tabScholars', 'tabAll', 'searchCharacters', 'assignCommander', 'appoint', 'inviteScholar',
      'officeQadi', 'officeVizier', 'officePoet', 'officePhysician', 'claimant',
      'ev.commanderAssigned', 'ev.scholarAppointed', 'ev.scholarInvited', 'ev.scholarRefused',
      'ev.characterDied', 'ev.characterBorn', 'ev.pretender'] as const;
    for (const k of keys) {
      expect(STRINGS.en[k], k).toBeTruthy();
      expect(STRINGS.ar[k], k).toBeTruthy();
    }
    expect(Object.keys(STRINGS.ar).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
});
