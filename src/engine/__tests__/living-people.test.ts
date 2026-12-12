import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash, warDesire } from '../simulation';
import { getOpinionBreakdown } from '../opinion';
import { setRelationship, igniteFeud, blocksHostileAction } from '../relationships';
import { evaluateMarriageOffer, hostageDeters } from '../diplomacy';
import { exportSave, importSave } from '../serialization';

const rulerOf = (s: ReturnType<typeof createGame>, faction: string) =>
  Object.values(s.characters).find(
    (c) => c.alive && c.factionId === faction && c.role === 'ruler')!;

describe('living people bundle A', () => {
  it('friend/rival/nemesis opinion, stress relief, coup blocking', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const other = Object.values(s.characters).find(
      (c) => c.alive && c.id !== ruler.id && c.factionId === 'seville')!;
    setRelationship(s, ruler.id, other.id, 'friend');
    expect(getOpinionBreakdown(s, other.id, ruler.id).reasons
      .some((r) => r.key === 'opinion.friend' && r.value === 35)).toBe(true);
    expect(blocksHostileAction(s, other.id, ruler.id)).toBe(true);
    s.stress = 50;
    s = applyCommand(s, { type: 'tick' });
    if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
    expect(s.stress).toBeLessThan(50);
    setRelationship(s, ruler.id, other.id, 'nemesis');
    expect(getOpinionBreakdown(s, other.id, ruler.id).reasons
      .some((r) => r.key === 'opinion.nemesis' && r.value === -80)).toBe(true);
  });

  it('dynastic feud ignites and weighs on opinion', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const rival = rulerOf(s, 'granada');
    igniteFeud(s, ruler.dynastyId!, rival.dynastyId!, 'execution');
    expect(getOpinionBreakdown(s, rival.id, ruler.id).reasons
      .some((r) => r.key === 'opinion.feud')).toBe(true);
  });

  it('marriage acceptance scoring is deterministic and creates alliance', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    ruler.spouseIds = [];
    const candidates = Object.values(s.characters).filter((c) =>
      c.alive && c.factionId !== 'seville' && !c.spouseIds.length &&
      c.gender !== ruler.gender);
    const scored = candidates.map((c) => ({
      c, ev: evaluateMarriageOffer(s, ruler.id, c.id),
    })).sort((a, b) => b.ev.score - a.ev.score);
    expect(scored.length).toBeGreaterThan(0);
    const again = evaluateMarriageOffer(s, ruler.id, scored[0]!.c.id);
    expect(again.score).toBe(scored[0]!.ev.score);
    if (scored[0]!.ev.accepted) {
      s = applyCommand(s, {
        type: 'proposeMarriage', proposerId: ruler.id, targetId: scored[0]!.c.id,
      });
      expect(s.characters[ruler.id]!.spouseIds).toContain(scored[0]!.c.id);
      expect(s.leagues.some((l) =>
        l.a === 'seville' || l.b === 'seville')).toBe(true);
    }
  });

  it('hostage demand deters war', () => {
    let s = createGame('eve-of-zallaqa', 'seville', '42');
    // Make a neighbor weaker + paying parias, with a minor kinsman.
    const target = 'granada';
    s.tributes.push({ payer: target, receiver: 'seville', amount: 10, untilTick: s.tick + 60 });
    const minor = Object.values(s.characters).find((c) =>
      c.alive && c.factionId === target);
    if (minor) minor.birthYearHijri = 470; // age ~9 in 479 AH
    s = applyCommand(s, { type: 'demandHostage', fromFaction: target });
    expect((s.hostages ?? []).length).toBe(1);
    expect(hostageDeters(s, target, 'seville')).toBe(true);
    expect(warDesire(s, target, 'seville')).toBeLessThan(-50);
  });

  it('guardianship, dilemmas, education tier at 16', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const ward = Object.values(s.characters).find((c) =>
      c.alive && c.factionId === 'seville' && c.id !== ruler.id)!;
    ward.birthYearHijri = 414; // age 8 in 422 AH
    s = applyCommand(s, { type: 'assignGuardian', wardId: ward.id, guardianId: ruler.id });
    expect((s.guardianships ?? []).some((g) => g.wardId === ward.id)).toBe(true);
    for (let i = 0; i < 40 && !s.pendingEducation; i++) {
      s = applyCommand(s, { type: 'tick' });
      if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
      if (s.pendingProposal) s = applyCommand(s, { type: 'proposalResponse', accept: false });
      if (s.pendingPlotDiscovery) s = applyCommand(s, { type: 'plotResponse', action: 'guard' });
    }
    expect(s.pendingEducation).toBeTruthy();
    s = applyCommand(s, { type: 'educationChoice', choice: 0 });
    expect(s.education?.[ward.id]?.dilemmasDone).toContain(8);
    // Fast-forward ward to 16 and tick for education resolution.
    s.characters[ward.id]!.birthYearHijri = 406;
    s.education![ward.id]!.dilemmasDone = [8, 11, 14];
    s = applyCommand(s, { type: 'tick' });
    if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
    expect(s.education?.[ward.id]?.trait?.tier).toBeGreaterThanOrEqual(1);
    expect(s.education?.[ward.id]?.trait?.tier).toBeLessThanOrEqual(4);
  });

  it('AI proposals respect cooldowns; plots can be discovered', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    let proposals = 0;
    for (let i = 0; i < 120; i++) {
      s = applyCommand(s, { type: 'tick' });
      if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
      if (s.pendingProposal) {
        proposals += 1;
        s = applyCommand(s, { type: 'proposalResponse', accept: false });
      }
      if (s.pendingEducation) s = applyCommand(s, { type: 'educationChoice', choice: 0 });
      if (s.pendingPlotDiscovery) s = applyCommand(s, { type: 'plotResponse', action: 'expose' });
    }
    // At most one per category per 12 months over 120 months.
    expect(proposals).toBeLessThanOrEqual(30);
    expect(Number.isFinite(s.factions['seville']!.treasury)).toBe(true);
  });

  it('save/load round-trip preserves relationships, hostages, guardianships', () => {
    let s = createGame('eve-of-zallaqa', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const other = rulerOf(s, 'granada');
    setRelationship(s, ruler.id, other.id, 'rival');
    igniteFeud(s, ruler.dynastyId!, other.dynastyId!, 'execution');
    s.tributes.push({ payer: 'granada', receiver: 'seville', amount: 10, untilTick: s.tick + 60 });
    const minor = Object.values(s.characters).find((c) =>
      c.alive && c.factionId === 'granada')!;
    minor.birthYearHijri = 470;
    s = applyCommand(s, { type: 'demandHostage', fromFaction: 'granada' });
    const ward = Object.values(s.characters).find((c) =>
      c.alive && c.factionId === 'seville' && c.id !== ruler.id)!;
    ward.birthYearHijri = 470;
    s = applyCommand(s, { type: 'assignGuardian', wardId: ward.id, guardianId: ruler.id });
    const exported = exportSave(s, '42', '2026-12-12T00:00:00Z');
    const imported = importSave(exported);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
      expect(imported.envelope.state.relationships?.length).toBe(1);
      expect(imported.envelope.state.hostages?.length).toBe(1);
      expect(imported.envelope.state.guardianships?.length).toBe(1);
    }
  });
});
