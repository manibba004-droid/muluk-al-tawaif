import type { GameState } from '../engine/types';
import type { EndgameVerdict } from '../engine/endgame';
import { provincesOf } from '../engine/simulation';
import { t, type Lang, type StringKey } from '../i18n/strings';
import PortraitSvg from './portraits/PortraitSvg';

interface Props {
  lang: Lang;
  state: GameState;
  verdict: EndgameVerdict;
  onFreeplay: () => void;
  onExport: () => void;
  onReturnTitle: () => void;
}

export default function EndgameModal({ lang, state, verdict, ...actions }: Props) {
  const ruler = Object.values(state.characters).find(
    (c) => c.role === 'ruler' && c.factionId === state.playerFaction);
  const hijriYear = Math.round((state.yearCE - 622) * 33 / 32);
  const years = Math.floor(state.tick / 12);
  const peace = state.log.filter((e) => e.key === 'ev.peaceTreaty').length;
  const battles = state.log.filter((e) => e.key === 'ev.battle').length;
  return (
    <div className="eventOverlay" role="dialog" aria-modal="true">
      <div className="eventModal endgameModal">
        <p className="eventDate">{hijriYear} AH · {state.yearCE} CE</p>
        <h2>{t(lang, verdict.kind === 'victory' ? 'end.victory' : 'end.defeat')}</h2>
        <p className="eventDesc">{t(lang, `end.${verdict.cause}` as StringKey)}</p>
        <h3>{t(lang, 'end.lineage')}</h3>
        {ruler && (
          <div className="lineageRow">
            <PortraitSvg character={ruler}
              age={Math.max(0, hijriYear - ruler.birthYearHijri)}
              rank="ruler" size={72} />
            <span>{lang === 'ar' ? ruler.name.ar : ruler.name.en}
              <br /><small>{state.dynasties[state.playerFaction]?.ruler.traits
                .map((trait) => t(lang, `trait.${trait}` as StringKey)).join(' · ')}</small>
            </span>
          </div>
        )}
        <h3>{t(lang, 'end.tallies')}</h3>
        <p>
          {t(lang, 'end.yearsRuled')}: {years} ·{' '}
          {t(lang, 'end.peakProvinces')}: {provincesOf(state, state.playerFaction).length} ·{' '}
          {t(lang, 'war.title')}: {battles} · {t(lang, 'chronicle')}: {peace}
        </p>
        <ul className="chronicleList">
          {state.log.slice(-6).map((e, i) => (
            <li key={i}>{e.key}</li>
          ))}
        </ul>
        <div className="eventChoices">
          {verdict.kind === 'victory' && (
            <button className="eventChoice" onClick={actions.onFreeplay}>
              {t(lang, 'end.freeplay')}
            </button>
          )}
          <button className="eventChoice" onClick={actions.onExport}>
            {t(lang, 'end.exportSave')}
          </button>
          <button className="eventChoice" onClick={actions.onReturnTitle}>
            {t(lang, 'end.returnTitle')}
          </button>
        </div>
      </div>
    </div>
  );
}
