import { BOOKMARKS, FACTIONS, FACTION_BY_ID } from './data/factions';
import { PROVINCE_SEEDS, PROVINCE_BY_ID } from './data/provinces';
import { ADJACENCY, edgeBetween, type EdgeKind } from './mapData';
import { nextRandom, randInt, seedFromString } from './rng';
import { COURT_FACTIONS, type Army, type Command, type CourtFactionId, type GameState } from './types';
import {
  dynastyTick, factionMarried, prestigePenaltyMultiplier, traitCourtDrift, traitUpkeepMultiplier,
  MARRIAGE_LEGITIMACY_BOOST, MARRIAGE_MONTHS,
} from './dynasty';
import { startingDynasties } from './data/rulers';
import { applyEventEffects, nextEligibleEvent } from './events';
import { HISTORICAL_EVENTS } from './data/events';
import { aliveInEra, getLineOfSuccession, type Character } from './characters';
import { CHARACTER_PACKS, BOOKMARK_YEAR_HIJRI } from './data/characters/index';
import { generateAndalusiName } from './onomastics';
import { addStress, resolveMentalBreak, stressForAction } from './stress';
import { bribeAgent, schemesTick, startScheme } from './schemes';
import { relationshipsTick, igniteFeud, rivalDefeated } from './relationships';
import { demandHostage, hostageDecision, hostageDeters, proposeMarriage } from './diplomacy';
import { assignGuardian, educationChoice, educationTick } from './education';
import { aiInitiativesTick, plotResponse, proposalResponse } from './aiInitiatives';
import { exposeSecret, secretsTick } from './secrets';
import { blackmailCharacter, grantHook, useHookPayment } from './hooks';
import { addDread, dreadTick } from './dread';
import { addTyranny, hasJustCause, imprisonCharacter, tyrannyTick } from './tyranny';
import { activityChoice, activityDayTick, startActivity } from './activities';
import { enforceSoftCap, expandCourts, seedExtendedFamilies } from './population';
import { castellansTick, parleyCastellan, seedCastellans } from './castellans';
import { seedCkTraits } from './traits';
import { romance, seduce, visitChambers } from './fertility';
import { nameNewborn, pregnancyDayTick } from './pregnancy';
import { aiCourtTick, appointCourtPosition } from './courtPositions';
import { assignCommander, recruitCandidates } from './commanders';
import {
  grantHolding, modifyContract, retractVassal, seedVassalRanks, transferVassal,
} from './vassalage';
import { appointGovernor, dismissGovernor, governorsTick } from './governors';
import { hireWanderer, seedWanderers, wanderersTick } from './wanderers';
import { provincePopTick, seedProvincePop } from './provincePop';
import { buildWork } from './agriculture';
import { autumnHarvest, famineChoice, rollWeather } from './harvest';
import { borrowLoan, computeMonthlyBudget, debaseDinars, loansTick, repayLoan } from './treasury';
import { annexHolding, captureProvinceHoldings, holdingsIn, seedHoldings } from './holdings';
import {
  dismissConcubine, divorceWife, householdChoice, householdTick,
  manumitAndMarry, takeConcubine,
} from './household';
import { enactDecision, lifestyleTick, setLifestyle, unlockPerk } from './lifestyle';
import { emptyMaa, resolveBattle, MAA_COST, MAA_SIZE } from './combat';
import { getOpinion } from './opinion';
import { gregorianFromTotalDays, hijriFromDayCount, hijriToDayCount, GREGORIAN_MONTH_DAYS } from './calendar';
import { advanceBattleDay, travelDaysFor } from './tick';
import { maaEffectiveness } from './combat';
import { declareWar, warBetween, recordCapture, recordBattleWin, warscoreFor, maxTransfer, canWhitePeace } from './war';

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const sortedIds = (r: Record<string, unknown>) => Object.keys(r).sort();
export const MERC_CAPTAINS = ['Rodrigo', 'Yusuf', 'Berenguer', 'Musa', 'Alvar', 'Tariq', 'Sancho', 'Idris'];

function log(s: GameState, key: string, params: Record<string, string | number>): void {
  s.log.push({ tick: s.tick, key, params });
  if (s.log.length > 240) s.log.splice(0, s.log.length - 240);
}

export function createGame(bookmarkId: string, playerFaction: string, seed: string | number): GameState {
  const playerDef = FACTION_BY_ID.get(playerFaction);
  if (!playerDef) throw new Error(`Unknown player faction: ${playerFaction}`);
  if (!playerDef.playable) {
    throw new Error(
      `Faction "${playerFaction}" (${playerDef.nameEn}) is not playable: only Andalusi Muslim ` +
      `polities (Taifas and the 92 AH expedition) can be played; Christian kingdoms and ` +
      `Maghreb imperial powers are AI-only.`,
    );
  }
  const bookmark = BOOKMARKS.find((b) => b.id === bookmarkId) ?? BOOKMARKS[0]!;
  const state: GameState = {
    version: 1, bookmarkId: bookmark.id, playerFaction,
    tick: 0, yearCE: bookmark.startYearCE, monthCE: bookmark.startMonth,
    totalDays: 0, dayCE: 1, activeBattles: [],
    rngState: typeof seed === 'number' ? seed >>> 0 : seedFromString(seed),
    factions: {}, provinces: {}, armies: [], tributes: [], truces: [], leagues: [],
    mercenaries: [], log: [], dynasties: {}, marriages: [], musa: null, emirate: null,
    flags: [], triggeredEventIds: [], pendingEvent: null, characters: {}, regencyControl: 45, lastSaifaYear: 0, almoravid: null, nextArmyId: 1, nextMercId: 1,
    stress: 0, pendingMentalBreak: false, copingTraits: [], schemes: [], opinionModifiers: [],
    rivalries: [], claims: [], lifestyle: null, focusPoints: 0,
    perks: { martial: 0, stewardship: 0, diplomacy: 0, scholarship: 0 },
    prisoners: [], lastBattle: null, wars: [], pariasCooldowns: {}, lastCoupTick: {}, provinceUpgrades: {},
  };
  for (const def of FACTIONS) {
    state.factions[def.id] = {
      id: def.id, treasury: def.treasury, prestige: def.prestige, taxRate: 1,
      court: { nobles: 58, berbers: 55, saqaliba: 60, ulema: 57 },
      warExhaustion: 0, alive: true, guard: 0,
    };
  }
  state.dynasties = startingDynasties(bookmark.id, FACTIONS.map((d) => d.id));
  const bookmarkYearHijri = BOOKMARK_YEAR_HIJRI[bookmark.id] ?? 422;
  for (const character of CHARACTER_PACKS[bookmark.id] ?? []) {
    if (aliveInEra(character, bookmarkYearHijri)) {
      state.characters[character.id] = structuredClone(character);
    }
  }
  for (const seedProv of PROVINCE_SEEDS) {
    const owner = bookmark.owners[seedProv.id] ?? 'seville';
    state.provinces[seedProv.id] = {
      id: seedProv.id, owner,
      garrison: 300 + seedProv.fortification * 160,
      food: 40 + seedProv.fortification * 18,
      unrest: 0, sulhUntilTick: 0,
    };
  }
  for (const def of FACTIONS) {
    const owned = PROVINCE_SEEDS.filter((p) => state.provinces[p.id]?.owner === def.id);
    state.factions[def.id]!.alive = owned.length > 0;
    if (!owned.length) continue;
    const manpower = owned.reduce((sum, p) => sum + p.manpower, 0);
    state.armies.push({
      id: state.nextArmyId++, faction: def.id, province: def.capital,
      strength: 900 + manpower * 110, besieging: null, mercenaryId: null, supplied: true,
    });
  }
  if (bookmark.id === '92ah') {
    state.musa = { arrived: false, rivalry: 0 };
    // Roderic's kingdom: vast, but fractured loyalty and split garrisons.
    state.factions['visigoths']!.court = { nobles: 35, berbers: 30, saqaliba: 40, ulema: 25 };
    for (const pid of provincesOf(state, 'visigoths')) {
      state.provinces[pid]!.garrison = Math.round(state.provinces[pid]!.garrison * 0.6);
      state.provinces[pid]!.unrest = 25;
    }
    const tariqArmy = state.armies.find((a) => a.faction === 'tariq');
    if (tariqArmy) tariqArmy.strength = 7000;
  }
  if (bookmark.id === '138ah') {
    state.emirate = { proclaimed: false, proclaimedTick: -1, revoltSpawned: false };
    // Yusuf al-Fihri: strong resources, severe Qays-Yaman tribal instability.
    state.factions['fihri']!.court = { nobles: 38, berbers: 45, saqaliba: 50, ulema: 34 };
    // Al-Dakhil: loyal retinue, mawali devotion, little gold.
    state.factions['umayyad']!.court = { nobles: 45, berbers: 52, saqaliba: 78, ulema: 62 };
    const dakhilArmy = state.armies.find((a) => a.faction === 'umayyad');
    if (dakhilArmy) dakhilArmy.strength = 4500;
  }
  seedExtendedFamilies(state);
  seedProvincePop(state);
  seedWanderers(state);
  seedHoldings(state);
  expandCourts(state);
  seedCastellans(state);
  seedCkTraits(state);
  seedVassalRanks(state);
  return state;
}

/* ---------------- dates (dual Hijri / Gregorian) ---------------- */
function gregorianToJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12), y2 = y + 4800 - a, m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}
/** Tabular (civil) Islamic calendar conversion. */
export function hijriDate(yearCE: number, monthCE: number): { year: number; month: number } {
  const jdn = gregorianToJdn(yearCE, monthCE, 15);
  let l = jdn - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j = (Math.floor((10985 - l) / 5316)) * (Math.floor((50 * l) / 17719)) + (Math.floor(l / 5670)) * (Math.floor((43 * l) / 15238));
  l = l - (Math.floor((30 - j) / 15)) * (Math.floor((17719 * j) / 50)) - (Math.floor(j / 16)) * (Math.floor((15238 * j) / 43)) + 29;
  const month = Math.floor((24 * l) / 709);
  const year = 30 * n + j - 30;
  return { year, month: clamp(month, 1, 12) };
}

/* ---------------- helpers ---------------- */
export const provincesOf = (s: GameState, faction: string) =>
  sortedIds(s.provinces).filter((id) => s.provinces[id]!.owner === faction);
export const armyStrengthOf = (s: GameState, faction: string) =>
  s.armies.filter((a) => a.faction === faction).reduce((sum, a) => sum + a.strength, 0);
export const factionPower = (s: GameState, faction: string): number => {
  const provs = provincesOf(s, faction);
  const wealth = provs.reduce((sum, id) => sum + (PROVINCE_BY_ID.get(id)?.wealth ?? 0), 0);
  return armyStrengthOf(s, faction) / 100 + wealth * 2 + provs.length * 6 + (s.factions[faction]?.prestige ?? 0) / 4;
};
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const hasTruce = (s: GameState, a: string, b: string) =>
  s.truces.some((t) => t.untilTick > s.tick && pairKey(t.a, t.b) === pairKey(a, b));
export const inLeague = (s: GameState, a: string, b: string) =>
  s.leagues.some((l) => pairKey(l.a, l.b) === pairKey(a, b) &&
    (l.untilTick === undefined || l.untilTick > s.tick));
export const tributeBetween = (s: GameState, payer: string, receiver: string) =>
  s.tributes.find((t) => t.payer === payer && t.receiver === receiver && t.untilTick > s.tick);
function addTruce(s: GameState, a: string, b: string, months: number): void {
  s.truces = s.truces.filter((t) => pairKey(t.a, t.b) !== pairKey(a, b));
  s.truces.push({ a, b, untilTick: s.tick + months });
}
function neighboursOfFaction(s: GameState, faction: string): string[] {
  const out = new Set<string>();
  for (const pid of provincesOf(s, faction)) {
    for (const e of ADJACENCY[pid] ?? []) {
      const owner = s.provinces[e.to]!.owner;
      if (owner !== faction) out.add(owner);
    }
  }
  return [...out].sort();
}

/* ---------------- supply lines ---------------- */
export interface SupplyPath { path: string[]; cost: number; kinds: EdgeKind[] }
/**
 * Dijkstra from an army's province to the nearest friendly (or league-ally)
 * province. Intermediate provinces must be friendly/ally-held: a supply line
 * cannot run through enemy territory. Mountain passes and straits cost more.
 */
export function findSupplyPath(s: GameState, faction: string, from: string): SupplyPath | null {
  const friendly = (pid: string) => {
    const owner = s.provinces[pid]!.owner;
    return owner === faction || inLeague(s, faction, owner);
  };
  if (friendly(from)) return { path: [from], cost: 0, kinds: [] };
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, { from: string; kind: EdgeKind }>();
  const visited = new Set<string>();
  for (;;) {
    let current: string | null = null, best = Infinity;
    for (const [id, d] of dist) if (!visited.has(id) && d < best) { best = d; current = id; }
    if (current === null) return null;
    if (friendly(current)) {
      const path = [current], kinds: EdgeKind[] = [];
      let node = current;
      while (prev.has(node)) { const p = prev.get(node)!; kinds.unshift(p.kind); node = p.from; path.unshift(node); }
      return { path, cost: best, kinds };
    }
    visited.add(current);
    for (const e of ADJACENCY[current] ?? []) {
      if (e.to !== from && !friendly(e.to) && current !== from) continue;
      if (current !== from && !friendly(current)) continue;
      const nd = best + e.cost;
      if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); prev.set(e.to, { from: current, kind: e.kind }); }
    }
  }
}
export const SUPPLY_MAX_COST = 6;
export function isSupplied(s: GameState, army: Army): boolean {
  const path = findSupplyPath(s, army.faction, army.province);
  return path !== null && path.cost <= SUPPLY_MAX_COST;
}
/** Deterministic attrition for one month. */
export function attritionFor(s: GameState, army: Army): number {
  if (!isSupplied(s, army)) return Math.ceil(army.strength * 0.09);
  const path = findSupplyPath(s, army.faction, army.province)!;
  const passes = path.kinds.filter((k) => k === 'mountain_pass' || k === 'sea_strait').length;
  const commander = army.commanderId ? s.characters[army.commanderId] : undefined;
  const mitigation = commander ? Math.min(0.7, commander.martial * 0.06) : 0;
  return Math.ceil(army.strength * 0.008 * passes * (1 - mitigation));
}

/* ---------------- diplomacy ---------------- */
export function grossMonthlyIncome(s: GameState, faction: string): number {
  return Math.round(provincesOf(s, faction).reduce(
    (sum, pid) => sum + (PROVINCE_BY_ID.get(pid)?.wealth ?? 0), 0) * 2.2);
}
export function pariasAmount(s: GameState, payer: string, receiver: string): number {
  const ratio = factionPower(s, receiver) / Math.max(1, factionPower(s, payer));
  const cap = Math.max(4, Math.floor(grossMonthlyIncome(s, payer) * 0.3));
  return clamp(Math.round(14 * ratio), 4, Math.min(60, cap));
}
/** Solvency guard: refuse parias that guarantee a default spiral. */
export function pariasSolvent(s: GameState, payer: string, amount: number): boolean {
  const f = s.factions[payer]!;
  const income = grossMonthlyIncome(s, payer);
  const upkeep = Math.round(s.armies.filter((a) => a.faction === payer)
    .reduce((sum, a) => sum + a.strength, 0) * 0.006) + provincesOf(s, payer).length * 3;
  if (income - upkeep - amount < 0) return false;
  if (f.treasury - amount * 3 < 0 && f.treasury < amount * 3) return false;
  return true;
}
/** Deterministic utility scorer used by AI (and to judge player offers). */
export function aiUtility(s: GameState, actor: string, target: string, action: 'demandTribute' | 'attack' | 'league'): number {
  const me = factionPower(s, actor), them = factionPower(s, target);
  const def = FACTION_BY_ID.get(actor);
  const aggression = (def?.aggression ?? 50) / 100;
  if (action === 'demandTribute') return (me / Math.max(1, them)) * 40 * aggression - (hasTruce(s, actor, target) ? 100 : 0);
  if (action === 'attack') return (me / Math.max(1, them) - 1.15) * 60 * aggression - (s.factions[actor]?.warExhaustion ?? 0) - (hasTruce(s, actor, target) || inLeague(s, actor, target) ? 100 : 0);
  const commonThreat = neighboursOfFaction(s, actor).some((n) => n !== target && factionPower(s, n) > me * 1.2);
  return (commonThreat ? 45 : 5) + (FACTION_BY_ID.get(actor)?.kind === FACTION_BY_ID.get(target)?.kind ? 15 : 0);
}

function agreeTribute(s: GameState, payer: string, receiver: string): boolean {
  const amount = pariasAmount(s, payer, receiver);
  s.pariasCooldowns ??= {};
  if ((s.pariasCooldowns[pairKey(payer, receiver)] ?? -999) > s.tick) return false;
  if (!pariasSolvent(s, payer, amount)) {
    log(s, 'ev.tributeRefused', { a: payer, b: receiver });
    return false;
  }
  s.tributes = s.tributes.filter((t) => !(t.payer === payer && t.receiver === receiver));
  s.tributes.push({ payer, receiver, amount, untilTick: s.tick + 24 });
  addTruce(s, payer, receiver, 24);
  s.factions[payer]!.prestige = clamp(s.factions[payer]!.prestige - 4, 0, 100);
  log(s, 'ev.tributeAgreed', { a: payer, b: receiver });
  return true;
}

/* ---------------- commands ---------------- */
export function applyCommand(prev: GameState, cmd: Command): GameState {
  const s = structuredClone(prev);
  switch (cmd.type) {
    case 'tick': tickInPlace(s); break;
    case 'stepDay': stepDayInPlace(s); break;
    case 'marchArmy': {
      const army = s.armies.find((a) => a.id === cmd.armyId);
      const edge = army ? edgeBetween(army.province, cmd.target) : undefined;
      if (army && edge && !army.march) {
        const commander = army.commanderId ? s.characters[army.commanderId] : undefined;
        army.march = {
          fromProvinceId: army.province, toProvinceId: cmd.target,
          progressDays: 0,
          totalTravelDays: travelDaysFor(edge.kind, commander?.martial ?? 5),
          locked: false,
        };
        army.besieging = null;
      }
      break;
    }
    case 'cancelMarch': {
      const army = s.armies.find((a) => a.id === cmd.armyId);
      if (army?.march && !army.march.locked) army.march = null;
      break;
    }
    case 'declareWar': {
      if (cmd.faction !== cmd.target && !hasTruce(s, cmd.faction, cmd.target)) {
        declareWar(s, cmd.faction, cmd.target);
        log(s, 'ev.warDeclared', { a: cmd.faction, b: cmd.target });
      }
      break;
    }
    case 'peaceTreaty': {
      const enforcer = cmd.kind === 'surrender'
        ? (cmd.target) : cmd.faction;
      if (cmd.kind === 'whitePeace' && !canWhitePeace(s, cmd.faction, cmd.target) &&
          Math.abs(warscoreFor(s, cmd.faction, cmd.target)) < 75) break;
      resolvePeace(s, cmd.faction, cmd.target, cmd.kind, enforcer);
      break;
    }
    case 'investProvince': {
      const prov = s.provinces[cmd.province];
      if (!prov || prov.owner !== s.playerFaction) break;
      s.provinceUpgrades ??= {};
      const up = s.provinceUpgrades[cmd.province] ??=
        { irrigation: 0, fortification: 0, granary: 0 };
      const cost = 220;
      if (up[cmd.kind] >= 3 || s.factions[s.playerFaction]!.treasury < cost) break;
      up[cmd.kind]++;
      s.factions[s.playerFaction]!.treasury -= cost;
      if (cmd.kind === 'granary') prov.food += 60;
      log(s, 'ev.invested', { a: s.playerFaction, province: cmd.province });
      break;
    }
    case 'offerParias': {
      if (cmd.from === cmd.to || tributeBetween(s, cmd.from, cmd.to)) break;
      // Stronger (or greedy) receivers accept; a much weaker receiver refuses the insult.
      const accepts = factionPower(s, cmd.to) > factionPower(s, cmd.from) * 0.55 || cmd.to !== s.playerFaction;
      if (accepts) {
        agreeTribute(s, cmd.from, cmd.to);
        if (cmd.from === s.playerFaction) {
          addStress(s, stressForAction(s.dynasties[s.playerFaction]!.ruler.traits, 'payTribute'));
        }
      }
      break;
    }
    case 'formLeague': {
      if (cmd.from === cmd.to || inLeague(s, cmd.from, cmd.to)) break;
      if (aiUtility(s, cmd.to, cmd.from, 'league') > 12 || cmd.to === s.playerFaction) {
        s.leagues.push({ a: cmd.from, b: cmd.to });
        addTruce(s, cmd.from, cmd.to, 36);
        log(s, 'ev.leagueFormed', { a: cmd.from, b: cmd.to });
      }
      break;
    }
    case 'appease': {
      const f = s.factions[cmd.faction];
      if (!f || f.treasury < 40) break;
      f.treasury -= 40;
      f.court[cmd.court] = clamp(f.court[cmd.court] + 18, 0, 100);
      for (const c of COURT_FACTIONS) if (c !== cmd.court) f.court[c] = clamp(f.court[c] - 2, 0, 100);
      // 138 AH Qays-Yaman polarization: privileging one tribe alienates the other
      // (nobles slot = Qays, ulema slot = Yaman); a standing guard dampens it.
      if (s.bookmarkId === '138ah' && (cmd.court === 'nobles' || cmd.court === 'ulema')) {
        const rival = cmd.court === 'nobles' ? 'ulema' : 'nobles';
        const shift = Math.max(2, 8 - f.guard * 2);
        f.court[rival] = clamp(f.court[rival] - shift, 0, 100);
        log(s, 'ev.polarization', { a: cmd.faction, faction: rival });
      }
      log(s, 'ev.appeased', { a: cmd.faction, faction: cmd.court });
      break;
    }
    case 'setTax': { const f = s.factions[cmd.faction]; if (f) f.taxRate = cmd.taxRate; break; }
    case 'hireMercenaries': hireMercenaries(s, cmd.faction); break;
    case 'moveArmy': {
      const army = s.armies.find((a) => a.id === cmd.armyId);
      if (army) moveArmy(s, army, cmd.target);
      break;
    }
    case 'callAlmoravids': callAlmoravids(s, cmd.faction); break;
    case 'royalMarriage': royalMarriage(s, cmd.from, cmd.to); break;
    case 'assignCommander': {
      const character = s.characters[cmd.characterId];
      const army = s.armies.find((a) => a.id === cmd.armyId);
      if (character?.alive && army && army.faction === s.playerFaction &&
          character.factionId === s.playerFaction &&
          (character.role === 'commander' || character.martial >= 6)) {
        army.commanderId = character.id;
        character.assignedArmyId = army.id;
        character.locationProvinceId = army.province;
        log(s, 'ev.commanderAssigned', { a: s.playerFaction, rulerEn: character.name.en, rulerAr: character.name.ar });
      }
      break;
    }
    case 'appointScholar': {
      const character = s.characters[cmd.characterId];
      if (character?.alive && character.role === 'scholar' && character.factionId === s.playerFaction) {
        for (const other of Object.values(s.characters)) {
          if (other.factionId === s.playerFaction && other.courtOffice === cmd.office) delete other.courtOffice;
        }
        character.courtOffice = cmd.office;
        log(s, 'ev.scholarAppointed', { a: s.playerFaction, rulerEn: character.name.en, rulerAr: character.name.ar });
      }
      break;
    }
    case 'inviteScholar': {
      const character = s.characters[cmd.characterId];
      const me = s.factions[s.playerFaction]!;
      if (character?.alive && character.role === 'scholar' &&
          character.factionId !== s.playerFaction && me.treasury >= 80 &&
          FACTION_BY_ID.get(character.factionId)?.polityGroup === 'andalusi_muslim') {
        me.treasury -= 80;
        // Discontent/unappointed scholars accept more readily (seeded PRNG).
        const acceptChance = (character.courtOffice ? 0.25 : 0.6) + (100 - character.loyalty) / 250;
        if (nextRandom(s) < acceptChance) {
          character.factionId = s.playerFaction;
          delete character.courtOffice;
          character.locationProvinceId = FACTION_BY_ID.get(s.playerFaction)!.capital;
          character.loyalty = 75;
          log(s, 'ev.scholarInvited', { a: s.playerFaction, rulerEn: character.name.en, rulerAr: character.name.ar });
        } else {
          log(s, 'ev.scholarRefused', { a: s.playerFaction, rulerEn: character.name.en, rulerAr: character.name.ar });
        }
      }
      break;
    }
    case 'eventChoice': {
      const pending = s.pendingEvent;
      if (pending) {
        const ev = HISTORICAL_EVENTS.find((e) => e.id === pending.eventId);
        const choice = ev?.choices[cmd.choiceIndex];
        if (ev && choice) {
          applyEventEffects(s, choice.effects, {
            addTruce: (a, b, months) => addTruce(s, a, b, months),
          });
          log(s, 'ev.eventResolved', { event: ev.titleKey, choice: choice.labelKey });
          s.pendingEvent = null;
        }
      }
      break;
    }
    case 'recruitGuard': {
      const f = s.factions[cmd.faction]!;
      if (f.alive && f.guard < 3 && f.treasury >= 150) {
        f.treasury -= 150;
        f.guard += 1;
        f.court.saqaliba = clamp(f.court.saqaliba + 6, 0, 100);
        log(s, 'ev.guardRecruited', { a: cmd.faction });
      }
      break;
    }
    case 'offerSulh': {
      const army = s.armies.find((a) => a.id === cmd.armyId);
      if (army) offerSulh(s, army);
      break;
    }
    case 'offerTaa': {
      const army = s.armies.find((a) => a.id === cmd.armyId);
      if (army) offerTaa(s, army);
      break;
    }
    case 'launchSaifa': {
      launchSaifa(s, cmd.target);
      break;
    }
    case 'startScheme': startScheme(s, cmd.scheme, cmd.targetId); break;
    case 'bribeAgent': bribeAgent(s, cmd.scheme, cmd.agentId); break;
    case 'sendGift': {
      const me = s.factions[s.playerFaction]!;
      const target = s.characters[cmd.targetId];
      const rulerChar = Object.values(s.characters).find(
        (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
      if (target?.alive && rulerChar && me.treasury >= 50) {
        me.treasury -= 50;
        s.opinionModifiers.push({
          observerId: target.id, targetId: rulerChar.id, key: 'opinion.gift',
          value: 25, sinceTick: s.tick, untilTick: s.tick + 60,
        });
        target.loyalty = clamp(target.loyalty + 10, 0, 100);
      }
      break;
    }
    case 'mentalBreakChoice': resolveMentalBreak(s, cmd.choice); break;
    case 'setLifestyle': setLifestyle(s, cmd.lifestyle); break;
    case 'unlockPerk': unlockPerk(s); break;
    case 'enactDecision': {
      if (cmd.decisionId === 'proclaim-caliphate' && caliphateEligible(s)) { s.flags.push('caliphate_proclaimed'); s.dynasties[s.playerFaction]!.ruler.legitimacy = clamp(s.dynasties[s.playerFaction]!.ruler.legitimacy + 20, 0, 100); }
      else if (cmd.decisionId === 'summon-almoravids') callAlmoravids(s, s.playerFaction);
      else enactDecision(s, cmd.decisionId);
      break;
    }
    case 'recruitMaa': {
      const me = s.factions[s.playerFaction]!;
      const army = s.armies.find((a) => a.faction === s.playerFaction && a.mercenaryId === null);
      if (army && me.treasury >= MAA_COST[cmd.maa]) {
        me.treasury -= MAA_COST[cmd.maa];
        army.maa = army.maa ?? emptyMaa();
        army.maa[cmd.maa] += MAA_SIZE;
        army.strength += MAA_SIZE;
        log(s, 'ev.maaRecruited', { a: s.playerFaction, maa: cmd.maa });
      }
      break;
    }
    case 'prisonerAction': {
      const prisoner = s.prisoners.find((pr) => pr.characterId === cmd.characterId &&
        pr.captorFaction === s.playerFaction);
      const character = s.characters[cmd.characterId];
      if (prisoner && character) {
        s.prisoners = s.prisoners.filter((pr) => pr !== prisoner);
        const me = s.factions[s.playerFaction]!;
        if (cmd.action === 'ransom') me.treasury += 100;
        else if (cmd.action === 'execute') {
          character.alive = false;
          s.dynasties[s.playerFaction]!.ruler.legitimacy = clamp(
            s.dynasties[s.playerFaction]!.ruler.legitimacy - 8, 0, 100);
          addStress(s, stressForAction(s.dynasties[s.playerFaction]!.ruler.traits, 'execute'));
          const rulerDynasty = Object.values(s.characters).find(
            (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler')?.dynastyId;
          if (rulerDynasty && character.dynastyId) {
            igniteFeud(s, rulerDynasty, character.dynastyId, 'execution');
          }
          rivalDefeated(s, character.id);
          const rulerChar = Object.values(s.characters).find(
            (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
          if (rulerChar) addDread(s, rulerChar.id, 20);
          if (!hasJustCause(s, character.id)) addTyranny(s, 25);
        } else {
          character.loyalty = clamp(character.loyalty + 15, 0, 100);
          const rulerChar = Object.values(s.characters).find(
            (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
          if (rulerChar && cmd.action === 'release') {
            grantHook(s, rulerChar.id, character.id, 'weak', 'released_prisoner');
          }
        }
        log(s, 'ev.prisonerAction', { a: s.playerFaction, action: cmd.action,
          rulerEn: character.name.en, rulerAr: character.name.ar });
      }
      break;
    }
    case 'proposeMarriage':
      proposeMarriage(s, cmd.proposerId, cmd.targetId, (k, p) => log(s, k, p)); break;
    case 'demandHostage':
      demandHostage(s, cmd.fromFaction, (k, p) => log(s, k, p)); break;
    case 'hostageDecision':
      hostageDecision(s, cmd.hostageId, cmd.action, (k, p) => log(s, k, p)); break;
    case 'assignGuardian': assignGuardian(s, cmd.wardId, cmd.guardianId); break;
    case 'educationChoice': educationChoice(s, cmd.choice); break;
    case 'proposalResponse':
      proposalResponse(s, cmd.accept, (k, p) => log(s, k, p)); break;
    case 'plotResponse':
      plotResponse(s, cmd.action, (k, p) => log(s, k, p)); break;
    case 'findSecrets': s.findSecretsTarget = cmd.factionId; break;
    case 'blackmail':
      blackmailCharacter(s, cmd.secretId, (k, p) => log(s, k, p)); break;
    case 'exposeSecret':
      exposeSecret(s, cmd.secretId, (k, p) => log(s, k, p)); break;
    case 'useHookPayment':
      useHookPayment(s, cmd.targetId, (k, p) => log(s, k, p)); break;
    case 'imprisonCharacter':
      imprisonCharacter(s, cmd.characterId, (k, p) => log(s, k, p)); break;
    case 'dismissSecretDiscovery': s.pendingSecretDiscovery = null; break;
    case 'blackmailResponse': {
      const pending = s.pendingBlackmail;
      s.pendingBlackmail = null;
      if (pending) {
        const ruler = Object.values(s.characters).find(
          (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
        if (cmd.action === 'yield' && ruler) {
          grantHook(s, pending.fromId, ruler.id, 'weak', 'blackmail');
          log(s, 'ev.blackmailYielded', {});
        } else if (cmd.action === 'pay') {
          s.factions[s.playerFaction]!.treasury = Math.max(0,
            s.factions[s.playerFaction]!.treasury - 150);
          log(s, 'ev.blackmailPaid', {});
        } else {
          exposeSecret(s, pending.secretId, (k, p) => log(s, k, p));
        }
      }
      break;
    }
    case 'startActivity':
      startActivity(s, cmd.activity, cmd.extravagance, cmd.intent, cmd.targetId,
        (k, p) => log(s, k, p)); break;
    case 'activityChoice':
      activityChoice(s, cmd.choice, (k, p) => log(s, k, p)); break;
    case 'invitationResponse': {
      const invitation = s.pendingInvitation;
      s.pendingInvitation = null;
      if (invitation) {
        if (cmd.accept) {
          const ruler = Object.values(s.characters).find(
            (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
          if (ruler && !s.activeActivity) {
            s.activeActivity = {
              type: invitation.kind, extravagance: 'modest', intent: 'befriend',
              guestIds: [invitation.hostId], targetId: invitation.hostId,
              stage: 0, day: 0, totalDays: 20, hostId: ruler.id, guestChain: true,
            };
          }
          log(s, 'ev.invitationAccepted', { a: invitation.fromFaction });
        } else {
          s.opinionModifiers.push({
            observerId: invitation.hostId,
            targetId: Object.values(s.characters).find(
              (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler')?.id ?? invitation.hostId,
            key: 'opinion.declinedInvitation', value: -8,
            sinceTick: s.tick, untilTick: s.tick + 60,
          });
          log(s, 'ev.invitationDeclined', { a: invitation.fromFaction });
        }
      }
      break;
    }
    case 'appointGovernor': appointGovernor(s, cmd.provinceId, cmd.characterId); break;
    case 'dismissGovernor':
      dismissGovernor(s, cmd.provinceId, (k, p) => log(s, k, p)); break;
    case 'hireWanderer':
      hireWanderer(s, cmd.characterId, (k, p) => log(s, k, p)); break;
    case 'setTaxPolicy': {
      const policyIndex = { lenient: 0, standard: 1, harsh: 2 } as const;
      s.factions[s.playerFaction]!.taxRate = policyIndex[cmd.policy];
      break;
    }
    case 'borrowLoan': borrowLoan(s, s.playerFaction, cmd.amount); break;
    case 'repayLoan': repayLoan(s, s.playerFaction); break;
    case 'debaseDinars':
      debaseDinars(s, s.playerFaction, (k, p) => log(s, k, p)); break;
    case 'famineChoice': famineChoice(s, cmd.choice, (k, p) => log(s, k, p)); break;
    case 'buildWork': buildWork(s, cmd.provinceId, cmd.work); break;
    case 'annexHolding': {
      const holding = s.holdings?.[cmd.holdingId];
      if (holding && (holding.occupiedBy === s.playerFaction ||
          s.provinces[holding.provinceId]?.owner === s.playerFaction ||
          holdingsIn(s, holding.provinceId).some((h) => h.ownerId === s.playerFaction))) {
        annexHolding(s, cmd.holdingId, s.playerFaction);
        log(s, 'ev.holdingAnnexed', { a: cmd.holdingId });
      }
      break;
    }
    case 'takeConcubine': {
      const ruler = Object.values(s.characters).find(
        (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
      if (ruler) takeConcubine(s, ruler.id, cmd.characterId, (k, p) => log(s, k, p));
      break;
    }
    case 'dismissConcubine': {
      const ruler = Object.values(s.characters).find(
        (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
      if (ruler) dismissConcubine(s, ruler.id, cmd.characterId);
      break;
    }
    case 'manumitMarry': {
      const ruler = Object.values(s.characters).find(
        (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
      if (ruler) manumitAndMarry(s, ruler.id, cmd.characterId, (k, p) => log(s, k, p));
      break;
    }
    case 'divorceWife': {
      const ruler = Object.values(s.characters).find(
        (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
      if (ruler) divorceWife(s, ruler.id, cmd.characterId, (k, p) => log(s, k, p));
      break;
    }
    case 'householdChoice':
      householdChoice(s, cmd.choice, (k, p) => log(s, k, p)); break;
    case 'parleyCastellan':
      parleyCastellan(s, cmd.holdingId, (k, p) => log(s, k, p)); break;
    case 'visitChambers': {
      const ruler = Object.values(s.characters).find(
        (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
      if (ruler) visitChambers(s, ruler.id, cmd.partnerId, (k, p) => log(s, k, p));
      break;
    }
    case 'seduce': {
      const ruler = Object.values(s.characters).find(
        (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
      if (ruler) seduce(s, ruler.id, cmd.targetId, (k, p) => log(s, k, p));
      break;
    }
    case 'romance': {
      const ruler = Object.values(s.characters).find(
        (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
      if (ruler) romance(s, ruler.id, cmd.targetId, (k, p) => log(s, k, p));
      break;
    }
    case 'nameNewborn': nameNewborn(s, cmd.childId, cmd.name); break;
    case 'appointCourtPosition':
      appointCourtPosition(s, s.playerFaction, cmd.position, cmd.characterId); break;
    case 'setHospitality':
      s.hospitality ??= {}; s.hospitality[s.playerFaction] = cmd.tier; break;
    case 'summonChampions':
      recruitCandidates(s, 'champions', (k, p) => log(s, k, p)); break;
    case 'inviteLearned':
      recruitCandidates(s, 'learned', (k, p) => log(s, k, p)); break;
    case 'assignCommander': assignCommander(s, cmd.armyId, cmd.characterId); break;
    case 'setKnightFlag':
      s.knightFlags ??= {}; s.knightFlags[cmd.characterId] = cmd.flag; break;
    case 'grantHolding':
      grantHolding(s, cmd.holdingId, cmd.characterId, (k, p) => log(s, k, p)); break;
    case 'transferVassal': transferVassal(s, cmd.vassalId, cmd.toLiegeId); break;
    case 'retractVassal': retractVassal(s, cmd.vassalId); break;
    case 'modifyContract': modifyContract(s, cmd.vassalId, cmd.tributeRate); break;
    case 'setRealmAuthority':
      s.realmAuthority ??= {}; s.realmAuthority[s.playerFaction] = cmd.tier; break;
    case 'proclaimCaliphate': {
      if (caliphateEligible(s)) {
        const me = s.factions[s.playerFaction]!;
        s.flags.push('caliphate_proclaimed');
        s.dynasties[s.playerFaction]!.ruler.legitimacy =
          clamp(s.dynasties[s.playerFaction]!.ruler.legitimacy + 20, 0, 100);
        me.prestige = clamp(me.prestige + 25, 0, 100);
        // Heightened Fatimid/Leon rivalry: truces with both lapse.
        s.truces = s.truces.filter((tr) =>
          !((tr.a === s.playerFaction && (tr.b === 'fatimids' || tr.b === 'leon')) ||
            (tr.b === s.playerFaction && (tr.a === 'fatimids' || tr.a === 'leon'))));
        log(s, 'ev.caliphateProclaimed', { a: s.playerFaction });
      }
      break;
    }
  }
  return s;
}

function hireMercenaries(s: GameState, faction: string): void {
  const f = s.factions[faction];
  const def = FACTION_BY_ID.get(faction);
  // High regency dominance unlocks full Berber recruitment at lower cost.
  const cost = s.bookmarkId === '366ah' && faction === 'caliphate366' && s.regencyControl >= 70 ? 90 : 120;
  if (!f || !def || f.treasury < cost) return;
  f.treasury -= cost;
  const strength = randInt(s, 900, 1500);
  const captain = MERC_CAPTAINS[randInt(s, 0, MERC_CAPTAINS.length - 1)]!;
  const merc = { id: s.nextMercId++, employer: faction, captain, strength, wage: 18, province: def.capital, unpaidMonths: 0 };
  s.mercenaries.push(merc);
  s.armies.push({ id: s.nextArmyId++, faction, province: def.capital, strength, besieging: null, mercenaryId: merc.id, supplied: true });
  log(s, 'ev.mercHired', { a: faction });
}

function moveArmy(s: GameState, army: Army, target: string): void {
  const edge = edgeBetween(army.province, target);
  if (!edge || army.province === target) return;
  const targetState = s.provinces[target]!;
  const hostile = targetState.owner !== army.faction && !inLeague(s, army.faction, targetState.owner);
  if (hostile && hasTruce(s, army.faction, targetState.owner)) return;
  // Mountain-pass / strait marches bleed men deterministically.
  if (edge.kind === 'mountain_pass') army.strength -= Math.ceil(army.strength * 0.03);
  if (edge.kind === 'sea_strait') army.strength -= Math.ceil(army.strength * 0.02);
  army.province = target;
  const merc = s.mercenaries.find((m) => m.id === army.mercenaryId);
  if (merc) merc.province = target;
  if (hostile) {
    army.besieging = target;
    s.factions[army.faction]!.warExhaustion = clamp(s.factions[army.faction]!.warExhaustion + 4, 0, 100);
    s.factions[army.faction]!.prestige = clamp(
      s.factions[army.faction]!.prestige - 1 * prestigePenaltyMultiplier(s.dynasties[army.faction]!.ruler, 'war'), 0, 100);
    log(s, 'ev.siegeStarted', { a: army.faction, province: target });
    const defenderArmy = s.armies.find((a) => a.faction === targetState.owner && a.province === target);
    s.lastBattle = resolveBattle(s, target, army.faction, targetState.owner,
      army.strength, defenderArmy?.strength ?? targetState.garrison,
      army.maa ?? emptyMaa(), defenderArmy?.maa ?? emptyMaa(),
      PROVINCE_BY_ID.get(target)?.terrain ?? 'plains');
    army.strength = Math.max(100, army.strength - s.lastBattle.attackerCasualties);
    if (defenderArmy) {
      defenderArmy.strength = Math.max(0, defenderArmy.strength - s.lastBattle.defenderCasualties);
    } else {
      targetState.garrison = Math.max(0, targetState.garrison - s.lastBattle.defenderCasualties);
    }
  } else {
    army.besieging = null;
    log(s, 'ev.armyMoved', { a: army.faction, province: target });
  }
}

/**
 * Sulh capitulation pact (modeled on the Pact of Tudmir): a weakened
 * besieged province surrenders peacefully — immediate capture, garrison
 * partly retained, low unrest, but reduced tax output for 60 months.
 */
function offerSulh(s: GameState, army: Army): void {
  if (!army.besieging) return;
  const prov = s.provinces[army.besieging]!;
  const maxFood = 40 + (PROVINCE_BY_ID.get(prov.id)?.fortification ?? 3) * 18;
  const weakened = prov.garrison < army.strength * 0.6 || prov.food < maxFood * 0.5;
  if (!weakened) return;
  const acceptChance = prov.garrison < army.strength * 0.35 ? 1 : 0.7;
  if (nextRandom(s) >= acceptChance) {
    log(s, 'ev.sulhRefused', { a: army.faction, province: prov.id });
    return;
  }
  const oldOwner = prov.owner;
  prov.owner = army.faction; captureProvinceHoldings(s, prov.id, army.faction);
  prov.garrison = Math.max(150, Math.round(prov.garrison * 0.5));
  prov.unrest = 10;
  prov.sulhUntilTick = s.tick + 60;
  army.besieging = null;
  s.factions[army.faction]!.prestige = clamp(s.factions[army.faction]!.prestige + 2, 0, 100);
  if (s.factions[oldOwner]) s.factions[oldOwner]!.prestige = clamp(s.factions[oldOwner]!.prestige - 2, 0, 100);
  if (s.musa?.arrived && army.faction === 'tariq') s.musa.rivalry = clamp(s.musa.rivalry + 5, 0, 100);
  log(s, 'ev.sulhAccepted', { a: army.faction, province: prov.id });
}

/** Andalusi provinces counted for the 300 AH reunification trigger. */
export const ANDALUSI_PROVINCES_300 = [
  'cordoba','jaen','granada','almeria','murcia','valencia','toledo','madrid','guadalajara',
  'cuenca','chinchilla','balearics','seville','huelva','cadiz','silves','badajoz','merida',
  'lisbon','plasencia','coimbra','zaragoza','lleida','tortosa','teruel','ronda','malaga','algeciras',
];

/** Deterministic Caliphate of Cordoba proclamation eligibility (300 AH). */
export function caliphateEligible(s: GameState): boolean {
  if (s.bookmarkId !== '300ah' || s.playerFaction !== 'emirate300') return false;
  if (s.flags.includes('caliphate_proclaimed')) return false;
  const owns = (pid: string) => s.provinces[pid]?.owner === 'emirate300';
  const share = ANDALUSI_PROVINCES_300.filter(owns).length / ANDALUSI_PROVINCES_300.length;
  const hijriYear = Math.round((s.yearCE - 622) * 33 / 32);
  const legitimacy = s.dynasties['emirate300']!.ruler.legitimacy;
  return (owns('cordoba') && owns('seville') && owns('ronda') && share >= 0.65) ||
    (hijriYear >= 316 && legitimacy >= 75 && owns('ronda'));
}

/**
 * Ta'a submission (300 AH): the Emir of Cordoba offers peaceful submission
 * to a weakened autonomous Andalusi lord — province incorporated with low
 * unrest, local commanders recruited, no fortress attrition.
 */
function offerTaa(s: GameState, army: Army): void {
  if (s.bookmarkId !== '300ah' || army.faction !== 'emirate300' || !army.besieging) return;
  const prov = s.provinces[army.besieging]!;
  const oldOwner = prov.owner;
  const oldDef = FACTION_BY_ID.get(oldOwner);
  if (!oldDef || oldDef.polityGroup !== 'andalusi_muslim' || oldOwner === 'emirate300') return;
  const maxFood = 40 + (PROVINCE_BY_ID.get(prov.id)?.fortification ?? 3) * 18;
  const weakened = prov.garrison < army.strength * 0.7 || prov.food < maxFood * 0.6;
  if (!weakened) return;
  const acceptChance = s.flags.includes('amnesty_cordoba') || prov.garrison < army.strength * 0.4 ? 1 : 0.75;
  if (nextRandom(s) >= acceptChance) {
    log(s, 'ev.taaRefused', { a: army.faction, province: prov.id });
    return;
  }
  prov.owner = army.faction; captureProvinceHoldings(s, prov.id, army.faction);
  prov.garrison = Math.max(200, Math.round(prov.garrison * 0.7));
  prov.unrest = 8;
  prov.sulhUntilTick = s.tick + 36;
  army.besieging = null;
  // Recruit the local commanders into the Emir's service.
  for (const character of Object.values(s.characters)) {
    if (character.alive && character.factionId === oldOwner &&
        character.locationProvinceId === prov.id && character.role === 'commander') {
      character.factionId = 'emirate300';
      character.loyalty = clamp(character.loyalty + 10, 0, 100);
    }
  }
  s.factions[army.faction]!.prestige = clamp(s.factions[army.faction]!.prestige + 3, 0, 100);
  s.dynasties[army.faction]!.ruler.legitimacy =
    clamp(s.dynasties[army.faction]!.ruler.legitimacy + 2, 0, 100);
  log(s, 'ev.taaAccepted', { a: army.faction, province: prov.id });
}

/** Seasonal sawa'if: summer expedition against a border Christian province. */
export function saifaAvailable(s: GameState): boolean {
  return s.monthCE >= 6 && s.monthCE <= 8 && s.lastSaifaYear !== s.yearCE &&
    (s.factions[s.playerFaction]?.treasury ?? 0) >= 100;
}
function launchSaifa(s: GameState, target: string): void {
  const me = s.factions[s.playerFaction]!;
  const prov = s.provinces[target];
  if (!prov || !saifaAvailable(s)) return;
  const ownerDef = FACTION_BY_ID.get(prov.owner);
  if (!ownerDef || ownerDef.polityGroup !== 'christian_kingdom') return;
  const armyStrength = s.armies
    .filter((a) => a.faction === s.playerFaction)
    .reduce((sum, a) => sum + a.strength, 0);
  if (armyStrength < 2000) return;
  me.treasury -= 100;
  s.lastSaifaYear = s.yearCE;
  const successChance = clamp(0.35 + armyStrength / (armyStrength + prov.garrison * 4), 0, 0.92);
  if (nextRandom(s) < successChance) {
    const plunder = 90 + Math.round((PROVINCE_BY_ID.get(target)?.wealth ?? 5) * 12);
    me.treasury += plunder;
    me.prestige = clamp(me.prestige + 8, 0, 100);
    prov.garrison = Math.round(prov.garrison * 0.6);
    prov.unrest = clamp(prov.unrest + 15, 0, 100);
    if (s.bookmarkId === '366ah' && s.playerFaction === 'caliphate366') {
      s.regencyControl = clamp(s.regencyControl + 8, 0, 100);
    }
    log(s, 'ev.saifaVictory', { a: s.playerFaction, province: target, amount: plunder });
  } else {
    me.prestige = clamp(me.prestige - 8, 0, 100);
    for (const court of COURT_FACTIONS) me.court[court] = clamp(me.court[court] - 6, 0, 100);
    if (s.bookmarkId === '366ah' && s.playerFaction === 'caliphate366') {
      s.regencyControl = clamp(s.regencyControl - 10, 0, 100);
    }
    log(s, 'ev.saifaDefeat', { a: s.playerFaction, province: target });
  }
}

function royalMarriage(s: GameState, from: string, to: string): void {
  if (from === to || !s.factions[from]?.alive || !s.factions[to]?.alive) return;
  // Only hereditary playable Andalusi Muslim factions, with another Muslim polity.
  const fromDef = FACTION_BY_ID.get(from)!;
  const toDef = FACTION_BY_ID.get(to)!;
  if (!fromDef.playable || s.dynasties[from]!.successionType !== 'hereditary') return;
  if (toDef.polityGroup === 'christian_kingdom') return;
  if (factionMarried(s.marriages, from, s.tick) || factionMarried(s.marriages, to, s.tick)) return;
  s.marriages.push({ a: from, b: to, untilTick: s.tick + MARRIAGE_MONTHS });
  addTruce(s, from, to, MARRIAGE_MONTHS); // timed non-aggression pact
  for (const id of [from, to]) {
    const dynasty = s.dynasties[id]!;
    dynasty.ruler.legitimacy = clamp(dynasty.ruler.legitimacy + MARRIAGE_LEGITIMACY_BOOST, 0, 100);
    s.factions[id]!.prestige = clamp(s.factions[id]!.prestige + 3, 0, 100);
  }
  // Link two real characters across the polities.
  const findSpouse = (faction: string) => Object.values(s.characters)
    .filter((c) => c.alive && c.factionId === faction && c.spouseIds.length === 0 &&
      (c.role === 'family' || c.role === 'ruler'))
    .sort((x, y) => x.birthYearHijri - y.birthYearHijri)[0];
  const spouseA = findSpouse(from);
  const spouseB = findSpouse(to);
  if (spouseA && spouseB && spouseA.id !== spouseB.id) {
    spouseA.spouseIds.push(spouseB.id);
    spouseB.spouseIds.push(spouseA.id);
  }
  log(s, 'ev.royalMarriage', { a: from, b: to });
}

function callAlmoravids(s: GameState, faction: string): void {
  const bookmark = BOOKMARKS.find((b) => b.id === s.bookmarkId);
  if (!bookmark?.almoravidDecision || s.almoravid || faction === 'almoravids') return;
  if (FACTION_BY_ID.get(faction)?.kind !== 'taifa') return;
  s.almoravid = { calledBy: faction, calledTick: s.tick, annexRisk: 0 };
  s.leagues.push({ a: faction, b: 'almoravids' });
  addTruce(s, faction, 'almoravids', 60);
  // Yusuf crosses at Algeciras with a fresh host.
  s.armies.push({ id: s.nextArmyId++, faction: 'almoravids', province: 'algeciras', strength: 6500, besieging: null, mercenaryId: null, supplied: true });
  log(s, 'ev.almoravidsCalled', { a: faction });
}


/* ---------------- CK3 day-by-day clock ---------------- */
/** Absolute tabular Hijri day count for the state's current totalDays. */
export function hijriDayCount(s: GameState): number {
  const bookmark = BOOKMARKS.find((b) => b.id === s.bookmarkId) ?? BOOKMARKS[0]!;
  const startHijri = hijriDate(bookmark.startYearCE, bookmark.startMonth);
  return hijriToDayCount({ year: startHijri.year, month: startHijri.month, day: 1 }) + s.totalDays;
}
export function currentHijriDate(s: GameState) {
  return hijriFromDayCount(hijriDayCount(s));
}

function arriveArmy(s: GameState, army: Army): void {
  const target = army.march!.toProvinceId;
  army.march = null;
  army.province = target;
  const owner = s.provinces[target]!.owner;
  // Mid-battle reinforcement: join an active clash in this province.
  const battle = s.activeBattles.find((b) => b.provinceId === target);
  if (battle) {
    if (army.faction === battle.attackerFaction) {
      battle.attackerArmyIds.push(army.id);
      battle.attackerStrength += army.strength;
      battle.attackerInitial += army.strength;
    } else {
      battle.defenderArmyIds.push(army.id);
      battle.defenderStrength += army.strength;
      battle.defenderInitial += army.strength;
    }
    return;
  }
  const defenders = s.armies.filter((a) => a.province === target && a.faction !== army.faction && !a.march);
  if (owner !== army.faction && (defenders.length > 0 || s.provinces[target]!.garrison > 200)) {
    const defenderStrength = defenders.reduce((sum, a) => sum + a.strength, 0) +
      Math.round(s.provinces[target]!.garrison * 0.35);
    const defenderMaa = defenders[0]?.maa ?? emptyMaa();
    s.activeBattles.push({
      provinceId: target,
      attackerFaction: army.faction, defenderFaction: owner,
      attackerArmyIds: [army.id], defenderArmyIds: defenders.map((a) => a.id),
      attackerStrength: army.strength, defenderStrength,
      attackerInitial: army.strength, defenderInitial: defenderStrength,
      attackerMorale: 100, defenderMorale: 100,
      counterEfficiency: maaEffectiveness(army.maa ?? emptyMaa(), defenderMaa,
        PROVINCE_BY_ID.get(target)?.terrain ?? 'plains'),
      days: 0,
    });
    army.besieging = target;
  } else if (owner !== army.faction) {
    army.besieging = target;
  }
}

function finalizeBattle(s: GameState, battle: (typeof s.activeBattles)[number]): void {
  const attackerWon = battle.defenderMorale <= battle.attackerMorale;
  const applyLosses = (ids: number[], remaining: number, initial: number) => {
    const ratio = initial > 0 ? remaining / initial : 0;
    for (const id of ids) {
      const army = s.armies.find((a) => a.id === id);
      if (army) army.strength = Math.max(0, Math.round(army.strength * ratio));
    }
  };
  applyLosses(battle.attackerArmyIds, battle.attackerStrength, battle.attackerInitial);
  applyLosses(battle.defenderArmyIds, battle.defenderStrength, battle.defenderInitial);
  s.armies = s.armies.filter((a) => a.strength > 0);
  const province = s.provinces[battle.provinceId]!;
  if (attackerWon) {
    province.garrison = Math.round(province.garrison * 0.4);
    const previousOwner = province.owner;
    province.owner = battle.attackerFaction; captureProvinceHoldings(s, province.id, battle.attackerFaction);
    recordCapture(s, battle.attackerFaction, previousOwner, battle.provinceId);
    province.unrest = clamp(province.unrest + 18, 0, 100);
    for (const id of battle.attackerArmyIds) {
      const army = s.armies.find((a) => a.id === id);
      if (army) army.besieging = null;
    }
  } else if (battle.attackerMorale > 35) {
    // Field battle lost but the siege lines hold: food keeps draining.
    for (const id of battle.attackerArmyIds) {
      const army = s.armies.find((a) => a.id === id);
      if (army && army.strength > 400) army.besieging = battle.provinceId;
    }
  } else {
    for (const id of battle.attackerArmyIds) {
      const army = s.armies.find((a) => a.id === id);
      if (army) army.besieging = null;
    }
  }
  s.lastBattle = {
    tick: s.tick, provinceId: battle.provinceId,
    attackerFaction: battle.attackerFaction, defenderFaction: battle.defenderFaction,
    attackerStrength: battle.attackerInitial, defenderStrength: battle.defenderInitial,
    attackerCasualties: battle.attackerInitial - battle.attackerStrength,
    defenderCasualties: battle.defenderInitial - battle.defenderStrength,
    counterEfficiency: battle.counterEfficiency,
    attackerWon,
    champions: [],
  };
  recordBattleWin(s, attackerWon ? battle.attackerFaction : battle.defenderFaction,
    attackerWon ? battle.defenderFaction : battle.attackerFaction);
  log(s, 'ev.battle', { a: battle.attackerFaction, b: battle.defenderFaction });
}

/** One CK3 day: marches, battles, sieges; monthly/yearly pulses on schedule. */
function stepDayInPlace(s: GameState): void {
  if (s.pendingEvent || s.pendingMentalBreak || s.pendingActivityStage) return; // auto-pause
  s.totalDays += 1;
  activityDayTick(s, (key, params) => log(s, key, params));
  pregnancyDayTick(s, (key, params) => log(s, key, params));
  const bookmark = BOOKMARKS.find((b) => b.id === s.bookmarkId) ?? BOOKMARKS[0]!;
  const date = gregorianFromTotalDays(bookmark.startYearCE, bookmark.startMonth, s.totalDays);
  s.yearCE = date.year; s.monthCE = date.month; s.dayCE = date.day;
  if (date.month === 4 && date.day === 1) rollWeather(s);
  if (date.month === 10 && date.day === 1) {
    autumnHarvest(s, (key, params) => log(s, key, params));
  }

  // Multi-day army movement with 50% movement lock.
  for (const army of [...s.armies]) {
    if (!army.march) continue;
    army.march.progressDays += 1;
    if (army.march.progressDays / army.march.totalTravelDays >= 0.5) army.march.locked = true;
    if (army.march.progressDays >= army.march.totalTravelDays) arriveArmy(s, army);
  }
  // Multi-day battles.
  for (const battle of [...s.activeBattles]) {
    if (advanceBattleDay(battle)) {
      finalizeBattle(s, battle);
      s.activeBattles = s.activeBattles.filter((b) => b !== battle);
    }
  }
  // Daily siege progression: food drains smoothly, faster with mangonels.
  for (const army of s.armies) {
    if (!army.besieging) continue;
    const province = s.provinces[army.besieging]!;
    if (province.owner === army.faction) continue;
    const mangonels = army.maa?.mangonels ?? 0;
    // CK3 siege tempo: 45-150 days by fortification tier + granary level.
    const fort = PROVINCE_BY_ID.get(province.id)?.fortification ?? 3;
    const granary = s.provinceUpgrades?.[province.id]?.granary ?? 0;
    const maxFood = 40 + fort * 18 + granary * 60;
    const targetDays = 40 + fort * 11 + granary * 18;
    const commander = army.commanderId ? s.characters[army.commanderId] : undefined;
    const martialBonus = commander ? Math.max(0, commander.martial - 5) * 0.04 : 0;
    const breach = s.totalDays % 15 === 0 && mangonels > 0 && nextRandom(s) < 0.5
      ? maxFood * 0.06 : 0;
    province.food = Math.max(0, province.food -
      (maxFood / targetDays) * (1 + mangonels * 0.22 + martialBonus) - breach);
    if (province.food <= 0 && province.owner !== army.faction) {
      const oldOwner = province.owner;
      province.owner = army.faction; captureProvinceHoldings(s, province.id, army.faction);
      province.garrison = Math.max(200, Math.round(army.strength * 0.15));
      province.food = 30;
      province.unrest = 55;
      army.besieging = null;
      recordCapture(s, army.faction, oldOwner, province.id);
      log(s, 'ev.provinceFell', { a: army.faction, province: province.id });
    }
    if (s.totalDays % 15 === 0 && nextRandom(s) < 0.4) {
      province.garrison = Math.max(0, Math.round(province.garrison * 0.97));
    }
  }
  // Monthly pulse strictly on Gregorian day 1; yearly on 1 Muharram.
  if (date.day === 1) tickInPlace(s, false);
  const hijri = currentHijriDate(s);
  if (hijri.month === 1 && hijri.day === 1) {
    log(s, 'ev.newYear', { a: hijri.year });
  }
}

/* ---------------- monthly tick ---------------- */
function tickInPlace(s: GameState, advanceMonth = true): void {
  if (s.pendingEvent) return; // simulation paused until the player chooses
  s.tick += 1;
  if (advanceMonth) {
    s.totalDays += GREGORIAN_MONTH_DAYS[s.monthCE - 1]! - s.dayCE + 1;
    s.monthCE += 1;
    if (s.monthCE > 12) { s.monthCE = 1; s.yearCE += 1; }
    s.dayCE = 1;
  }
  schemesTick(s, (key, params) => log(s, key, params));
  relationshipsTick(s);
  educationTick(s, (key, params) => log(s, key, params));
  aiInitiativesTick(s, (key, params) => log(s, key, params));
  secretsTick(s, (key, params) => log(s, key, params));
  dreadTick(s);
  tyrannyTick(s);
  governorsTick(s, (key, params) => log(s, key, params));
  wanderersTick(s);
  provincePopTick(s);
  enforceSoftCap(s);
  loansTick(s, (key, params) => log(s, key, params));
  householdTick(s, (key, params) => log(s, key, params));
  castellansTick(s);
  aiCourtTick(s);
  lifestyleTick(s);
  // Opinion-driven court loyalty drift + commander defection pressure.
  {
    const rulerChar = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
    if (rulerChar) {
      const courtiers = Object.values(s.characters).filter(
        (c) => c.alive && c.factionId === s.playerFaction && c.id !== rulerChar.id);
      if (courtiers.length) {
        const avg = courtiers.reduce((sum, c) => sum + getOpinion(s, c.id, rulerChar.id), 0) / courtiers.length;
        const me = s.factions[s.playerFaction]!;
        for (const court of COURT_FACTIONS) {
          me.court[court] = clamp(me.court[court] + (avg > 25 ? 0.3 : avg < -25 ? -0.5 : 0), 0, 100);
        }
      }
    }
  }

  // Economy, court drift, war exhaustion decay.
  for (const id of sortedIds(s.factions)) {
    const f = s.factions[id]!;
    if (!f.alive) continue;
    const provs = provincesOf(s, id);
    const budget = computeMonthlyBudget(s, id);
    const upkeep = budget.expenses;
    f.treasury += budget.net;
    // AI fiscal discipline: disband mercenaries in peacetime / low reserves.
    if (id !== s.playerFaction) {
      const atWar = (s.wars ?? []).some((w) => w.a === id || w.b === id) ||
        s.armies.some((a) => a.faction === id && a.besieging);
      if (!atWar || f.treasury < upkeep * 3) {
        for (const merc of s.mercenaries.filter((m) => m.employer === id)) {
          s.armies = s.armies.filter((a) => a.mercenaryId !== merc.id);
          log(s, 'ev.mercDisbanded', { a: id });
        }
        s.mercenaries = s.mercenaries.filter((m) => m.employer !== id);
      }
      // AI replenishes depleted field armies when solvent.
      const fieldArmy = s.armies.filter((a) => a.faction === id && a.mercenaryId === null)
        .sort((a, b) => b.strength - a.strength)[0];
      if (fieldArmy && fieldArmy.strength < 3200 && f.treasury > 260) {
        fieldArmy.strength += 220; f.treasury -= 34;
      }
      // Solvent AI invests surplus in irrigation (gold sink with ROI).
      if (f.treasury > 900 && provs.length) {
        const target = provs[0]!;
        s.provinceUpgrades ??= {};
        const up = s.provinceUpgrades[target] ??= { irrigation: 0, fortification: 0, granary: 0 };
        if (up.irrigation < 3) { up.irrigation++; f.treasury -= 220; }
      }
    }
    f.warExhaustion = clamp(f.warExhaustion - 1, 0, 100);
    const paying = s.tributes.some((t) => t.payer === id && t.untilTick > s.tick);
    f.court.nobles = clamp(f.court.nobles + (f.taxRate === 2 ? -2 : f.taxRate === 0 ? 1 : 0) - (paying ? 1 : 0), 0, 100);
    f.court.berbers = clamp(f.court.berbers - (f.warExhaustion > 40 ? 2 : 0) + (paying ? -1 : 0), 0, 100);
    f.court.saqaliba = clamp(f.court.saqaliba + (f.treasury < 0 ? -3 : 0), 0, 100);
    f.court.ulema = clamp(f.court.ulema + (f.taxRate === 2 ? -2 : 0) - (paying ? 2 : 0), 0, 100);
    const ruler = s.dynasties[id]?.ruler;
    if (ruler) for (const c of COURT_FACTIONS) f.court[c] = clamp(f.court[c] + traitCourtDrift(ruler, c), 0, 100);
    for (const c of COURT_FACTIONS) {
      if (f.court[c] < 55) f.court[c] = clamp(f.court[c] + 0.9, 0, 100);
    }
    // Garrison food slowly restocks in peacetime provinces.
    for (const pid of provs) {
      const p = s.provinces[pid]!;
      const besieged = s.armies.some((a) => a.besieging === pid);
      if (!besieged) p.food = clamp(p.food + 6, 0, 40 + (PROVINCE_BY_ID.get(pid)?.fortification ?? 3) * 18);
      p.unrest = clamp(p.unrest - 1, 0, 100);
    }
  }

  // Parias payments; bankruptcy breaks the truce.
  for (const t of [...s.tributes].sort((x, y) => x.payer.localeCompare(y.payer))) {
    if (t.untilTick <= s.tick) { s.tributes = s.tributes.filter((x) => x !== t); continue; }
    const payer = s.factions[t.payer]!, receiver = s.factions[t.receiver]!;
    if (payer.treasury < 0) {
      s.tributes = s.tributes.filter((x) => x !== t);
      s.truces = s.truces.filter((x) => pairKey(x.a, x.b) !== pairKey(t.payer, t.receiver));
      payer.prestige = clamp(payer.prestige - 10 * prestigePenaltyMultiplier(s.dynasties[t.payer]!.ruler, 'tribute'), 0, 100);
      log(s, 'ev.tributeBankrupt', { a: t.payer, b: t.receiver });
      s.pariasCooldowns ??= {};
      s.pariasCooldowns[pairKey(t.payer, t.receiver)] = s.tick + 24;
    } else {
      void receiver; // transfer already settled in computeMonthlyBudget
      payer.prestige = clamp(payer.prestige - 0.4 * prestigePenaltyMultiplier(s.dynasties[t.payer]!.ruler, 'tribute'), 0, 100);
      const payerRuler = s.dynasties[t.payer]!.ruler;
      payerRuler.legitimacy = clamp(payerRuler.legitimacy - 0.3 * prestigePenaltyMultiplier(payerRuler, 'tribute'), 0, 100);
      if (t.payer === s.playerFaction || t.receiver === s.playerFaction) {
        log(s, 'ev.tributePaid', { a: t.payer, b: t.receiver, amount: t.amount });
      }
    }
  }

  // Mercenary wages; unpaid companies defect and pillage.
  for (const merc of [...s.mercenaries].sort((a, b) => a.id - b.id)) {
    const employer = s.factions[merc.employer]!;
    if (employer.treasury >= merc.wage) { employer.treasury -= merc.wage; merc.unpaidMonths = 0; continue; }
    merc.unpaidMonths += 1;
    if (merc.unpaidMonths >= 2) {
      const army = s.armies.find((a) => a.mercenaryId === merc.id);
      const pillageTarget = provincesOf(s, merc.employer)[0] ?? merc.province;
      const prov = s.provinces[pillageTarget]!;
      prov.garrison = Math.max(0, prov.garrison - 400);
      prov.food = Math.max(0, prov.food - 30);
      employer.treasury -= 50;
      employer.prestige = clamp(employer.prestige - 6, 0, 100);
      log(s, 'ev.mercDefected', { a: merc.employer, province: pillageTarget });
      // Half the time (seeded) they switch to a neighbouring rival instead of disbanding.
      const rivals = neighboursOfFaction(s, merc.employer).filter((r) => s.factions[r]?.alive);
      if (army && rivals.length && nextRandom(s) < 0.5) {
        army.faction = rivals[0]!; army.mercenaryId = null; army.besieging = null;
      } else if (army) {
        s.armies = s.armies.filter((a) => a.id !== army.id);
      }
      s.mercenaries = s.mercenaries.filter((m) => m.id !== merc.id);
    }
  }

  // Court crises.
  for (const id of sortedIds(s.factions)) {
    const f = s.factions[id]!;
    if (!f.alive) continue;
    for (const court of COURT_FACTIONS) {
      if (f.court[court] + f.guard * 8 >= 15) continue; // standing guard dampens coup risk
      s.lastCoupTick ??= {};
      if (s.tick - (s.lastCoupTick[`${id}:${court}`] ?? -999) < 36) continue; // post-coup stabilization
      const legitimacy = s.dynasties[id]?.ruler.legitimacy ?? 50;
      if (legitimacy >= 45 && f.court[court] >= 12) continue; // genuine crisis only
      s.lastCoupTick[`${id}:${court}`] = s.tick;
      // High regency dominance suppresses palace coups in 366 AH Cordoba.
      if (s.bookmarkId === '366ah' && id === 'caliphate366' && s.regencyControl >= 70 && court === 'saqaliba') continue;
      if (court === 'saqaliba') {
        f.treasury -= 80; f.prestige = clamp(f.prestige - 15, 0, 100);
        log(s, 'ev.coup', { a: id, faction: court });
      } else if (court === 'berbers') {
        const provs = provincesOf(s, id);
        const target = provs[provs.length - 1];
        if (target) { s.provinces[target]!.garrison = 0; log(s, 'ev.garrisonDefect', { a: id, province: target }); }
      } else {
        f.treasury -= 60;
        log(s, 'ev.taxStrike', { a: id, faction: court });
      }
      f.court[court] = 38; // crisis burns itself out
    }
  }

  // Sieges, supply, attrition.
  for (const army of [...s.armies].sort((a, b) => a.id - b.id)) {
    army.supplied = isSupplied(s, army);
    const attrition = attritionFor(s, army);
    if (attrition > 0) {
      army.strength -= attrition;
      if (!army.supplied && army.faction === s.playerFaction) {
        log(s, 'ev.attrition', { a: army.faction, province: army.province, amount: attrition });
      }
    }
    if (army.besieging) {
      s.factions[army.faction]!.treasury -= Math.round(3 * traitUpkeepMultiplier(s.dynasties[army.faction]!.ruler));
      const prov = s.provinces[army.besieging]!;
      const fort = PROVINCE_BY_ID.get(prov.id)?.fortification ?? 3;
      const commander = army.commanderId ? s.characters[army.commanderId] : undefined;
      const siegeFactor = commander ? 0.8 + commander.martial * 0.05 : 1;
      prov.food -= Math.max(1, Math.round((army.strength / 900) * siegeFactor) - Math.floor(fort / 3));
      prov.garrison -= Math.max(10, Math.round(army.strength * 0.012 * siegeFactor) - fort * 4);
      army.strength -= Math.max(5, Math.round(prov.garrison * 0.01));
      if (prov.food <= 0 || prov.garrison <= 0) {
        const oldOwner = prov.owner;
        prov.owner = army.faction; captureProvinceHoldings(s, prov.id, army.faction); captureProvinceHoldings(s, prov.id, army.faction);
        prov.garrison = Math.max(200, Math.round(army.strength * 0.15));
        prov.food = 30;
        prov.unrest = 60; // stormed: full plunder, high unrest
        prov.sulhUntilTick = 0;
        s.factions[army.faction]!.treasury += (PROVINCE_BY_ID.get(prov.id)?.wealth ?? 0) * 16;
        if (s.musa?.arrived && army.faction === 'tariq') s.musa.rivalry = clamp(s.musa.rivalry + 5, 0, 100);
        army.besieging = null;
        s.factions[army.faction]!.prestige = clamp(s.factions[army.faction]!.prestige + 5, 0, 100);
        if (s.factions[oldOwner]) s.factions[oldOwner]!.prestige = clamp(s.factions[oldOwner]!.prestige - 5, 0, 100);
        recordCapture(s, army.faction, oldOwner, prov.id);
        log(s, 'ev.provinceFell', { a: army.faction, province: prov.id });
      }
    }
  }
  s.armies = s.armies.filter((a) => a.strength > 50);
  for (const id of sortedIds(s.factions)) s.factions[id]!.alive = provincesOf(s, id).length > 0;

  // Dynasties: succession, regency and usurpation crises.
  for (const id of sortedIds(s.factions)) {
    const f = s.factions[id]!;
    if (!f.alive) continue;
    const rulerChar = Object.values(s.characters).find((c) => c.alive && c.role === 'ruler' && c.factionId === id);
    const hijriYear = Math.round((s.yearCE - 622) * 33 / 32);
    const successorChar = rulerChar ? getLineOfSuccession(s.characters, rulerChar.id, hijriYear)[0] : undefined;
    const hasPhysician = Object.values(s.characters).some((c) => c.alive && c.factionId === id && c.courtOffice === 'physician');
    const event = dynastyTick(s, id, s.dynasties[id]!, {
      tick: s.tick, yearCE: s.yearCE, court: f.court,
      christian: FACTION_BY_ID.get(id)?.kind === 'christian',
      successor: successorChar ? {
        nameEn: successorChar.name.en, nameAr: successorChar.name.ar,
        birthYear: s.yearCE - (hijriYear - successorChar.birthYearHijri),
      } : undefined,
      mortalityMultiplier: hasPhysician ? 0.6 : 1,
    });
    if (event) {
      if (event.kind === 'usurpation') {
        f.prestige = clamp(f.prestige - 12, 0, 100);
        f.treasury -= 60;
        for (const c of COURT_FACTIONS) f.court[c] = clamp(f.court[c] + 10, 0, 100);
      } else if (event.kind === 'mutiny') {
        f.prestige = clamp(f.prestige - 8, 0, 100);
        f.treasury -= 40;
        for (const c of COURT_FACTIONS) f.court[c] = clamp(f.court[c] - 5, 0, 100);
      } else if (event.kind === 'recall') {
        f.prestige = clamp(f.prestige - 4, 0, 100);
      } else if (event.kind === 'regency') {
        f.prestige = clamp(f.prestige - 6, 0, 100);
        for (const c of COURT_FACTIONS) f.court[c] = clamp(f.court[c] - 8, 0, 100);
      }
      log(s, `ev.${event.kind}`, { a: id, rulerEn: event.rulerEn, rulerAr: event.rulerAr });
    }
  }
  s.marriages = s.marriages.filter((m) => m.untilTick > s.tick);

  // 92 AH: arrival of Musa ibn Nusayr (93 AH, or when Toledo/Córdoba is threatened).
  if (s.bookmarkId === '92ah' && s.musa) {
    const threatened = ['toledo', 'cordoba'].some((pid) =>
      s.provinces[pid]!.owner === 'tariq' ||
      s.armies.some((a) => a.faction === 'tariq' && a.besieging === pid));
    if (!s.musa.arrived && (s.tick >= 12 || threatened)) {
      s.musa.arrived = true;
      s.musa.rivalry = 50;
      s.armies.push({ id: s.nextArmyId++, faction: 'ifriqiya', province: 'algeciras', strength: 5000, besieging: null, mercenaryId: null, supplied: true });
      s.leagues.push({ a: 'tariq', b: 'ifriqiya' });
      addTruce(s, 'tariq', 'ifriqiya', 120);
      log(s, 'ev.musaArrived', { a: 'ifriqiya', b: 'tariq' });
    }
    if (s.musa.arrived) {
      // Command rivalry erodes the Damascus Mandate (ulema slot) loyalty.
      const tariqCourt = s.factions['tariq']!.court;
      tariqCourt.ulema = clamp(tariqCourt.ulema - s.musa.rivalry * 0.02, 0, 100);
      s.musa.rivalry = clamp(s.musa.rivalry - 0.2, 0, 100);
    }
  }

  // 138 AH: proclamation of the Emirate + Abbasid-backed revolt.
  if (s.bookmarkId === '138ah' && s.emirate) {
    const umayyad = s.factions['umayyad']!;
    if (!s.emirate.proclaimed && umayyad.alive &&
        (s.provinces['cordoba']!.owner === 'umayyad' || provincesOf(s, 'fihri').length === 0)) {
      s.emirate.proclaimed = true;
      s.emirate.proclaimedTick = s.tick;
      s.dynasties['umayyad']!.ruler.legitimacy = clamp(s.dynasties['umayyad']!.ruler.legitimacy + 20, 0, 100);
      umayyad.prestige = clamp(umayyad.prestige + 15, 0, 100);
      // Wavering Syrian-jund provinces adjacent to Cordoba flip if mawali are loyal.
      if (umayyad.court.saqaliba > 60) {
        for (const edge of ADJACENCY['cordoba'] ?? []) {
          const prov = s.provinces[edge.to]!;
          if (prov.owner === 'fihri') { prov.owner = 'umayyad'; prov.unrest = Math.min(prov.unrest, 15); }
        }
      }
      log(s, 'ev.emirateProclaimed', { a: 'umayyad' });
    }
    if (s.emirate.proclaimed && !s.emirate.revoltSpawned && s.tick >= s.emirate.proclaimedTick + 6) {
      s.emirate.revoltSpawned = true;
      const beja = s.provinces['silves']!; // Beja / Gharb sector
      if (beja.owner === 'umayyad') beja.owner = 'abbasidrebels';
      s.factions['abbasidrebels']!.alive = true;
      s.armies.push({ id: s.nextArmyId++, faction: 'abbasidrebels', province: 'silves', strength: 3500, besieging: null, mercenaryId: null, supplied: true });
      log(s, 'ev.abbasidRevolt', { a: 'abbasidrebels', province: 'silves' });
    }
  }

  runAI(s);

  // Characters: mortality, births, scholar bonuses, pretenders (seeded PRNG).
  {
    const hijriYear = Math.round((s.yearCE - 622) * 33 / 32);
    for (const character of Object.values(s.characters).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (!character.alive) continue;
      const age = hijriYear - character.birthYearHijri;
      const deathChance = age < 50 ? 0.0004 : age < 65 ? 0.002 : age < 80 ? 0.006 : 0.02;
      if (nextRandom(s) < deathChance) {
        character.alive = false;
        delete character.courtOffice;
        if (character.factionId === s.playerFaction) {
          log(s, 'ev.characterDied', { a: character.factionId, rulerEn: character.name.en, rulerAr: character.name.ar });
        }
        continue;
      }
      // Births to married dynasty couples.
      if (character.gender === 'F' && age >= 16 && age <= 40 && character.spouseIds.length > 0 &&
          nextRandom(s) < 0.03) {
        const father = s.characters[character.spouseIds[0]!];
        if (father?.alive) {
          const gender = nextRandom(s) < 0.5 ? 'M' : 'F';
          const name = generateAndalusiName(s, gender, father.name.en);
          const childId = `child-${s.tick}-${character.id}`;
          const child: Character = {
            id: childId, name, gender, birthYearHijri: hijriYear,
            alive: true, isHistorical: false,
            fatherId: father.id, motherId: character.id, spouseIds: [],
            role: 'family', factionId: father.factionId,
            locationProvinceId: character.locationProvinceId,
            martial: 3 + Math.floor(nextRandom(s) * 6),
            statecraft: 3 + Math.floor(nextRandom(s) * 6),
            learning: 3 + Math.floor(nextRandom(s) * 6),
            loyalty: 80, traits: ['just'],
          };
          const childDynasty = father.dynastyId ?? character.dynastyId;
          if (childDynasty) child.dynastyId = childDynasty;
          s.characters[childId] = child;
          if (child.factionId === s.playerFaction) {
            log(s, 'ev.characterBorn', { a: child.factionId, rulerEn: name.en, rulerAr: name.ar });
          }
        }
      }
    }
    // Scholar office bonuses for the player realm.
    const me = s.factions[s.playerFaction]!;
    for (const character of Object.values(s.characters)) {
      if (!character.alive || character.factionId !== s.playerFaction || !character.courtOffice) continue;
      if (character.courtOffice === 'qadi') me.court.ulema = clamp(me.court.ulema + 0.3, 0, 100);
      if (character.courtOffice === 'poet') {
        me.court.nobles = clamp(me.court.nobles + 0.3, 0, 100);
        me.prestige = clamp(me.prestige + 0.1, 0, 100);
      }
      if (character.courtOffice === 'vizier') me.court.nobles = clamp(me.court.nobles + 0.1, 0, 100);
    }
    // Dynasty continuity: cadet/kinsman heir fallback + ruler marriage.
    for (const [fid, dynasty] of Object.entries(s.dynasties)) {
      if (!s.factions[fid]?.alive) continue;
      if (!dynasty.heir) {
        const cadet = Object.values(s.characters)
          .filter((c) => c.alive && c.factionId === fid && c.gender === 'M' &&
            hijriYear - c.birthYearHijri >= 14 && c.role !== 'ruler')
          .sort((a, b) => b.loyalty - a.loyalty)[0];
        if (cadet) {
          dynasty.heir = {
            nameEn: cadet.name.en, nameAr: cadet.name.ar,
            birthYear: s.yearCE - (hijriYear - cadet.birthYearHijri),
          };
        }
      }
      const rulerChar = Object.values(s.characters).find(
        (c) => c.alive && c.role === 'ruler' && c.factionId === fid);
      if (rulerChar && rulerChar.spouseIds.length === 0 &&
          hijriYear - rulerChar.birthYearHijri >= 16 &&
          hijriYear - rulerChar.birthYearHijri <= 55 && nextRandom(s) < 0.04) {
        const spouseId = `spouse-${fid}-${s.tick}`;
        if (!s.characters[spouseId]) {
          const name = generateAndalusiName(s, 'F', rulerChar.name.en);
          s.characters[spouseId] = {
            id: spouseId, name, gender: 'F',
            birthYearHijri: hijriYear - 22, alive: true, isHistorical: false,
            spouseIds: [rulerChar.id], role: 'family', factionId: fid,
            locationProvinceId: rulerChar.locationProvinceId,
            martial: 3, statecraft: 6, learning: 6, loyalty: 85, traits: ['diplomatic'],
            ...(rulerChar.dynastyId ? { dynastyId: rulerChar.dynastyId } : {}),
          };
          rulerChar.spouseIds.push(spouseId);
        }
      }
    }
    // Pretenders: disloyal adult dynasty males when legitimacy collapses.
    const rulerLegitimacy = s.dynasties[s.playerFaction]!.ruler.legitimacy;
    for (const character of Object.values(s.characters)) {
      if (!character.alive || character.factionId !== s.playerFaction || character.role === 'ruler') continue;
      const age = hijriYear - character.birthYearHijri;
      const shouldClaim = rulerLegitimacy < 30 && character.gender === 'M' && age >= 16 &&
        character.loyalty < 50 && !!character.dynastyId;
      if (shouldClaim && !character.isClaimant) {
        character.isClaimant = true;
        me.court.nobles = clamp(me.court.nobles - 5, 0, 100);
        log(s, 'ev.pretender', { a: s.playerFaction, rulerEn: character.name.en, rulerAr: character.name.ar });
      } else if (!shouldClaim && character.isClaimant) {
        character.isClaimant = false;
      }
    }
  }

  // 366 AH regency dominance dynamics.
  if (s.bookmarkId === '366ah' && s.factions['caliphate366']?.alive) {
    const court = s.factions['caliphate366']!;
    if (s.regencyControl >= 70) {
      court.court.ulema = clamp(court.court.ulema - 1.2, 0, 100); // frontier army
      court.court.saqaliba = clamp(court.court.saqaliba - 1.2, 0, 100); // palace eunuchs
      court.court.berbers = clamp(court.court.berbers + 0.3, 0, 100); // Zanata contingent
    } else if (s.regencyControl < 30 && nextRandom(s) < 0.08) {
      // Umayyad restoration coup / Ghalib's break.
      s.dynasties['caliphate366']!.ruler.legitimacy =
        clamp(s.dynasties['caliphate366']!.ruler.legitimacy - 8, 0, 100);
      court.prestige = clamp(court.prestige - 10, 0, 100);
      s.truces = s.truces.filter((tr) =>
        !((tr.a === 'caliphate366' && tr.b === 'medinaceli') ||
          (tr.b === 'caliphate366' && tr.a === 'medinaceli')));
      s.regencyControl = 35;
      log(s, 'ev.regencyCoup', { a: 'caliphate366' });
    }
  }

  // Declarative historical events: deterministic lexicographical evaluation.
  if (!s.pendingEvent) {
    const ev = nextEligibleEvent(s, HISTORICAL_EVENTS);
    if (ev) {
      s.pendingEvent = { eventId: ev.id, faction: s.playerFaction, triggeredTick: s.tick };
      if (ev.isUnique) s.triggeredEventIds.push(ev.id);
    }
  }

  // Almoravid annexation risk grows after the relief.
  if (s.almoravid && s.tick - s.almoravid.calledTick > 14) {
    s.almoravid.annexRisk = clamp(s.almoravid.annexRisk + 4, 0, 90);
    if (nextRandom(s) * 100 < s.almoravid.annexRisk * 0.35) {
      const victim = s.almoravid.calledBy;
      for (const pid of provincesOf(s, victim)) s.provinces[pid]!.owner = 'almoravids';
      s.factions[victim]!.alive = false;
      log(s, 'ev.almoravidAnnex', { a: victim });
      s.almoravid = null;
    }
  }
  s.truces = s.truces.filter((t) => t.untilTick > s.tick);
}

/* ---------------- deterministic AI ---------------- */
/** Seeded war-desire score: traits, strength ratio, claims, era pressure. */
export function warDesire(s: GameState, actor: string, target: string): number {
  const me = factionPower(s, actor), them = factionPower(s, target);
  const ratio = me / Math.max(1, them);
  const def = FACTION_BY_ID.get(actor);
  const aggression = (def?.aggression ?? 50) / 100;
  const traits = s.dynasties[actor]?.ruler.traits ?? [];
  let score = (ratio - 1.0) * 55 * aggression;
  if (hostageDeters(s, actor, target)) score -= 200; // rahina deterrence
  {
    const actorRuler = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === actor && c.role === 'ruler');
    const targetRuler = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === target && c.role === 'ruler');
    if (actorRuler && targetRuler) {
      const rel = (s.relationships ?? []).find((r) =>
        (r.a === actorRuler.id && r.b === targetRuler.id) ||
        (r.b === actorRuler.id && r.a === targetRuler.id))?.type;
      if (rel === 'friend') score -= 120;
      if (rel === 'rival') score += 18;
      if (rel === 'nemesis') score += 30;
    }
  }
  if (traits.includes('warlike')) score += 14;
  if (traits.includes('greedy')) score += 6;
  if (traits.includes('just') || traits.includes('pious')) score -= 8;
  if (s.claims.length && actor === s.playerFaction) score += 10;
  // Bookmark geopolitical pressure.
  const actorKind = def?.kind;
  const targetKind = FACTION_BY_ID.get(target)?.kind;
  if ((s.bookmarkId === 'fall-of-caliphate' || s.bookmarkId === 'eve-of-zallaqa') &&
      actorKind === 'christian' && targetKind !== 'christian') score += 16; // Reconquista
  if (s.bookmarkId === '92ah' && actor === 'tariq') score += 30; // rapid conquest
  if (s.bookmarkId === '300ah' && actor === 'emirate300') score += 18; // reunification
  if (s.bookmarkId === '366ah' && actor === 'caliphate366' && targetKind === 'christian') score += 14; // sawa'if
  if (s.bookmarkId === '138ah' && (actor === 'umayyad' || actor === 'fihri')) score += 14;
  // League deterrence is capped: allies add 25% effective power, not immunity.
  if (inLeague(s, actor, target)) score -= 30;
  const leagueAllies = s.leagues.filter((l) =>
    (l.a === target || l.b === target) && (l.untilTick === undefined || l.untilTick > s.tick)).length;
  score -= Math.min(18, leagueAllies * 7);
  if (hasTruce(s, actor, target) && !warBetween(s, actor, target)) score -= 100;
  if (tributeBetween(s, target, actor)) score -= 25; // already paying parias
  score -= (s.factions[actor]?.warExhaustion ?? 0) * 0.5;
  return score;
}

function aiMarchToWar(s: GameState, actor: string, target: string): boolean {
  const army = s.armies.filter((a) => a.faction === actor && !a.besieging && !a.march)
    .sort((a, b) => b.strength - a.strength)[0];
  if (!army) return false;
  const options = (ADJACENCY[army.province] ?? [])
    .filter((e) => s.provinces[e.to]!.owner === target)
    .sort((a, b) => (s.provinces[a.to]!.garrison +
      s.armies.filter((x) => x.province === a.to && x.faction === target)
        .reduce((sum, x) => sum + x.strength, 0)) -
      (s.provinces[b.to]!.garrison +
      s.armies.filter((x) => x.province === b.to && x.faction === target)
        .reduce((sum, x) => sum + x.strength, 0)));
  if (options.length) {
    if (!warBetween(s, actor, target)) log(s, 'ev.warDeclared', { a: actor, b: target });
    declareWar(s, actor, target);
    startMarch(s, army, options[0]!.to);
    const second = s.armies.filter((a) => a.faction === actor && a.id !== army.id &&
      !a.besieging && !a.march &&
      (ADJACENCY[a.province] ?? []).some((e) => e.to === options[0]!.to))[0];
    if (second) startMarch(s, second, options[0]!.to);
    return true;
  }
  // Rally: step through own territory toward the frontier.
  const frontier = provincesOf(s, actor).filter((pid) =>
    (ADJACENCY[pid] ?? []).some((e) => s.provinces[e.to]!.owner === target));
  const step = (ADJACENCY[army.province] ?? []).find((e) =>
    s.provinces[e.to]!.owner === actor && frontier.includes(e.to)) ??
    (ADJACENCY[army.province] ?? []).find((e) => s.provinces[e.to]!.owner === actor);
  if (step) { startMarch(s, army, step.to); return true; }
  return false;
}

function startMarch(s: GameState, army: Army, target: string): void {
  const edge = edgeBetween(army.province, target);
  if (!edge) { moveArmy(s, army, target); return; }
  const commander = army.commanderId ? s.characters[army.commanderId] : undefined;
  army.march = {
    fromProvinceId: army.province, toProvinceId: target, progressDays: 0,
    totalTravelDays: travelDaysFor(edge.kind, commander?.martial ?? 5), locked: false,
  };
}

function runAI(s: GameState): void {
  const ids = sortedIds(s.factions);
  ids.forEach((id, index) => {
    const f = s.factions[id]!;
    if (!f.alive || id === s.playerFaction) return;
    if ((s.tick + index) % 2 !== 0) return; // staggered deliberation
    const neighbours = neighboursOfFaction(s, id).filter((n) => s.factions[n]?.alive);
    if (!neighbours.length) return;

    // 0) Continue existing wars: keep marching/sieging.
    const activeWar = (s.wars ?? []).find((w) => w.a === id || w.b === id);
    if (activeWar) {
      const enemy = activeWar.a === id ? activeWar.b : activeWar.a;
      if (neighbours.includes(enemy)) aiMarchToWar(s, id, enemy);
      return;
    }

    // 1) War desire evaluator (seeded stochastic roll for seed variance).
    const warTargets = neighbours
      .map((n) => ({ n, score: warDesire(s, id, n) + nextRandom(s) * 26 - 8 }))
      .filter((t) => t.score > 16)
      .sort((a, b) => b.score - a.score);
    if (warTargets.length && aiMarchToWar(s, id, warTargets[0]!.n)) return;

    // 2) Defensive league when threatened (time-limited, capped deterrence).
    const threat = neighbours.some((n) => factionPower(s, n) > factionPower(s, id) * 1.35);
    if (threat) {
      const partner = neighbours.find((n) => !inLeague(s, id, n) && aiUtility(s, id, n, 'league') > 30);
      if (partner && nextRandom(s) < 0.5) {
        s.leagues.push({ a: id, b: partner, untilTick: s.tick + 60 });
        addTruce(s, id, partner, 36);
        log(s, 'ev.leagueFormed', { a: id, b: partner });
        return;
      }
      if (f.treasury > 320 && s.mercenaries.filter((m) => m.employer === id).length < 2) {
        hireMercenaries(s, id); return;
      }
    }

    // 3) Demand parias from a weaker neighbour (solvency-guarded).
    const tributeTarget = neighbours
      .filter((n) => !tributeBetween(s, n, id) && aiUtility(s, id, n, 'demandTribute') > 38)
      .sort((a, b) => aiUtility(s, id, b, 'demandTribute') - aiUtility(s, id, a, 'demandTribute'))[0];
    if (tributeTarget) {
      log(s, 'ev.demandTribute', { a: id, b: tributeTarget });
      const fear = factionPower(s, id) / Math.max(1, factionPower(s, tributeTarget));
      if (tributeTarget !== s.playerFaction && fear > 1.3 && nextRandom(s) < 0.7) {
        if (!agreeTribute(s, tributeTarget, id) && nextRandom(s) < 0.5) {
          aiMarchToWar(s, id, tributeTarget); // refusal = casus belli
        }
      }
    }
  });
  updateWars(s);
}

/** Monthly war exhaustion + AI peace negotiation. */
function updateWars(s: GameState): void {
  s.wars ??= [];
  for (const war of [...s.wars]) {
    const siegesA = s.armies.filter((a) => a.faction === war.a && a.besieging).length;
    const siegesB = s.armies.filter((a) => a.faction === war.b && a.besieging).length;
    war.exhaustionA = clamp(war.exhaustionA + 1.2 + siegesB * 1.5, 0, 100);
    war.exhaustionB = clamp(war.exhaustionB + 1.2 + siegesA * 1.5, 0, 100);
    const age = s.tick - war.startedTick;
    const decisive = Math.abs(war.warscoreA) >= 75;
    const stalled = age >= 60; // hard cap: no war past 5 years
    const exhausted = war.exhaustionA >= 85 && war.exhaustionB >= 85;
    const bankrupt = (s.factions[war.a]?.treasury ?? 0) < 0 ||
      (s.factions[war.b]?.treasury ?? 0) < 0;
    if (decisive || stalled || exhausted || (bankrupt && age >= 24)) {
      const winner = war.warscoreA > 12 ? war.a : war.warscoreA < -12 ? war.b : null;
      resolvePeace(s, war.a, war.b, winner ? 'enforce' : 'whitePeace', winner ?? war.a);
    }
  }
}

/** Structured peace: enforce demands / white peace / surrender + 5y truce. */
export function resolvePeace(
  s: GameState, a: string, b: string,
  kind: 'enforce' | 'whitePeace' | 'surrender', enforcer: string,
): void {
  const war = warBetween(s, a, b);
  if (!war) return;
  const loser = enforcer === a ? b : a;
  if (kind !== 'whitePeace') {
    const score = Math.abs(warscoreFor(s, enforcer, loser));
    const occupied = (war.a === enforcer ? war.occupiedByA : war.occupiedByB)
      .filter((pid) => s.provinces[pid]?.owner === enforcer);
    // Occupied provinces already transferred by capture; cap total kept,
    // return the excess to the loser (anti-wipe).
    const keep = maxTransfer(Math.max(score, 60));
    for (const pid of occupied.slice(keep)) {
      s.provinces[pid]!.owner = loser;
      s.provinces[pid]!.unrest = 30;
    }
    if (score >= 60 && s.factions[loser]?.alive) {
      agreeTribute(s, loser, enforcer);
    }
    if (score >= 35 && enforcer !== s.playerFaction) {
      const targets = Object.values(s.holdings ?? {})
        .filter((h) => h.ownerId === loser && h.type !== 'madina')
        .sort((x, y) => x.id.localeCompare(y.id));
      const count = score >= 75 ? 2 : 1;
      for (const target of targets.slice(0, count)) {
        annexHolding(s, target.id, enforcer);
      }
    }
  }
  for (const army of s.armies) {
    if ((army.faction === a && army.besieging && s.provinces[army.besieging]?.owner === b) ||
        (army.faction === b && army.besieging && s.provinces[army.besieging]?.owner === a)) {
      army.besieging = null;
    }
  }
  s.wars = (s.wars ?? []).filter((w) => w !== war);
  addTruce(s, a, b, 60); // deterministic 5-year truce
  log(s, 'ev.peaceTreaty', { a: enforcer, b: loser });
}

/* ---------------- hashing ---------------- */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}
/** cyrb53 hash of the canonical state serialization. */
export function stateHash(s: GameState): string {
  const str = stableStringify(s);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
export type { CourtFactionId };
