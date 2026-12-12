import type { HistoricalEvent, EventEffect } from '../engine/events';
import { t, type Lang, type StringKey } from '../i18n/strings';
import type { Character } from '../engine/characters';
import PortraitSvg from './portraits/PortraitSvg';
import { MedievalIcon } from './icons/MedievalIcons';
import { playThud } from './audio';

function effectPreview(lang: Lang, effect: EventEffect, courtLabel: (c: string) => string): string | null {
  const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  switch (effect.type) {
    case 'goldDelta': return `${sign(effect.amount)} ${lang === 'ar' ? 'ذهب' : 'Gold'}`;
    case 'legitimacyDelta': return `${sign(effect.amount)} ${t(lang, 'legitimacy')}`;
    case 'prestigeDelta': return `${sign(effect.amount)} ${t(lang, 'prestige')}`;
    case 'courtLoyaltyDelta': return `${sign(effect.amount)} ${courtLabel(effect.court)}`;
    case 'regencyDelta': return `${sign(effect.amount)} ${t(lang, 'regencyControl')}`;
    case 'spawnArmy': return `${lang === 'ar' ? 'جيش' : 'Army'} +${effect.strength}`;
    case 'modifyTribute': return `${sign(effect.amount)} ${lang === 'ar' ? 'جزية/شهر' : 'parias/mo'}`;
    case 'relationDelta': return `${lang === 'ar' ? 'هدنة' : 'Truce'} ${effect.amount} ${lang === 'ar' ? 'شهراً' : 'mo'}`;
    case 'triggerSuccessionCrisis': return lang === 'ar' ? 'أزمة خلافة!' : 'Succession crisis!';
    case 'transferProvince': return lang === 'ar' ? 'نقل مقاطعة' : 'Province transfer';
    default: return null; // flags stay hidden until they matter
  }
}

export function EventModal({ event, lang, dateLabel, courtLabel, onChoice, characters, hijriYear }: {
  event: HistoricalEvent;
  lang: Lang;
  dateLabel: string;
  courtLabel: (court: string) => string;
  onChoice: (choiceIndex: number) => void;
  characters?: Record<string, Character>;
  hijriYear?: number;
}) {
  const reacting = (event.characterIds ?? [])
    .map((id) => characters?.[id])
    .filter((c): c is Character => !!c && c.alive)
    .slice(0, 2);
  return (
    <div className="eventOverlay" role="dialog" aria-modal="true">
      <div className="eventModal">
        <div className="eventBanner" aria-hidden="true">
          <MedievalIcon name="star8" size={15} />
          <MedievalIcon name="banner" size={17} />
          <MedievalIcon name="star8" size={15} />
        </div>
        {reacting.length > 0 && (
          <div className="eventPortraits">
            {reacting.map((character, i) => (
              <PortraitSvg key={character.id} character={character}
                age={Math.max(0, (hijriYear ?? character.birthYearHijri + 30) - character.birthYearHijri)}
                rank={i === 0 && character.role === 'ruler' ? 'ruler' : 'courtier'}
                opinion={Math.round(character.loyalty - 50)} size={76} />
            ))}
          </div>
        )}
        <p className="eventDate">{dateLabel}</p>
        <h2>{t(lang, event.titleKey as StringKey)}</h2>
        <p className="eventDesc">{t(lang, event.descKey as StringKey)}</p>
        <div className="eventChoices">
          {event.choices.map((choice, i) => (
            <button key={i} className="eventChoice" onClick={() => { playThud(); onChoice(i); }}
              title={t(lang, choice.tooltipKey as StringKey)}>
              <span>{t(lang, choice.labelKey as StringKey)}</span>
              <small>{t(lang, choice.tooltipKey as StringKey)}</small>
              <span className="effectRow">
                {choice.effects
                  .map((e) => effectPreview(lang, e, courtLabel))
                  .filter(Boolean)
                  .map((p, j) => <em key={j}>{p}</em>)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
