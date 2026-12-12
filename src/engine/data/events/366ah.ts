import type { EventChoice, EventEffect, HistoricalEvent } from '../../events';

const ev = (
  id: string, triggers: HistoricalEvent['triggers'], characterIds: string[],
  choices: EventEffect[][],
): HistoricalEvent => ({
  id, bookmarkIds: ['366ah'], isUnique: true,
  titleKey: `event.${id}.title`, descKey: `event.${id}.desc`, triggers, characterIds,
  choices: choices.map((effects, i): EventChoice => ({
    labelKey: `event.${id}.choice${i}`,
    tooltipKey: `event.${id}.choice${i}.tip`,
    effects,
  })),
});

/** 366 AH branching chain: al-Mughira crisis, al-Mushafi, army reform. */
export const EVENTS_366AH: HistoricalEvent[] = [
  ev('366_crisis_of_al_mughira',
    { hijriYearMin: 366, factionIds: ['caliphate366'] },
    ['hisham_ii', 'subh', 'al_mansur', 'al_mughira', 'faiq_al_nizami', 'jawdhar'],
    [
      // Back Subh and al-Mansur: purge Saqaliba plotters.
      [{ type: 'setFlag', flag: 'amirid_ascendancy' },
       { type: 'regencyDelta', amount: 15 },
       { type: 'courtLoyaltyDelta', court: 'saqaliba', amount: -15 },
       { type: 'characterLoyaltyDelta', characterId: 'al_mansur', amount: 10 },
       { type: 'characterLoyaltyDelta', characterId: 'faiq_al_nizami', amount: -15 }],
      // Power-sharing council with the Saqaliba.
      [{ type: 'setFlag', flag: 'palace_council' },
       { type: 'regencyDelta', amount: -10 },
       { type: 'legitimacyDelta', amount: 8 },
       { type: 'courtLoyaltyDelta', court: 'saqaliba', amount: 14 }],
    ]),
  ev('366_downfall_of_al_mushafi',
    { factionIds: ['caliphate366'], requiredFlags: ['amirid_ascendancy'] },
    ['al_mansur', 'jaafar_al_mushafi', 'ghalib_al_nasiri', 'asma_bint_ghalib'],
    [
      // Sideline al-Mushafi, marriage alliance with Ghalib's daughter Asma.
      [{ type: 'setFlag', flag: 'mushafi_sidelined' },
       { type: 'marryCharacters', a: 'al_mansur', b: 'asma_bint_ghalib' },
       { type: 'courtLoyaltyDelta', court: 'ulema', amount: 12 },
       { type: 'regencyDelta', amount: 10 },
       { type: 'characterLoyaltyDelta', characterId: 'ghalib_al_nasiri', amount: 12 }],
      // Keep al-Mushafi's administrative network: tax income, slower dominance.
      [{ type: 'setFlag', flag: 'mushafi_network' },
       { type: 'goldDelta', amount: 100 },
       { type: 'regencyDelta', amount: -5 },
       { type: 'characterLoyaltyDelta', characterId: 'jaafar_al_mushafi', amount: 10 }],
    ]),
  ev('366_reform_of_the_army',
    { hijriYearMin: 368, factionIds: ['caliphate366'],
      anyOf: [{ requiredFlags: ['amirid_ascendancy'] }, { requiredFlags: ['palace_council'] }] },
    ['al_mansur', 'ghalib_al_nasiri', 'jaafar_ibn_ali_andalusi'],
    [
      // Zanata regiments + Madinat al-Zahira: frontier loyalty at risk.
      [{ type: 'setFlag', flag: 'madinat_al_zahira' },
       { type: 'courtLoyaltyDelta', court: 'berbers', amount: 16 },
       { type: 'regencyDelta', amount: 12 },
       { type: 'courtLoyaltyDelta', court: 'ulema', amount: -18 },
       { type: 'spawnArmy', faction: 'caliphate366', province: 'cordoba', strength: 3500 },
       { type: 'goldDelta', amount: -150 }],
      // Traditional frontier levies: loyalty preserved.
      [{ type: 'setFlag', flag: 'frontier_levies' },
       { type: 'courtLoyaltyDelta', court: 'ulema', amount: 14 },
       { type: 'characterLoyaltyDelta', characterId: 'ghalib_al_nasiri', amount: 10 },
       { type: 'goldDelta', amount: -40 }],
    ]),
];
