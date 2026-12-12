/** Peacetime activities: Majlis, Royal Hunt, Grand Banquet. Day-by-day. */
import type { ActivityIntent, ActivityType, GameState } from './types';
import { getOpinion } from './opinion';
import { nextRandom } from './rng';
import { relationshipBetween, setRelationship } from './relationships';
import { createSecret } from './secrets';
import { addDread } from './dread';
import { ageOf } from './diplomacy';

export const ACTIVITY_COSTS: Record<ActivityType, { modest: number; splendid: number }> = {
  majlis: { modest: 60, splendid: 150 },
  hunt: { modest: 80, splendid: 180 },
  banquet: { modest: 120, splendid: 300 },
};
export const ACTIVITY_COOLDOWN_DAYS = 1095;
export const STAGE_DAYS = [6, 18, 32];

const rulerOf = (s: GameState, faction: string) =>
  Object.values(s.characters).find(
    (c) => c.alive && c.factionId === faction && c.role === 'ruler');

export function compileGuestList(s: GameState): string[] {
  const ruler = rulerOf(s, s.playerFaction);
  if (!ruler) return [];
  const guests: string[] = [];
  const courtiers = Object.values(s.characters).filter((c) =>
    c.alive && c.factionId === s.playerFaction && c.id !== ruler.id &&
    ageOf(s, c.id) >= 14)
    .sort((a, b) => (b.courtOffice ? 1 : 0) - (a.courtOffice ? 1 : 0) ||
      a.id.localeCompare(b.id));
  for (const courtier of courtiers.slice(0, 8)) guests.push(courtier.id);
  const neighbors = Object.keys(s.factions).filter((id) =>
    id !== s.playerFaction && s.factions[id]!.alive &&
    !(s.wars ?? []).some((w) =>
      (w.a === id && w.b === s.playerFaction) || (w.b === id && w.a === s.playerFaction)))
    .sort();
  for (const id of neighbors.slice(0, 4)) {
    const neighborRuler = rulerOf(s, id);
    if (!neighborRuler) continue;
    const rel = relationshipBetween(s, ruler.id, neighborRuler.id);
    if (rel === 'nemesis') continue;
    const acceptance = 50 + getOpinion(s, neighborRuler.id, ruler.id) +
      (rel === 'friend' ? 30 : rel === 'rival' ? -30 : 0);
    if (acceptance > 20) guests.push(neighborRuler.id);
  }
  return guests;
}

export function canStartActivity(
  s: GameState, type: ActivityType, extravagance: 'modest' | 'splendid',
): boolean {
  if (s.activeActivity) return false;
  if (s.activeBattles.length > 0) return false;
  const last = s.activityCooldowns?.[type] ?? -99999;
  if (s.totalDays - last < ACTIVITY_COOLDOWN_DAYS) return false;
  return (s.factions[s.playerFaction]?.treasury ?? 0) >=
    ACTIVITY_COSTS[type][extravagance];
}

export function startActivity(
  s: GameState, type: ActivityType, extravagance: 'modest' | 'splendid',
  intent: ActivityIntent, targetId: string | undefined,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  if (!canStartActivity(s, type, extravagance)) return false;
  const ruler = rulerOf(s, s.playerFaction);
  if (!ruler) return false;
  s.factions[s.playerFaction]!.treasury -= ACTIVITY_COSTS[type][extravagance];
  s.activityCooldowns = s.activityCooldowns ?? {};
  s.activityCooldowns[type] = s.totalDays;
  s.activeActivity = {
    type, extravagance, intent, guestIds: compileGuestList(s),
    ...(targetId ? { targetId } : {}),
    stage: 0, day: 0, totalDays: 36, hostId: ruler.id,
  };
  log(`ev.activityStart.${type}`, {});
  return true;
}

export function activityDayTick(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const activity = s.activeActivity;
  if (!activity || s.pendingActivityStage) return;
  activity.day += 1;
  const stageIndex = STAGE_DAYS.findIndex((day) => activity.day === day);
  if (stageIndex >= 0 && activity.stage === stageIndex) {
    activity.stage = stageIndex + 1;
    // Hunting ambush twist if a hostile plot/scheme targets host or guest.
    const ambush = activity.type === 'hunt' && stageIndex === 1 && (
      s.schemes.some((scheme) => scheme.type === 'assassinate') ||
      (s.aiPlots ?? []).some((plot) => plot.kind === 'assassinate'));
    s.pendingActivityStage = {
      stage: stageIndex + 1,
      variant: ambush ? 99 : Math.floor(nextRandom(s) * 2),
    };
    return;
  }
  if (activity.day >= activity.totalDays) finishActivity(s, log);
}

function finishActivity(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const activity = s.activeActivity!;
  const ruler = s.characters[activity.hostId];
  const splendid = activity.extravagance === 'splendid';
  let stressRelief = splendid ? 45 : 30;
  if (activity.intent === 'shed_stress') stressRelief += 20;
  if (activity.type === 'majlis' &&
      (ruler?.traits.includes('scholarly') || ruler?.traits.includes('diplomatic'))) {
    stressRelief += 10;
  }
  if (activity.type === 'hunt' && ruler?.traits.includes('warlike')) stressRelief += 10;
  s.stress = Math.max(0, s.stress - stressRelief);
  const me = s.factions[s.playerFaction]!;
  me.prestige = Math.min(100, me.prestige + (splendid ? 8 : 4));
  if (activity.intent === 'court_loyalty' || activity.type === 'banquet') {
    for (const court of Object.keys(me.court) as (keyof typeof me.court)[]) {
      me.court[court] = Math.min(100, me.court[court] + (splendid ? 8 : 5));
    }
    if (ruler) addDread(s, ruler.id, 5);
  }
  for (const guestId of activity.guestIds) {
    s.opinionModifiers.push({
      observerId: guestId, targetId: activity.hostId, key: 'opinion.guest',
      value: splendid ? 15 : 8, sinceTick: s.tick, untilTick: s.tick + 60,
    });
  }
  log(`ev.activityEnd.${activity.type}`, {});
  s.activeActivity = null;
}

export function activityChoice(
  s: GameState, choice: 0 | 1,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const activity = s.activeActivity;
  const pending = s.pendingActivityStage;
  if (!activity || !pending) return;
  s.pendingActivityStage = null;
  const ruler = s.characters[activity.hostId];
  const target = activity.targetId ? s.characters[activity.targetId] : undefined;
  const guest = target ?? activity.guestIds
    .map((id) => s.characters[id]).find((c) => c?.alive);

  // Ambush variant (hunt climax).
  if (pending.variant === 99) {
    if (choice === 0) {
      s.stress = Math.min(300, s.stress + 20);
      if (ruler) addDread(s, ruler.id, 10);
      log('ev.huntAmbushSurvived', {});
    } else {
      s.stress = Math.min(300, s.stress + 35);
      log('ev.huntAmbushFled', {});
    }
    return;
  }

  // Fish for secrets at climax.
  if (pending.stage === 2 && activity.intent === 'fish_secrets' && ruler) {
    const hidden = (s.secrets ?? []).find((secret) =>
      !secret.exposed && !secret.knownBy.includes(ruler.id) &&
      activity.guestIds.includes(secret.ownerId));
    if (hidden) {
      hidden.knownBy.push(ruler.id);
      log('ev.activitySecret', { a: s.characters[hidden.ownerId]?.name.en ?? '' });
    } else if (guest) {
      const secret = createSecret(s, guest.id,
        activity.type === 'banquet' ? 'diwan_embezzlement' : 'heterodox_writings',
        [ruler.id]);
      log('ev.activitySecret', { a: guest.name.en });
      void secret;
    }
  }

  // Befriend intent bonding.
  if (activity.intent === 'befriend' && ruler && guest && choice === 0) {
    const chance = pending.stage === 3 ? 0.85 : 0.45;
    if (nextRandom(s) < chance) {
      setRelationship(s, ruler.id, guest.id, 'friend');
      log('ev.activityFriend', { a: guest.name.en });
    }
  }

  // Stage flavour effects by activity.
  if (activity.type === 'majlis' && pending.stage === 2 && guest && ruler) {
    if (choice === 0) setRelationship(s, ruler.id, guest.id, 'friend');
    else setRelationship(s, ruler.id, guest.id, 'rival');
  }
  if (activity.type === 'hunt' && pending.stage === 2 && guest) {
    if (choice === 0) {
      guest.martial = Math.min(10, guest.martial + 1);
      if (ruler) {
        s.opinionModifiers.push({
          observerId: guest.id, targetId: ruler.id, key: 'opinion.guest',
          value: 20, sinceTick: s.tick, untilTick: s.tick + 120,
        });
      }
    } else if (ruler) {
      setRelationship(s, ruler.id, guest.id, 'rival');
    }
  }
  if (activity.type === 'banquet' && pending.stage === 2 && ruler) {
    if (choice === 0) addDread(s, ruler.id, 12);
    else {
      const me = s.factions[s.playerFaction]!;
      for (const court of Object.keys(me.court) as (keyof typeof me.court)[]) {
        me.court[court] = Math.min(100, me.court[court] + 4);
      }
    }
  }
  if (pending.stage === 1 && choice === 0) {
    s.stress = Math.max(0, s.stress - 10);
  }
}
