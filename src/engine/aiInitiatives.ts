/** Two-way AI initiatives: incoming offers + hostile plots, rate-limited. */
import type { GameState } from './types';
import { getOpinion } from './opinion';
import { nextRandom } from './rng';
import { blocksHostileAction, relationshipBetween, setRelationship } from './relationships';
import { ageOf, proposeMarriage } from './diplomacy';

export const PROPOSAL_COOLDOWN = 12;

const rulerOf = (s: GameState, faction: string) =>
  Object.values(s.characters).find(
    (c) => c.alive && c.factionId === faction && c.role === 'ruler');

export function aiInitiativesTick(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  s.proposalCooldowns = s.proposalCooldowns ?? {};
  const playerRuler = rulerOf(s, s.playerFaction);
  if (!playerRuler) return;

  // --- Hostile plots progress + detection ---
  s.aiPlots = s.aiPlots ?? [];
  for (const plot of s.aiPlots) {
    if (plot.discovered) continue;
    plot.progress += 8 + nextRandom(s) * 10;
    const vizier = Object.values(s.characters).find((c) =>
      c.alive && c.factionId === s.playerFaction && c.courtOffice === 'vizier');
    const friend = (s.relationships ?? []).some((r) => r.type === 'friend' &&
      (r.a === playerRuler.id || r.b === playerRuler.id));
    const detectChance = 0.08 + (vizier ? 0.12 : 0) + (friend ? 0.1 : 0);
    if (nextRandom(s) < detectChance && !s.pendingPlotDiscovery) {
      plot.discovered = true;
      s.pendingPlotDiscovery = { plotId: plot.id };
      log('ev.plotDiscovered', { a: s.characters[plot.plotterId]?.factionId ?? '' });
    } else if (plot.progress >= 100) {
      const target = s.characters[plot.targetId];
      if (plot.kind === 'assassinate' && target?.alive && nextRandom(s) < 0.45) {
        target.alive = false;
        log('ev.assassination', { a: target.name.en });
      } else if (plot.kind === 'sow_dissent') {
        const me = s.factions[s.playerFaction]!;
        for (const court of Object.keys(me.court) as (keyof typeof me.court)[]) {
          me.court[court] = Math.max(0, me.court[court] - 8);
        }
        log('ev.dissentSown', {});
      }
      plot.progress = -999; // spent
    }
  }
  s.aiPlots = s.aiPlots.filter((p) => p.progress > -900);

  // --- Spawn a hostile plot (cooldown-gated) ---
  const lastPlot = s.proposalCooldowns['plot'] ?? -99;
  if (s.tick - lastPlot >= PROPOSAL_COOLDOWN && s.aiPlots.length === 0) {
    const plotters = Object.values(s.characters).filter((c) =>
      c.alive && c.id !== playerRuler.id &&
      !blocksHostileAction(s, c.id, playerRuler.id) &&
      (getOpinion(s, c.id, playerRuler.id) <= -35 ||
        relationshipBetween(s, c.id, playerRuler.id) === 'rival' ||
        relationshipBetween(s, c.id, playerRuler.id) === 'nemesis'));
    if (plotters.length && nextRandom(s) < 0.35) {
      const plotter = plotters[Math.floor(nextRandom(s) * plotters.length)]!;
      s.aiPlots.push({
        id: `plot-${s.tick}-${plotter.id}`, plotterId: plotter.id,
        targetId: playerRuler.id,
        kind: nextRandom(s) < 0.5 ? 'assassinate' : 'sow_dissent', progress: 0,
      });
      s.proposalCooldowns['plot'] = s.tick;
    }
  }

  // --- Incoming diplomatic offers (one at a time, cooldown per category) ---
  if (s.pendingProposal) return;
  const categories = ['marriage', 'alliance', 'poach'] as const;
  for (const category of categories) {
    const last = s.proposalCooldowns[category] ?? -99;
    if (s.tick - last < PROPOSAL_COOLDOWN) continue;
    if (nextRandom(s) > 0.10) continue;
    const aiFactions = Object.keys(s.factions).filter((id) =>
      id !== s.playerFaction && s.factions[id]!.alive &&
      !(s.wars ?? []).some((w) =>
        (w.a === id && w.b === s.playerFaction) || (w.b === id && w.a === s.playerFaction)))
      .sort();
    if (!aiFactions.length) return;
    const fromFaction = aiFactions[Math.floor(nextRandom(s) * aiFactions.length)]!;
    const proposer = rulerOf(s, fromFaction);
    if (!proposer) continue;
    if (category === 'marriage') {
      const candidate = Object.values(s.characters).find((c) =>
        c.alive && c.factionId === s.playerFaction && !c.spouseIds.length &&
        ageOf(s, c.id) >= 16 && c.gender !== proposer.gender);
      if (!candidate || proposer.spouseIds.length) continue;
      s.pendingProposal = {
        kind: 'marriage', fromFaction, proposerId: proposer.id,
        targetId: candidate.id, gold: 0, tick: s.tick,
      };
    } else if (category === 'alliance') {
      if (s.leagues.some((l) =>
        (l.a === fromFaction && l.b === s.playerFaction) ||
        (l.b === fromFaction && l.a === s.playerFaction))) continue;
      s.pendingProposal = {
        kind: 'alliance', fromFaction, proposerId: proposer.id,
        targetId: playerRuler.id, gold: 0, tick: s.tick,
      };
    } else {
      const courtier = Object.values(s.characters).find((c) =>
        c.alive && c.factionId === s.playerFaction && c.courtOffice);
      if (!courtier) continue;
      s.pendingProposal = {
        kind: 'poach', fromFaction, proposerId: proposer.id,
        targetId: courtier.id, gold: 120, tick: s.tick,
      };
    }
    s.proposalCooldowns[category] = s.tick;
    log('ev.aiProposal', { a: fromFaction });
    return;
  }
}

export function proposalResponse(
  s: GameState, accept: boolean,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const proposal = s.pendingProposal;
  if (!proposal) return;
  s.pendingProposal = null;
  const me = s.factions[s.playerFaction]!;
  if (!accept) {
    if (proposal.kind === 'poach') {
      const courtier = s.characters[proposal.targetId];
      if (courtier) courtier.loyalty = Math.max(0, courtier.loyalty - 10);
    }
    log('ev.proposalRefused', { a: proposal.fromFaction });
    return;
  }
  if (proposal.kind === 'marriage') {
    proposeMarriage(s, proposal.proposerId, proposal.targetId, log);
  } else if (proposal.kind === 'alliance') {
    s.leagues.push({ a: proposal.fromFaction, b: s.playerFaction, untilTick: s.tick + 120 });
    log('ev.allianceFormed', { a: proposal.fromFaction });
  } else {
    const courtier = s.characters[proposal.targetId];
    if (courtier) {
      courtier.factionId = proposal.fromFaction;
      delete courtier.courtOffice;
    }
    me.treasury += proposal.gold;
    log('ev.courtierPoached', { a: proposal.fromFaction, n: proposal.gold });
  }
}

export function plotResponse(
  s: GameState, action: 'imprison' | 'expose' | 'guard',
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const pending = s.pendingPlotDiscovery;
  if (!pending) return;
  const plot = (s.aiPlots ?? []).find((p) => p.id === pending.plotId);
  s.pendingPlotDiscovery = null;
  if (!plot) return;
  const plotter = s.characters[plot.plotterId];
  const me = s.factions[s.playerFaction]!;
  s.aiPlots = (s.aiPlots ?? []).filter((p) => p.id !== plot.id);
  if (action === 'imprison' && plotter) {
    s.prisoners.push({
      characterId: plotter.id, captorFaction: s.playerFaction, sinceTick: s.tick,
    });
    setRelationship(s, plot.targetId, plotter.id, 'rival');
    log('ev.plotterImprisoned', { a: plotter.name.en });
  } else if (action === 'expose') {
    const dynasty = s.dynasties[s.playerFaction];
    if (dynasty) dynasty.ruler.legitimacy = Math.min(100, dynasty.ruler.legitimacy + 6);
    if (plotter) setRelationship(s, plot.targetId, plotter.id, 'nemesis');
    log('ev.plotExposed', { a: plotter?.name.en ?? '' });
  } else {
    me.treasury = Math.max(0, me.treasury - 60);
    log('ev.guardDoubled', {});
  }
}
