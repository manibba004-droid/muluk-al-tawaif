import { useMemo, useState } from 'react';
import { BOOKMARKS, FACTION_BY_ID } from '../engine/data/factions';
import { createGame, provincesOf } from '../engine/simulation';
import { t, type Lang, type StringKey } from '../i18n/strings';
import PortraitSvg from './portraits/PortraitSvg';
import { MedievalIcon } from './icons/MedievalIcons';

interface Props {
  lang: Lang;
  muted: boolean;
  autosaveLabel: string | null;
  onToggleLang: () => void;
  onToggleMute: () => void;
  onContinue: () => void;
  onLoadSave: () => void;
  onBegin: (bookmarkId: string, faction: string, seed: string) => void;
  onPreview: (bookmarkId: string, faction: string) => void;
}

export default function TitleScreen(props: Props) {
  const { lang } = props;
  const [view, setView] = useState<'landing' | 'select'>('landing');
  const [bookmarkId, setBookmarkId] = useState(BOOKMARKS[4]!.id);
  const bookmark = BOOKMARKS.find((b) => b.id === bookmarkId) ?? BOOKMARKS[0]!;
  const [faction, setFaction] = useState(bookmark.playable[0]!);
  const [seed, setSeed] = useState('zallaqa-1086');
  const [showSeed, setShowSeed] = useState(false);

  const preview = useMemo(() => {
    try {
      const state = createGame(bookmarkId, faction, seed);
      const ruler = Object.values(state.characters).find(
        (c) => c.role === 'ruler' && c.factionId === faction);
      return {
        ruler,
        traits: state.dynasties[faction]?.ruler.traits ?? [],
        provinces: provincesOf(state, faction).length,
        hijriYear: Math.round((state.yearCE - 622) * 33 / 32),
      };
    } catch {
      return { ruler: undefined, traits: [], provinces: 0, hijriYear: 422 };
    }
  }, [bookmarkId, faction, seed]);

  const difficulty = preview.provinces >= 8 ? 'title.easy'
    : preview.provinces >= 3 ? 'title.normal' : 'title.hard';

  return (
    <div className="titleScreen" role="dialog" aria-modal="true">
      <div className="titlePanel">
        <div className="titleOrnament" aria-hidden="true">
          <MedievalIcon name="star8" size={18} />
          <MedievalIcon name="astrolabe" size={22} />
          <MedievalIcon name="star8" size={18} />
        </div>
        <h1>{t(lang, 'title')}</h1>
        <p className="titleSubtitle">{t(lang, 'subtitle')}</p>
        <div className="titleToggles">
          <button onClick={props.onToggleLang}>{lang === 'en' ? 'العربية' : 'English'}</button>
          <button onClick={props.onToggleMute} aria-label="Mute">
            <MedievalIcon name={props.muted ? 'mute' : 'sound'} size={16} />
          </button>
        </div>
        {view === 'landing' ? (
          <div className="titleActions">
            <button className="primary" disabled={!props.autosaveLabel}
              onClick={props.onContinue}>
              {t(lang, 'title.continue')}
              {props.autosaveLabel && <small> — {props.autosaveLabel}</small>}
            </button>
            <button className="primary" onClick={() => setView('select')}>
              {t(lang, 'title.newCampaign')}
            </button>
            <button onClick={props.onLoadSave}>{t(lang, 'title.loadSave')}</button>
          </div>
        ) : (
          <>
            <h2>{t(lang, 'title.chooseEra')}</h2>
            <div className="eraTimeline">
              {BOOKMARKS.map((b) => (
                <button key={b.id}
                  className={b.id === bookmarkId ? 'eraCard active' : 'eraCard'}
                  onClick={() => {
                    setBookmarkId(b.id);
                    setFaction(b.playable[0]!);
                    props.onPreview(b.id, b.playable[0]!);
                  }}>
                  <strong>{lang === 'ar' ? b.nameAr : b.nameEn}</strong>
                </button>
              ))}
            </div>
            <h2>{t(lang, 'title.chooseRuler')}</h2>
            <div className="rulerCards">
              {bookmark.playable.map((fid) => {
                const def = FACTION_BY_ID.get(fid)!;
                return (
                  <button key={fid}
                    className={fid === faction ? 'rulerCard active' : 'rulerCard'}
                    onClick={() => { setFaction(fid); props.onPreview(bookmarkId, fid); }}>
                    <span className="coaDot" style={{ background: def.color }} aria-hidden="true" />
                    <strong>{lang === 'ar' ? def.nameAr : def.nameEn}</strong>
                  </button>
                );
              })}
            </div>
            <div className="rulerDossier">
              {preview.ruler && (
                <PortraitSvg character={preview.ruler}
                  age={Math.max(0, preview.hijriYear - preview.ruler.birthYearHijri)}
                  rank="ruler" size={72} />
              )}
              <div className="dossierText">
                <strong>{preview.ruler
                  ? (lang === 'ar' ? preview.ruler.name.ar : preview.ruler.name.en) : ''}</strong>
                <span>{lang === 'ar'
                  ? FACTION_BY_ID.get(faction)?.dynastyAr
                  : FACTION_BY_ID.get(faction)?.dynastyEn}</span>
                <span>
                  {lang === 'ar'
                    ? (preview.provinces === 1 ? 'مقاطعة واحدة'
                      : preview.provinces === 2 ? 'مقاطعتان'
                      : `${preview.provinces} مقاطعات`)
                    : `${preview.provinces} ${t(lang, 'provinces')}`}
                  {' · '}{t(lang, 'title.difficulty')}: {t(lang, difficulty as StringKey)}
                </span>
                <span>{preview.traits
                  .map((trait) => t(lang, `trait.${trait}` as StringKey)).join(' · ')}</span>
              </div>
            </div>
            <button className="seedToggle" onClick={() => setShowSeed((v) => !v)}>
              {t(lang, 'seed')}
            </button>
            {showSeed && (
              <div className="seedRow">
                <input value={seed} onChange={(e) => setSeed(e.target.value)}
                  aria-label={t(lang, 'seed')} />
                <button onClick={() => setSeed(`seed-${Math.floor(performance.now()) % 100000}`)}>
                  {t(lang, 'title.randomSeed')}
                </button>
              </div>
            )}
            <div className="beginRow">
              <button className="primary beginReign"
                onClick={() => props.onBegin(bookmarkId, faction, seed)}>
                {t(lang, 'start')}
              </button>
              {props.autosaveLabel && (
                <button onClick={props.onContinue}>{t(lang, 'title.continue')}</button>
              )}
              <button onClick={props.onLoadSave}>{t(lang, 'title.loadSave')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
