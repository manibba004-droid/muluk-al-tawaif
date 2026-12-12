import type { EventChoice, EventEffect, HistoricalEvent } from '../events';
import { EVENTS_300AH } from './events/300ah';
import { EVENTS_366AH } from './events/366ah';

/** Bilingual branching historical events (24: 3-6 per bookmark). Labels live in i18n. */
const ev = (
  id: string, bookmarkIds: string[],
  triggers: HistoricalEvent['triggers'],
  choices: EventEffect[][],
): HistoricalEvent => ({
  id, bookmarkIds, isUnique: true,
  titleKey: `event.${id}.title`, descKey: `event.${id}.desc`, triggers,
  choices: choices.map((effects, i): EventChoice => ({
    labelKey: `event.${id}.choice${i}`,
    tooltipKey: `event.${id}.choice${i}.tip`,
    effects,
  })),
});

export const HISTORICAL_EVENTS: HistoricalEvent[] = [
  // ---- 92 AH ----
  ev('92_council_of_the_strait', ['92ah'], { hijriYearMin: 92, factionIds: ['tariq'] }, [
    [{ type: 'courtLoyaltyDelta', court: 'berbers', amount: 12 }, { type: 'goldDelta', amount: -40 }],
    [{ type: 'goldDelta', amount: 30 }, { type: 'courtLoyaltyDelta', court: 'berbers', amount: -10 },
     { type: 'courtLoyaltyDelta', court: 'saqaliba', amount: 6 }],
  ]),
  ev('92_pact_of_tudmir', ['92ah'],
    { hijriYearMin: 93, factionIds: ['tariq'], controlsProvinces: ['murcia'] }, [
    [{ type: 'setFlag', flag: 'tudmir_charter' }, { type: 'legitimacyDelta', amount: 8 },
     { type: 'courtLoyaltyDelta', court: 'nobles', amount: 10 }, { type: 'goldDelta', amount: -20 }],
    [{ type: 'goldDelta', amount: 80 }, { type: 'legitimacyDelta', amount: -8 },
     { type: 'courtLoyaltyDelta', court: 'nobles', amount: -12 }],
  ]),
  ev('92_meeting_at_talavera', ['92ah'],
    { hijriYearMin: 93, factionIds: ['tariq'], requiredFlags: [] }, [
    [{ type: 'courtLoyaltyDelta', court: 'ulema', amount: 12 }, { type: 'prestigeDelta', amount: -6 },
     { type: 'relationDelta', faction: 'ifriqiya', amount: 60 }],
    [{ type: 'prestigeDelta', amount: 10 }, { type: 'courtLoyaltyDelta', court: 'ulema', amount: -14 },
     { type: 'courtLoyaltyDelta', court: 'berbers', amount: 8 }],
  ]),
  // ---- 138 AH ----
  ev('138_pact_with_yamanites', ['138ah'], { hijriYearMin: 138, factionIds: ['umayyad'] }, [
    [{ type: 'courtLoyaltyDelta', court: 'ulema', amount: 14 },
     { type: 'courtLoyaltyDelta', court: 'nobles', amount: -10 }, { type: 'goldDelta', amount: -30 }],
    [{ type: 'courtLoyaltyDelta', court: 'nobles', amount: 10 },
     { type: 'courtLoyaltyDelta', court: 'ulema', amount: -12 }],
    [{ type: 'goldDelta', amount: -60 }, { type: 'courtLoyaltyDelta', court: 'ulema', amount: 6 },
     { type: 'courtLoyaltyDelta', court: 'nobles', amount: 6 }],
  ]),
  ev('138_eve_of_al_musara', ['138ah'],
    { hijriYearMin: 138, factionIds: ['umayyad'], lostProvinces: ['cordoba'] }, [
    [{ type: 'spawnArmy', faction: 'umayyad', province: 'malaga', strength: 1500 },
     { type: 'goldDelta', amount: -80 }, { type: 'courtLoyaltyDelta', court: 'saqaliba', amount: 8 }],
    [{ type: 'legitimacyDelta', amount: 10 }, { type: 'courtLoyaltyDelta', court: 'berbers', amount: 10 }],
  ]),
  ev('138_friday_khutba_dilemma', ['138ah'],
    { hijriYearMin: 139, factionIds: ['umayyad'], controlsProvinces: ['cordoba'] }, [
    [{ type: 'setFlag', flag: 'khutba_dropped' }, { type: 'legitimacyDelta', amount: 12 },
     { type: 'courtLoyaltyDelta', court: 'saqaliba', amount: 10 }],
    [{ type: 'courtLoyaltyDelta', court: 'ulema', amount: 8 }, { type: 'legitimacyDelta', amount: -6 },
     { type: 'relationDelta', faction: 'abbasidrebels', amount: 36 }],
  ]),
  // ---- 422 AH ----
  ev('422_abolition_of_caliphate', ['fall-of-caliphate'], { hijriYearMin: 422 }, [
    [{ type: 'legitimacyDelta', amount: 10 }, { type: 'courtLoyaltyDelta', court: 'nobles', amount: 8 },
     { type: 'prestigeDelta', amount: -5 }],
    [{ type: 'prestigeDelta', amount: 10 }, { type: 'goldDelta', amount: -50 },
     { type: 'courtLoyaltyDelta', court: 'ulema', amount: -8 }],
  ]),
  ev('422_court_of_poets', ['fall-of-caliphate'], { hijriYearMin: 423, goldMin: 200 }, [
    [{ type: 'goldDelta', amount: -70 }, { type: 'prestigeDelta', amount: 12 },
     { type: 'courtLoyaltyDelta', court: 'nobles', amount: 8 }],
    [{ type: 'goldDelta', amount: 40 }, { type: 'prestigeDelta', amount: -6 },
     { type: 'courtLoyaltyDelta', court: 'berbers', amount: 6 }],
  ]),
  ev('422_ulema_fatwa_parias', ['fall-of-caliphate'], { hijriYearMin: 422, tributeBurdenMin: 15 }, [
    [{ type: 'modifyTribute', amount: -15 }, { type: 'legitimacyDelta', amount: 8 },
     { type: 'courtLoyaltyDelta', court: 'ulema', amount: 12 }],
    [{ type: 'goldDelta', amount: -60 }, { type: 'courtLoyaltyDelta', court: 'ulema', amount: 10 }],
    [{ type: 'goldDelta', amount: 90 }, { type: 'courtLoyaltyDelta', court: 'nobles', amount: -10 },
     { type: 'courtLoyaltyDelta', court: 'ulema', amount: -6 }],
  ]),
  // ---- 479 AH ----
  ev('479_shockwave_toledo_fall', ['eve-of-zallaqa'], { hijriYearMin: 479 }, [
    [{ type: 'relationDelta', faction: 'granada', amount: 60 },
     { type: 'relationDelta', faction: 'badajoz', amount: 60 }, { type: 'prestigeDelta', amount: 6 }],
    [{ type: 'goldDelta', amount: -60 }, { type: 'relationDelta', faction: 'castile', amount: 36 },
     { type: 'legitimacyDelta', amount: -8 }],
  ]),
  ev('479_embassy_to_marrakesh', ['eve-of-zallaqa'], { hijriYearMin: 479, factionIds: ['seville'] }, [
    [{ type: 'setFlag', flag: 'almoravid_invited' },
     { type: 'spawnArmy', faction: 'almoravids', province: 'algeciras', strength: 6500 },
     { type: 'relationDelta', faction: 'almoravids', amount: 60 },
     { type: 'courtLoyaltyDelta', court: 'ulema', amount: 10 }],
    [{ type: 'goldDelta', amount: -150 },
     { type: 'spawnArmy', faction: 'seville', province: 'seville', strength: 2500 },
     { type: 'legitimacyDelta', amount: 6 }],
  ]),
  ev('479_almoravid_ultimatum', ['eve-of-zallaqa'],
    { hijriYearMin: 480, requiredFlags: ['almoravid_invited'], legitimacyMax: 55 }, [
    [{ type: 'goldDelta', amount: -100 }, { type: 'legitimacyDelta', amount: -10 },
     { type: 'relationDelta', faction: 'almoravids', amount: 48 }],
    [{ type: 'triggerSuccessionCrisis' }, { type: 'prestigeDelta', amount: 8 },
     { type: 'courtLoyaltyDelta', court: 'nobles', amount: 10 }],
  ]),
  // ---- 300 AH ----
  {
    id: '300_accession_of_al_nasir', bookmarkIds: ['300ah'], isUnique: true,
    titleKey: 'event.300_accession_of_al_nasir.title', descKey: 'event.300_accession_of_al_nasir.desc',
    triggers: { hijriYearMin: 300, factionIds: ['emirate300'] },
    choices: [
      { labelKey: 'event.300_accession_of_al_nasir.choice0', tooltipKey: 'event.300_accession_of_al_nasir.choice0.tip',
        effects: [
          { type: 'legitimacyDelta', amount: 10 },
          { type: 'courtLoyaltyDelta', court: 'nobles', amount: 8 },
          { type: 'goldDelta', amount: -40 },
        ] },
      { labelKey: 'event.300_accession_of_al_nasir.choice1', tooltipKey: 'event.300_accession_of_al_nasir.choice1.tip',
        effects: [
          { type: 'goldDelta', amount: 50 },
          { type: 'courtLoyaltyDelta', court: 'berbers', amount: -8 },
        ] },
    ],
  },
  {
    id: '300_bobastro_defiance', bookmarkIds: ['300ah'], isUnique: true,
    titleKey: 'event.300_bobastro_defiance.title', descKey: 'event.300_bobastro_defiance.desc',
    triggers: { hijriYearMin: 301, factionIds: ['emirate300'], lostProvinces: ['ronda'] },
    choices: [
      { labelKey: 'event.300_bobastro_defiance.choice0', tooltipKey: 'event.300_bobastro_defiance.choice0.tip',
        effects: [
          { type: 'spawnArmy', faction: 'emirate300', province: 'cordoba', strength: 2500 },
          { type: 'goldDelta', amount: -80 },
        ] },
      { labelKey: 'event.300_bobastro_defiance.choice1', tooltipKey: 'event.300_bobastro_defiance.choice1.tip',
        effects: [
          { type: 'relationDelta', faction: 'bobastro', amount: 24 },
          { type: 'legitimacyDelta', amount: -6 },
        ] },
    ],
  },
  {
    id: '300_fatimid_challenge', bookmarkIds: ['300ah'], isUnique: true,
    titleKey: 'event.300_fatimid_challenge.title', descKey: 'event.300_fatimid_challenge.desc',
    triggers: { hijriYearMin: 302, factionIds: ['emirate300'] },
    choices: [
      { labelKey: 'event.300_fatimid_challenge.choice0', tooltipKey: 'event.300_fatimid_challenge.choice0.tip',
        effects: [
          { type: 'setFlag', flag: 'fatimid_rivalry' },
          { type: 'prestigeDelta', amount: 10 },
          { type: 'courtLoyaltyDelta', court: 'ulema', amount: 8 },
        ] },
      { labelKey: 'event.300_fatimid_challenge.choice1', tooltipKey: 'event.300_fatimid_challenge.choice1.tip',
        effects: [
          { type: 'relationDelta', faction: 'fatimids', amount: 36 },
          { type: 'prestigeDelta', amount: -5 },
        ] },
    ],
  },
  // ---- 366 AH ----
  {
    id: '366_death_of_al_hakam', bookmarkIds: ['366ah'], isUnique: true,
    titleKey: 'event.366_death_of_al_hakam.title', descKey: 'event.366_death_of_al_hakam.desc',
    triggers: { hijriYearMin: 366, factionIds: ['caliphate366'] },
    choices: [
      { labelKey: 'event.366_death_of_al_hakam.choice0', tooltipKey: 'event.366_death_of_al_hakam.choice0.tip',
        effects: [
          { type: 'setFlag', flag: 'regency_council' },
          { type: 'legitimacyDelta', amount: 8 },
          { type: 'courtLoyaltyDelta', court: 'saqaliba', amount: 6 },
        ] },
      { labelKey: 'event.366_death_of_al_hakam.choice1', tooltipKey: 'event.366_death_of_al_hakam.choice1.tip',
        effects: [
          { type: 'goldDelta', amount: 60 },
          { type: 'courtLoyaltyDelta', court: 'nobles', amount: -6 },
        ] },
    ],
  },
  {
    id: '366_mughira_claim', bookmarkIds: ['366ah'], isUnique: true,
    titleKey: 'event.366_mughira_claim.title', descKey: 'event.366_mughira_claim.desc',
    triggers: { hijriYearMin: 367, factionIds: ['caliphate366'] },
    choices: [
      { labelKey: 'event.366_mughira_claim.choice0', tooltipKey: 'event.366_mughira_claim.choice0.tip',
        effects: [
          { type: 'legitimacyDelta', amount: 6 },
          { type: 'courtLoyaltyDelta', court: 'ulema', amount: -8 },
        ] },
      { labelKey: 'event.366_mughira_claim.choice1', tooltipKey: 'event.366_mughira_claim.choice1.tip',
        effects: [
          { type: 'goldDelta', amount: -70 },
          { type: 'courtLoyaltyDelta', court: 'nobles', amount: 8 },
        ] },
    ],
  },
  {
    id: '366_first_saifa', bookmarkIds: ['366ah'], isUnique: true,
    titleKey: 'event.366_first_saifa.title', descKey: 'event.366_first_saifa.desc',
    triggers: { hijriYearMin: 367, factionIds: ['caliphate366'], goldMin: 150 },
    choices: [
      { labelKey: 'event.366_first_saifa.choice0', tooltipKey: 'event.366_first_saifa.choice0.tip',
        effects: [
          { type: 'spawnArmy', faction: 'caliphate366', province: 'cordoba', strength: 3000 },
          { type: 'goldDelta', amount: -100 },
          { type: 'prestigeDelta', amount: 6 },
        ] },
      { labelKey: 'event.366_first_saifa.choice1', tooltipKey: 'event.366_first_saifa.choice1.tip',
        effects: [
          { type: 'courtLoyaltyDelta', court: 'berbers', amount: 10 },
          { type: 'goldDelta', amount: -50 },
        ] },
    ],
  },
  ...EVENTS_300AH,
  ...EVENTS_366AH,
];
