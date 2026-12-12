import type { EventChoice, EventEffect, HistoricalEvent } from '../../events';

const ev = (
  id: string, triggers: HistoricalEvent['triggers'], characterIds: string[],
  choices: EventEffect[][],
): HistoricalEvent => ({
  id, bookmarkIds: ['300ah'], isUnique: true,
  titleKey: `event.${id}.title`, descKey: `event.${id}.desc`, triggers, characterIds,
  choices: choices.map((effects, i): EventChoice => ({
    labelKey: `event.${id}.choice${i}`,
    tooltipKey: `event.${id}.choice${i}.tip`,
    effects,
  })),
});

/** 300 AH branching chain: amnesty, Bobastro, Caliphate proclamation. */
export const EVENTS_300AH: HistoricalEvent[] = [
  ev('300_amnesty_of_cordoba',
    { hijriYearMin: 300, factionIds: ['emirate300'] },
    ['abd_al_rahman_iii', 'badr_ibn_ahmad', 'muhammad_ibn_hajjaj', 'abd_allah_ibn_marwan'],
    [
      // Generous ta'a amnesty: Muwallad loyalty up, ta'a always accepted, tax cost.
      [{ type: 'setFlag', flag: 'amnesty_cordoba' },
       { type: 'courtLoyaltyDelta', court: 'berbers', amount: 14 },
       { type: 'goldDelta', amount: -60 },
       { type: 'characterLoyaltyDelta', characterId: 'ahmad_ibn_maslama', amount: 10 }],
      // Uncompromising centralization: Quraysh loyalty, hardened rebellion.
      [{ type: 'setFlag', flag: 'centralization_300' },
       { type: 'courtLoyaltyDelta', court: 'nobles', amount: 14 },
       { type: 'courtLoyaltyDelta', court: 'berbers', amount: -10 },
       { type: 'prestigeDelta', amount: 6 }],
    ]),
  ev('300_fall_of_bobastro',
    { factionIds: ['emirate300'], controlsProvinces: ['ronda'] },
    ['abd_al_rahman_iii', 'ahmad_ibn_abi_abda'],
    [
      // Raze and inspect: legitimacy + Ulema, pacified flag.
      [{ type: 'setFlag', flag: 'bobastro_pacified' },
       { type: 'legitimacyDelta', amount: 12 },
       { type: 'courtLoyaltyDelta', court: 'ulema', amount: 12 },
       { type: 'garrisonDelta', province: 'ronda', amount: -400 }],
      // Royal citadel: heavy garrison, maintenance cost.
      [{ type: 'setFlag', flag: 'bobastro_citadel' },
       { type: 'garrisonDelta', province: 'ronda', amount: 1200 },
       { type: 'goldDelta', amount: -120 },
       { type: 'prestigeDelta', amount: 6 }],
    ]),
  ev('300_fatimid_challenge_caliphate',
    { factionIds: ['emirate300'], forbiddenFlags: ['caliphate_proclaimed'],
      anyOf: [{ requiredFlags: ['bobastro_pacified'] }, { hijriYearMin: 316 }] },
    ['abd_al_rahman_iii', 'badr_ibn_ahmad'],
    [
      // Claim Amir al-Mu'minin: legitimacy + Zahra prestige, Fatimid rivalry.
      [{ type: 'setFlag', flag: 'caliphate_proclaimed' },
       { type: 'setFlag', flag: 'madinat_al_zahra' },
       { type: 'legitimacyDelta', amount: 20 },
       { type: 'prestigeDelta', amount: 25 },
       { type: 'relationDelta', faction: 'fatimids', amount: -1 }],
      // Retain Emir title: lower tension, reduced legitimacy.
      [{ type: 'setFlag', flag: 'emir_title_retained' },
       { type: 'relationDelta', faction: 'fatimids', amount: 36 },
       { type: 'legitimacyDelta', amount: -5 }],
    ]),
];
