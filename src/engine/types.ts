import type { DynastyState, Marriage } from './dynasty';
import type { ActiveEvent } from './events';
import type { CharacterMap, CourtOffice } from './characters';

export type CourtFactionId = 'nobles' | 'berbers' | 'saqaliba' | 'ulema';
export const COURT_FACTIONS: CourtFactionId[] = ['nobles', 'berbers', 'saqaliba', 'ulema'];

export interface FactionState {
  id: string; treasury: number; prestige: number; taxRate: 0 | 1 | 2;
  court: Record<CourtFactionId, number>; warExhaustion: number; alive: boolean;
  guard: number; // loyal standing guard level 0-3 (dampens coup risk)
}
export interface ProvinceState { id: string; owner: string; garrison: number; food: number; unrest: number; sulhUntilTick: number }
export type EdgeKind = 'land' | 'mountain_pass' | 'river_crossing' | 'sea_strait';
export interface ArmyMarch {
  fromProvinceId: string; toProvinceId: string;
  progressDays: number; totalTravelDays: number; locked: boolean;
}
export interface ActiveBattle {
  provinceId: string;
  attackerFaction: string; defenderFaction: string;
  attackerArmyIds: number[]; defenderArmyIds: number[];
  attackerStrength: number; defenderStrength: number;
  attackerInitial: number; defenderInitial: number;
  attackerMorale: number; defenderMorale: number;
  counterEfficiency: number; days: number;
}
export interface Army {
  id: number; faction: string; province: string; strength: number;
  besieging: string | null; mercenaryId: number | null; supplied: boolean; commanderId?: string;
  maa?: Record<MaaType, number>; // Men-at-Arms regiments (CK3)
  march?: ArmyMarch | null; // multi-day movement (CK3 day clock)
}
export interface Tribute { payer: string; receiver: string; amount: number; untilTick: number }
export interface Truce { a: string; b: string; untilTick: number }
export interface League { a: string; b: string; untilTick?: number }
export interface Mercenary {
  id: number; employer: string; captain: string; strength: number; wage: number;
  province: string; unpaidMonths: number;
}
export interface GameEvent { tick: number; key: string; params: Record<string, string | number> }

export type MaaType = 'jinetes' | 'spearmen' | 'crossbowmen' | 'mangonels';
export type SchemeType = 'sway' | 'befriend' | 'assassinate' | 'fabricate_claim' | 'sow_dissent';
export type LifestyleId = 'martial' | 'stewardship' | 'diplomacy' | 'scholarship';
export interface Scheme {
  type: SchemeType; targetId: string; progress: number;
  agents: string[]; successChance: number; secrecy: number;
}
export interface OpinionModifier {
  observerId: string; targetId: string; key: string; value: number;
  sinceTick: number; untilTick: number;
}
export interface Prisoner { characterId: string; captorFaction: string; sinceTick: number }

export interface War {
  a: string; b: string; startedTick: number;
  warscoreA: number; exhaustionA: number; exhaustionB: number;
  occupiedByA: string[]; occupiedByB: string[];
  battlesWonA: number; battlesWonB: number;
}
export interface GameState {
  version: 1; bookmarkId: string; playerFaction: string;
  tick: number; yearCE: number; monthCE: number; // month 1-12
  totalDays: number; dayCE: number; // CK3 day-by-day clock
  activeBattles: ActiveBattle[];
  rngState: number;
  factions: Record<string, FactionState>;
  provinces: Record<string, ProvinceState>;
  armies: Army[]; tributes: Tribute[]; truces: Truce[]; leagues: League[];
  mercenaries: Mercenary[]; log: GameEvent[];
  dynasties: Record<string, DynastyState>; marriages: Marriage[];
  musa: { arrived: boolean; rivalry: number } | null; // 92 AH command rivalry
  emirate: { proclaimed: boolean; proclaimedTick: number; revoltSpawned: boolean } | null; // 138 AH
  flags: string[]; triggeredEventIds: string[]; pendingEvent: ActiveEvent | null;
  characters: CharacterMap;
  regencyControl: number; // 366 AH Cordoba regency dominance 0..100
  lastSaifaYear: number; // CE year of last sawa'if campaign
  almoravid: { calledBy: string; calledTick: number; annexRisk: number } | null;
  nextArmyId: number; nextMercId: number;
  stress: number; pendingMentalBreak: boolean; copingTraits: string[];
  schemes: Scheme[]; opinionModifiers: OpinionModifier[];
  rivalries: { a: string; b: string }[]; claims: string[];
  lifestyle: LifestyleId | null; focusPoints: number;
  perks: Record<LifestyleId, number>;
  prisoners: Prisoner[];
  lastBattle: import('./combat').BattleReport | null;
  wars?: War[];
  pariasCooldowns?: Record<string, number>;
  lastCoupTick?: Record<string, number>;
  provinceUpgrades?: Record<string, { irrigation: number; fortification: number; granary: number; noria?: number; funduq?: number }>;
  relationships?: Relationship[];
  feuds?: DynasticFeud[];
  hostages?: Hostage[];
  guardianships?: Guardianship[];
  education?: Record<string, EducationRecord>;
  aiPlots?: AiPlot[];
  pendingProposal?: AiProposal | null;
  proposalCooldowns?: Record<string, number>;
  pendingEducation?: { wardId: string; age: number } | null;
  pendingPlotDiscovery?: { plotId: string } | null;
  secrets?: Secret[];
  hooks?: Hook[];
  findSecretsTarget?: string | null;
  dread?: Record<string, number>;
  tyranny?: number;
  justCause?: string[];
  pendingBlackmail?: { fromId: string; secretId: string } | null;
  pendingSecretDiscovery?: { secretId: string } | null;
  activeActivity?: ActiveActivity | null;
  activityCooldowns?: Record<string, number>;
  pendingActivityStage?: { stage: number; variant: number } | null;
  pendingInvitation?: { fromFaction: string; hostId: string; kind: ActivityType } | null;
  governors?: Record<string, string>;
  wanderers?: Wanderer[];
  provincePop?: Record<string, { rural: number; urban: number; trend: number }>;
  populationSeeded?: boolean;
  weather?: Record<string, WeatherKind>;
  loans?: MerchantLoan[];
  debasement?: Record<string, { untilTick: number; level: number }>;
  debaseCooldowns?: Record<string, number>;
  pendingFamine?: { provinceId: string } | null;
  holdings?: Record<string, HoldingState>;
  households?: Record<string, Household>;
  pendingHousehold?: { kind: 'equity' | 'plea' | 'whisper'; characterId: string } | null;
  castellans?: Record<string, string>;
  pregnancies?: PregnancyRecord[];
  lovers?: { a: string; b: string; soulmate: boolean }[];
  visitCooldowns?: Record<string, number>;
  pendingBirth?: { childId: string; motherId: string } | null;
  courtPositions?: Record<string, Record<string, string>>;
  hospitality?: Record<string, 0 | 1 | 2>;
  recruitCooldowns?: Record<string, number>;
  knightFlags?: Record<string, 'force' | 'allow' | 'forbid'>;
  vassals?: Record<string, VassalRecord>;
  realmAuthority?: Record<string, 1 | 2 | 3 | 4>;
}

export interface VassalRecord {
  liegeId: string | null;
  rank: 1 | 2 | 3 | 4;
  tributeRate: 0.1 | 0.2 | 0.3;
  levyRate: 0.1 | 0.2 | 0.3;
  rights: string[];
  libertyDesire: number;
}

export interface PregnancyRecord {
  id: string; motherId: string; biologicalFatherId: string;
  presumedFatherId: string; conceivedDay: number; dueDay: number;
  revealed: boolean; disputedHeritage: boolean;
}

export interface Household {
  wifeIds: string[]; concubineIds: string[]; ummWaladIds: string[];
}

export type HoldingType = 'madina' | 'hisn' | 'qarya' | 'mina';
export interface HoldingState {
  id: string; provinceId: string; type: HoldingType;
  ownerId: string; occupiedBy: string | null;
  garrison: number; fortification: number; weight: number;
  dx: number; dy: number;
}

export type WeatherKind = 'bumper' | 'normal' | 'dry_spell' | 'drought';
export interface MerchantLoan {
  factionId: string; principal: number; startedTick: number; dueTick: number;
}

export type WandererArchetype = 'agronomist' | 'physician' | 'poet_jurist'
  | 'steward' | 'frontier_captain';
export interface Wanderer {
  characterId: string; archetype: WandererArchetype;
  courtFaction: string; sinceTick: number;
}

export type ActivityType = 'majlis' | 'hunt' | 'banquet';
export type ActivityIntent = 'shed_stress' | 'befriend' | 'fish_secrets' | 'court_loyalty';
export interface ActiveActivity {
  type: ActivityType; extravagance: 'modest' | 'splendid';
  intent: ActivityIntent; guestIds: string[]; targetId?: string;
  stage: number; day: number; totalDays: number; hostId: string;
  guestChain?: boolean;
}

export type SecretType = 'attempted_murder' | 'murderer' | 'diwan_embezzlement'
  | 'clandestine_parias' | 'heterodox_writings' | 'forged_lineage' | 'illicit_liaison' | 'disputed_heritage';
export interface Secret {
  id: string; ownerId: string; type: SecretType;
  knownBy: string[]; exposed?: boolean; sinceTick: number;
}
export interface Hook {
  holderId: string; targetId: string; tier: 'weak' | 'strong';
  expiresTick?: number; cooldownUntilTick?: number; source: string;
}

export type RelationshipType = 'friend' | 'rival' | 'nemesis';
export interface Relationship { a: string; b: string; type: RelationshipType; sinceTick: number }
export interface DynasticFeud { a: string; b: string; sinceTick: number; cause: string }
export interface Hostage {
  id: string; characterId: string; homeFaction: string; hostFaction: string;
  sinceTick: number; dilemma?: boolean;
}
export interface Guardianship { wardId: string; guardianId: string; sinceTick: number }
export interface EducationRecord {
  choices: string[]; dilemmasDone: number[];
  trait?: { focus: 'martial' | 'stewardship' | 'diplomacy' | 'scholarship'; tier: number };
}
export interface AiPlot {
  id: string; plotterId: string; targetId: string;
  kind: 'assassinate' | 'sow_dissent'; progress: number; discovered?: boolean;
}
export interface AiProposal {
  kind: 'marriage' | 'alliance' | 'poach';
  fromFaction: string; proposerId: string; targetId: string; gold: number; tick: number;
}

export type Command =
  | { type: 'tick' }
  | { type: 'declareWar'; faction: string; target: string }
  | { type: 'peaceTreaty'; faction: string; target: string; kind: 'enforce' | 'whitePeace' | 'surrender' }
  | { type: 'investProvince'; province: string; kind: 'irrigation' | 'fortification' | 'granary' }
  | { type: 'stepDay' }
  | { type: 'marchArmy'; armyId: number; target: string }
  | { type: 'cancelMarch'; armyId: number }
  | { type: 'offerParias'; from: string; to: string }
  | { type: 'formLeague'; from: string; to: string }
  | { type: 'appease'; faction: string; court: CourtFactionId }
  | { type: 'setTax'; faction: string; taxRate: 0 | 1 | 2 }
  | { type: 'hireMercenaries'; faction: string }
  | { type: 'moveArmy'; armyId: number; target: string }
  | { type: 'callAlmoravids'; faction: string }
  | { type: 'royalMarriage'; from: string; to: string }
  | { type: 'offerSulh'; armyId: number }
  | { type: 'recruitGuard'; faction: string }
  | { type: 'eventChoice'; choiceIndex: number }
  | { type: 'assignCommander'; characterId: string; armyId: number }
  | { type: 'appointScholar'; characterId: string; office: CourtOffice }
  | { type: 'inviteScholar'; characterId: string }
  | { type: 'offerTaa'; armyId: number }
  | { type: 'proclaimCaliphate' }
  | { type: 'launchSaifa'; target: string }
  | { type: 'startScheme'; scheme: SchemeType; targetId: string }
  | { type: 'bribeAgent'; scheme: SchemeType; agentId: string }
  | { type: 'sendGift'; targetId: string }
  | { type: 'mentalBreakChoice'; choice: 0 | 1 | 2 }
  | { type: 'setLifestyle'; lifestyle: LifestyleId }
  | { type: 'unlockPerk' }
  | { type: 'enactDecision'; decisionId: string }
  | { type: 'recruitMaa'; maa: MaaType }
  | { type: 'prisonerAction'; characterId: string; action: 'ransom' | 'execute' | 'release' }
  | { type: 'proposeMarriage'; proposerId: string; targetId: string }
  | { type: 'demandHostage'; fromFaction: string }
  | { type: 'hostageDecision'; hostageId: string; action: 'release' | 'execute' }
  | { type: 'assignGuardian'; wardId: string; guardianId: string }
  | { type: 'educationChoice'; choice: 0 | 1 }
  | { type: 'proposalResponse'; accept: boolean }
  | { type: 'plotResponse'; action: 'imprison' | 'expose' | 'guard' }
  | { type: 'findSecrets'; factionId: string | null }
  | { type: 'blackmail'; secretId: string }
  | { type: 'exposeSecret'; secretId: string }
  | { type: 'useHookPayment'; targetId: string }
  | { type: 'imprisonCharacter'; characterId: string }
  | { type: 'blackmailResponse'; action: 'yield' | 'pay' | 'refuse' }
  | { type: 'dismissSecretDiscovery' }
  | { type: 'startActivity'; activity: ActivityType;
      extravagance: 'modest' | 'splendid'; intent: ActivityIntent; targetId?: string }
  | { type: 'activityChoice'; choice: 0 | 1 }
  | { type: 'invitationResponse'; accept: boolean }
  | { type: 'appointGovernor'; provinceId: string; characterId: string }
  | { type: 'dismissGovernor'; provinceId: string }
  | { type: 'hireWanderer'; characterId: string }
  | { type: 'setTaxPolicy'; policy: 'lenient' | 'standard' | 'harsh' }
  | { type: 'borrowLoan'; amount: 250 | 500 }
  | { type: 'repayLoan' }
  | { type: 'debaseDinars' }
  | { type: 'famineChoice'; choice: 0 | 1 }
  | { type: 'annexHolding'; holdingId: string }
  | { type: 'takeConcubine'; characterId: string }
  | { type: 'dismissConcubine'; characterId: string }
  | { type: 'manumitMarry'; characterId: string }
  | { type: 'divorceWife'; characterId: string }
  | { type: 'householdChoice'; choice: 0 | 1 }
  | { type: 'parleyCastellan'; holdingId: string }
  | { type: 'visitChambers'; partnerId: string }
  | { type: 'seduce'; targetId: string }
  | { type: 'romance'; targetId: string }
  | { type: 'nameNewborn'; childId: string; name: string }
  | { type: 'appointCourtPosition'; position: string; characterId: string }
  | { type: 'setHospitality'; tier: 0 | 1 | 2 }
  | { type: 'summonChampions' }
  | { type: 'inviteLearned' }
  | { type: 'assignCommander'; armyId: number; characterId: string }
  | { type: 'setKnightFlag'; characterId: string; flag: 'force' | 'allow' | 'forbid' }
  | { type: 'grantHolding'; holdingId: string; characterId: string }
  | { type: 'transferVassal'; vassalId: string; toLiegeId: string }
  | { type: 'retractVassal'; vassalId: string }
  | { type: 'setRealmAuthority'; tier: 1 | 2 | 3 | 4 }
  | { type: 'modifyContract'; vassalId: string; tributeRate: 0.1 | 0.2 | 0.3 }
  | { type: 'buildWork'; provinceId: string;
      work: 'irrigation' | 'noria' | 'funduq' | 'granary' | 'fortification' };
