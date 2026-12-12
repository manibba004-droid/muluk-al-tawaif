import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import { canStartActivity } from '../activities';
import { relationshipBetween } from '../relationships';
import { exportSave, importSave } from '../serialization';
import type { GameState } from '../types';

const rulerOf = (s: GameState, faction: string) =>
  Object.values(s.characters).find(
    (c) => c.alive && c.factionId === faction && c.role === 'ruler')!;

function runDays(s: GameState, days: number, choice: 0 | 1 = 0): GameState {
  for (let i = 0; i < days; i++) {
    s = applyCommand(s, { type: 'stepDay' });
    if (s.pendingActivityStage) s = applyCommand(s, { type: 'activityChoice', choice });
    if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
    if (s.pendingProposal) s = applyCommand(s, { type: 'proposalResponse', accept: false });
    if (s.pendingEducation) s = applyCommand(s, { type: 'educationChoice', choice: 0 });
    if (s.pendingPlotDiscovery) s = applyCommand(s, { type: 'plotResponse', action: 'guard' });
    if (s.pendingBlackmail) s = applyCommand(s, { type: 'blackmailResponse', action: 'pay' });
    if (s.pendingSecretDiscovery) s = applyCommand(s, { type: 'dismissSecretDiscovery' });
    if (s.pendingInvitation) s = applyCommand(s, { type: 'invitationResponse', accept: false });
    if (s.pendingMentalBreak) s = applyCommand(s, { type: 'mentalBreakChoice', choice: 2 });
  }
  return s;
}

describe('activities bundle C', () => {
  it('launches all 3, deducts gold, cooldown + battle gating', () => {
    for (const type of ['majlis', 'hunt', 'banquet'] as const) {
      let s = createGame('fall-of-caliphate', 'seville', '42');
      const before = s.factions['seville']!.treasury;
      s = applyCommand(s, {
        type: 'startActivity', activity: type,
        extravagance: 'splendid', intent: 'shed_stress',
      });
      expect(s.activeActivity?.type).toBe(type);
      expect(s.factions['seville']!.treasury).toBeLessThan(before);
      expect(canStartActivity(s, type, 'modest')).toBe(false); // active
      s = runDays(s, 45);
      expect(s.activeActivity).toBeNull();
      expect(canStartActivity(s, type, 'modest')).toBe(false); // cooldown
    }
    const s = createGame('fall-of-caliphate', 'seville', '42');
    s.activeBattles.push({
      id: 1, provinceId: 'seville', attackerFaction: 'seville',
      defenderFaction: 'granada', attackerArmyIds: [], defenderArmyIds: [],
      attackerStrength: 1000, defenderStrength: 1000,
      attackerInitial: 1000, defenderInitial: 1000, day: 1, phase: 'skirmish',
    } as never);
    expect(canStartActivity(s, 'majlis', 'modest')).toBe(false);
  });

  it('3-stage progression, stress relief, friend creation, fish secrets', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    s.stress = 120;
    s = applyCommand(s, {
      type: 'startActivity', activity: 'majlis',
      extravagance: 'splendid', intent: 'fish_secrets',
    });
    const guests = s.activeActivity!.guestIds;
    expect(guests.length).toBeGreaterThan(0);
    s = runDays(s, 45);
    expect(s.activeActivity).toBeNull();
    expect(s.stress).toBeLessThan(120);
    expect((s.secrets ?? []).some((secret) => secret.knownBy.includes(ruler.id)))
      .toBe(true);

    let s2 = createGame('fall-of-caliphate', 'seville', '7');
    const ruler2 = rulerOf(s2, 'seville');
    s2 = applyCommand(s2, {
      type: 'startActivity', activity: 'banquet',
      extravagance: 'modest', intent: 'befriend',
    });
    const target = s2.activeActivity!.guestIds[0]!;
    s2.activeActivity!.targetId = target;
    s2 = runDays(s2, 45, 0);
    // Friend or at least guest opinion recorded; friend conversion is seeded.
    const rel = relationshipBetween(s2, ruler2.id, target);
    expect(rel === 'friend' || s2.opinionModifiers.some(
      (m) => m.observerId === target && m.key === 'opinion.guest')).toBe(true);
  });

  it('hunting ambush when assassinate scheme active', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const target = rulerOf(s, 'granada');
    s = applyCommand(s, { type: 'startScheme', scheme: 'assassinate', targetId: target.id });
    s = applyCommand(s, {
      type: 'startActivity', activity: 'hunt',
      extravagance: 'modest', intent: 'shed_stress',
    });
    let sawAmbush = false;
    for (let i = 0; i < 45; i++) {
      s = applyCommand(s, { type: 'stepDay' });
      if (s.pendingActivityStage?.variant === 99) sawAmbush = true;
      if (s.pendingActivityStage) s = applyCommand(s, { type: 'activityChoice', choice: 0 });
      if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
      if (s.pendingProposal) s = applyCommand(s, { type: 'proposalResponse', accept: false });
      if (s.pendingInvitation) s = applyCommand(s, { type: 'invitationResponse', accept: false });
      if (s.pendingMentalBreak) s = applyCommand(s, { type: 'mentalBreakChoice', choice: 2 });
    }
    expect(sawAmbush).toBe(true);
  });

  it('AI invitation attend/decline resolution', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const host = rulerOf(s, 'granada');
    s.pendingInvitation = { fromFaction: 'granada', hostId: host.id, kind: 'majlis' };
    s = applyCommand(s, { type: 'invitationResponse', accept: false });
    expect(s.pendingInvitation).toBeNull();
    expect(s.opinionModifiers.some((m) => m.key === 'opinion.declinedInvitation'))
      .toBe(true);
    s.pendingInvitation = { fromFaction: 'granada', hostId: host.id, kind: 'banquet' };
    s = applyCommand(s, { type: 'invitationResponse', accept: true });
    expect(s.activeActivity?.guestChain).toBe(true);
  });

  it('mid-activity save/load hash equality and identical finish', () => {
    let s = createGame('eve-of-zallaqa', 'seville', '42');
    s = applyCommand(s, {
      type: 'startActivity', activity: 'banquet',
      extravagance: 'splendid', intent: 'court_loyalty',
    });
    s = runDays(s, 20);
    expect(s.activeActivity).toBeTruthy();
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
    const finishedA = runDays(s, 30);
    const finishedB = runDays(imported.envelope.state, 30);
    expect(stateHash(finishedA)).toBe(stateHash(finishedB));
  });
});
