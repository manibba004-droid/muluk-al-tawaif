import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import { getOpinionBreakdown } from '../opinion';
import { createSecret, exposeSecret } from '../secrets';
import { blackmailCharacter, grantHook, hookOn, spendHook, strongHookBlocks } from '../hooks';
import { addDread, dreadOf, getIntimidationState, naturalDread } from '../dread';
import { hasJustCause, imprisonCharacter } from '../tyranny';
import { evaluateMarriageOffer } from '../diplomacy';
import { exportSave, importSave } from '../serialization';

const rulerOf = (s: ReturnType<typeof createGame>, faction: string) =>
  Object.values(s.characters).find(
    (c) => c.alive && c.factionId === faction && c.role === 'ruler')!;
const noop = () => undefined;

describe('intrigue bundle B', () => {
  it('secret creation, exposure penalties, just imprisonment flag', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const courtier = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === 'seville' && c.id !== ruler.id)!;
    const secret = createSecret(s, courtier.id, 'murderer', [ruler.id]);
    expect(exposeSecret(s, secret.id, noop)).toBe(true);
    expect(secret.exposed).toBe(true);
    expect(hasJustCause(s, courtier.id)).toBe(true);
    const gained = imprisonCharacter(s, courtier.id, noop);
    expect(gained).toBe(0);
    expect(s.tyranny ?? 0).toBe(0);
  });

  it('vizier find-secrets discovery over time', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const target = rulerOf(s, 'granada');
    createSecret(s, target.id, 'diwan_embezzlement');
    s = applyCommand(s, { type: 'findSecrets', factionId: 'granada' });
    for (let i = 0; i < 60; i++) {
      s = applyCommand(s, { type: 'tick' });
      if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
      if (s.pendingProposal) s = applyCommand(s, { type: 'proposalResponse', accept: false });
      if (s.pendingEducation) s = applyCommand(s, { type: 'educationChoice', choice: 0 });
      if (s.pendingPlotDiscovery) s = applyCommand(s, { type: 'plotResponse', action: 'guard' });
      if (s.pendingBlackmail) s = applyCommand(s, { type: 'blackmailResponse', action: 'pay' });
      if (s.pendingSecretDiscovery) s = applyCommand(s, { type: 'dismissSecretDiscovery' });
      if ((s.secrets ?? []).some((secret) => secret.knownBy.includes(ruler.id))) break;
    }
    expect((s.secrets ?? []).some((secret) =>
      secret.ownerId === target.id && secret.knownBy.includes(ruler.id))).toBe(true);
  });

  it('blackmail math, weak consumption, strong cooldown + coup block', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const target = rulerOf(s, 'granada');
    target.traits = ['greedy'];
    const minor = createSecret(s, target.id, 'diwan_embezzlement', [ruler.id]);
    expect(blackmailCharacter(s, minor.id, noop)).toBe(true);
    expect(hookOn(s, ruler.id, target.id)?.tier).toBe('weak');
    expect(spendHook(s, ruler.id, target.id)).toBe(40);
    expect(hookOn(s, ruler.id, target.id)).toBeUndefined();
    const grave = createSecret(s, target.id, 'murderer', [ruler.id]);
    expect(blackmailCharacter(s, grave.id, noop)).toBe(true);
    expect(hookOn(s, ruler.id, target.id)?.tier).toBe('strong');
    expect(strongHookBlocks(s, target.id, ruler.id)).toBe(true);
    expect(spendHook(s, ruler.id, target.id)).toBe(100);
    expect(spendHook(s, ruler.id, target.id)).toBe(0); // cooldown
  });

  it('hook bonus inside marriage evaluation', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    ruler.spouseIds = [];
    const candidate = Object.values(s.characters).find((c) =>
      c.alive && c.factionId !== 'seville' && !c.spouseIds.length &&
      c.gender !== ruler.gender)!;
    const before = evaluateMarriageOffer(s, ruler.id, candidate.id).score;
    grantHook(s, ruler.id, candidate.id, 'weak', 'test');
    const after = evaluateMarriageOffer(s, ruler.id, candidate.id).score;
    expect(after - before).toBe(40);
  });

  it('dread decay, intimidation tiers, terrified suppression', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const scholar = Object.values(s.characters).find((c) =>
      c.alive && c.factionId === 'seville' && c.id !== ruler.id)!;
    scholar.traits = ['scholarly'];
    scholar.martial = 2;
    addDread(s, ruler.id, 80);
    expect(getIntimidationState(s, scholar.id, ruler.id)).toBe('terrified');
    const brave = Object.values(s.characters).find((c) =>
      c.alive && c.id !== ruler.id && c.id !== scholar.id)!;
    brave.traits = ['warlike', 'just'];
    brave.martial = 10;
    expect(getIntimidationState(s, brave.id, ruler.id)).toBe('unbowed');
    const before = dreadOf(s, ruler.id);
    s = applyCommand(s, { type: 'tick' });
    if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
    expect(dreadOf(s, ruler.id)).toBeLessThan(before);
    expect(naturalDread(['cruel'])).toBe(45);
    expect(naturalDread(['just'])).toBe(0);
  });

  it('tyranny accrual without just cause, decay, opinion penalty', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const courtier = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === 'seville' && c.id !== ruler.id)!;
    const gained = imprisonCharacter(s, courtier.id, noop);
    expect(gained).toBe(20);
    expect(s.tyranny).toBe(20);
    const breakdown = getOpinionBreakdown(s, courtier.id, ruler.id);
    expect(breakdown.reasons.some((r) => r.key === 'opinion.tyranny' && r.value === -20))
      .toBe(true);
    s = applyCommand(s, { type: 'tick' });
    if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
    expect(s.tyranny).toBe(19);
  });

  it('save/load hash equality with secrets, hooks, dread, tyranny', () => {
    const s = createGame('eve-of-zallaqa', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const target = rulerOf(s, 'granada');
    createSecret(s, target.id, 'clandestine_parias', [ruler.id]);
    grantHook(s, ruler.id, target.id, 'strong', 'clandestine_parias');
    addDread(s, ruler.id, 55);
    s.tyranny = 30;
    s.findSecretsTarget = 'granada';
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
      expect(imported.envelope.state.secrets?.length).toBeGreaterThanOrEqual(1);
      expect(imported.envelope.state.hooks?.length).toBe(1);
      expect(imported.envelope.state.tyranny).toBe(30);
    }
  });
});
