import type { HistoricalEvent, EventEffect } from '../engine/events';
import { t, type Lang, type StringKey } from '../i18n/strings';
import type { Character } from '../engine/characters';
import PortraitSvg from './portraits/PortraitSvg';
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


/** Procedural Andalusi banner artwork by event category. */
function EventBannerArt({ eventId }: { eventId: string }) {
  const category = /almoravid|marrakesh|strait|fath|musa|talavera|tudmir/.test(eventId)
    ? 'naval'
    : /war|battle|siege|saifa|musara|revolt|claim|mughira|bobastro|zallaqa|shockwave/.test(eventId)
      ? 'military' : 'court';
  return (
    <svg className="eventBannerArt" viewBox="0 0 560 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="evSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={category === 'naval' ? '#7d97a3' : '#c9b183'} />
          <stop offset="100%" stopColor={category === 'military' ? '#8a6a4e' : '#e6dac3'} />
        </linearGradient>
      </defs>
      <rect width="560" height="150" fill="url(#evSky)" />
      <circle cx="470" cy="34" r="17" fill="#e8c766" opacity="0.85" />
      {category === 'court' && (<>
        {[70, 180, 290, 400].map((x) => (
          <g key={x}>
            <path d={`M${x} 150 V70 a42 42 0 0 1 84 0 V150`} fill="none" stroke="#5e4630" strokeWidth="7" />
            <path d={`M${x + 12} 150 V78 a30 30 0 0 1 60 0 V150`} fill="#3d2c1c" opacity="0.55" />
          </g>
        ))}
        {[112, 222, 332, 442].map((x) => (
          <g key={x} stroke="#9e7e43" strokeWidth="2">
            <path d={`M${x} 18 v22`} />
            <path d={`M${x - 7} 52 l7 -12 7 12 -7 12 z`} fill="#e8c766" fillOpacity="0.9" />
          </g>
        ))}
        <rect y="138" width="560" height="12" fill="#5e4630" />
      </>)}
      {category === 'military' && (<>
        <path d="M0 150 L110 62 L190 112 L300 44 L410 108 L560 58 V150 Z" fill="#6d5b44" />
        <path d="M300 44 l-16 22 h32 z" fill="#e8dcc4" />
        <g fill="#3d2c1c">
          <rect x="268" y="52" width="64" height="52" />
          <rect x="268" y="40" width="14" height="16" /><rect x="293" y="40" width="14" height="16" />
          <rect x="318" y="40" width="14" height="16" />
        </g>
        <path d="M300 40 v-22 l26 7 -26 7" fill="#7e2a22" />
        {[90, 150, 440, 500].map((x) => (
          <g key={x}><path d={`M${x} 138 l9 -20 9 20 z`} fill="#e08a3c" />
            <circle cx={x + 9} cy="140" r="4" fill="#c9562e" /></g>
        ))}
      </>)}
      {category === 'naval' && (<>
        <path d="M0 96 Q140 78 280 94 T560 90 V150 H0 Z" fill="#33495c" />
        <path d="M0 112 Q140 98 280 110 T560 106" fill="none" stroke="#7d97a3" strokeWidth="3" />
        <path d="M0 150 L0 70 L120 96 L210 150 Z" fill="#8a6a4e" />
        <path d="M560 150 L560 62 L440 92 L360 150 Z" fill="#7a5c40" />
        {[190, 300, 390].map((x, i) => (
          <g key={x} transform={`translate(${x} ${104 + i * 10})`}>
            <path d="M-22 14 h44 l-8 10 h-28 z" fill="#3d2c1c" />
            <path d="M0 12 V-26 L26 10 Z" fill="#f3e5c3" stroke="#9e7e43" />
          </g>
        ))}
      </>)}
      <rect x="3" y="3" width="554" height="144" fill="none" stroke="#9e7e43" strokeWidth="2" />
      <rect x="8" y="8" width="544" height="134" fill="none" stroke="#5e4630" strokeWidth="1" opacity="0.6" />
    </svg>
  );
}

export function EventModal({ event, lang, dateLabel, courtLabel, onChoice, characters, hijriYear, ruler }: {
  event: HistoricalEvent;
  lang: Lang;
  dateLabel: string;
  courtLabel: (court: string) => string;
  onChoice: (choiceIndex: number) => void;
  characters?: Record<string, Character>;
  hijriYear?: number;
  ruler?: Character | null;
}) {
  const actors = (event.characterIds ?? [])
    .map((id) => characters?.[id])
    .filter((c): c is Character => !!c && c.alive);
  const reacting = [...(ruler ? [ruler] : []),
    ...actors.filter((c) => c.id !== ruler?.id)].slice(0, 2);
  return (
    <div className="eventOverlay" role="dialog" aria-modal="true">
      <div className="eventModal">
        <div className="eventBannerWrap">
          <EventBannerArt eventId={event.id} />
          {reacting.map((character, i) => (
            <div key={character.id} className={`eventMedallion ${i === 0 ? 'left' : 'right'}`}>
              <PortraitSvg character={character}
                age={Math.max(0, (hijriYear ?? character.birthYearHijri + 30) - character.birthYearHijri)}
                rank={character.role === 'ruler' ? 'ruler' : 'courtier'}
                opinion={Math.round(character.loyalty - 50)} size={72} />
            </div>
          ))}
        </div>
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
