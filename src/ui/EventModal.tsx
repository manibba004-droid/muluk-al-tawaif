import type { HistoricalEvent, EventEffect } from '../engine/events';
import { t, type Lang, type StringKey } from '../i18n/strings';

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

export function EventModal({ event, lang, dateLabel, courtLabel, onChoice }: {
  event: HistoricalEvent;
  lang: Lang;
  dateLabel: string;
  courtLabel: (court: string) => string;
  onChoice: (choiceIndex: number) => void;
}) {
  return (
    <div className="eventOverlay" role="dialog" aria-modal="true">
      <div className="eventModal">
        <p className="eventDate">{dateLabel}</p>
        <h2>{t(lang, event.titleKey as StringKey)}</h2>
        <p className="eventDesc">{t(lang, event.descKey as StringKey)}</p>
        <div className="eventChoices">
          {event.choices.map((choice, i) => (
            <button key={i} className="eventChoice" onClick={() => onChoice(i)}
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
