import { useEffect, useState } from 'react';
import type { Character } from '../engine/characters';
import { t, type Lang, type StringKey } from '../i18n/strings';
import PortraitSvg, { type PortraitRank } from './portraits/PortraitSvg';
import BreakdownTooltip, { type BreakdownRow } from './Tooltip';
import MapModeBar, { type MapMode } from './MapModeBar';
import { MedievalIcon, type MedievalIconName } from './icons/MedievalIcons';
import { playParchment } from './audio';

export interface HudResource {
  id: string; icon: MedievalIconName; labelKey: StringKey; value: string; delta: string;
  rows: BreakdownRow[]; total: string;
}
export interface HudAlert { id: string; labelKey: StringKey; drawer: DrawerId }
export type DrawerId = 'realm' | 'military' | 'court' | 'intrigue' | 'characters' | 'decisions' | 'chronicle';
const DRAWERS: { id: DrawerId; icon: MedievalIconName; labelKey: StringKey; shortcut: string }[] = [
  { id: 'realm', icon: 'citadel', labelKey: 'hud.realm', shortcut: 'F1' },
  { id: 'military', icon: 'scimitars', labelKey: 'hud.military', shortcut: 'F2' },
  { id: 'court', icon: 'scales', labelKey: 'hud.court', shortcut: 'F3' },
  { id: 'intrigue', icon: 'dagger', labelKey: 'hud.intrigue', shortcut: 'F4' },
  { id: 'characters', icon: 'crown', labelKey: 'hud.characters', shortcut: 'F5' },
  { id: 'decisions', icon: 'star8', labelKey: 'hud.decisions', shortcut: 'F6' },
  { id: 'chronicle', icon: 'qalam', labelKey: 'chronicle', shortcut: 'F7' },
];

export interface HudProps {
  lang: Lang;
  ruler: Character | null;
  rulerAge: number;
  rulerRank: PortraitRank;
  spouse: Character | null;
  heir: Character | null;
  stress: number; // 0..300
  resources: HudResource[];
  alerts: HudAlert[];
  dateAH: string;
  dateCE: string;
  playing: boolean;
  speed: number;
  mapMode: MapMode;
  drawerContent: (drawer: DrawerId) => React.ReactNode;
  onTogglePlay: () => void;
  onStep: () => void;
  onSpeed: (speed: number) => void;
  onMapMode: (mode: MapMode) => void;
  onOpenCharacters: () => void;
}

/** CK3 dark obsidian/gold HUD overlay; map stays >=75% visible. */
export default function HudLayout(props: HudProps) {
  const { lang } = props;
  const [drawer, setDrawer] = useState<DrawerId | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const found = DRAWERS.find((d) => d.shortcut === e.key);
      if (found) {
        e.preventDefault();
        setDrawer((current) => (current === found.id ? null : found.id));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const ageOf = (c: Character | null) => (c ? Math.max(0, props.rulerAge) : 0);
  return (
    <div className="hud">
      {/* Top-center alert pills */}
      <div className="alertPills">
        {props.alerts.map((alert) => (
          <button key={alert.id} className="alertPill" onClick={() => setDrawer(alert.drawer)}>
            <MedievalIcon name="waxSeal" size={15} />{t(lang, alert.labelKey)}
          </button>
        ))}
      </div>
      {/* Top-right resource bar */}
      <div className="resourceBar">
        {props.resources.map((resource) => (
          <BreakdownTooltip key={resource.id} title={t(lang, resource.labelKey)}
            rows={resource.rows} total={resource.total}>
            <span className="resource">
              <span className="resourceIcon"><MedievalIcon name={resource.icon} size={16} /></span>
              <b>{resource.value}</b>
              <small>{resource.delta}</small>
            </span>
          </BreakdownTooltip>
        ))}
      </div>
      {/* Right-edge vertical icon rail */}
      <nav className="iconRail" aria-label="Panels">
        {DRAWERS.map((d) => (
          <button key={d.id} className={drawer === d.id ? 'active' : ''}
            title={`${t(lang, d.labelKey)} (${d.shortcut})`}
            aria-label={t(lang, d.labelKey)}
            onClick={() => { playParchment(); setDrawer(drawer === d.id ? null : d.id); }}>
            <MedievalIcon name={d.icon} size={19} />
          </button>
        ))}
      </nav>
      {drawer && (
        <aside className="hudDrawer">
          <header>
            <strong>{t(lang, DRAWERS.find((d) => d.id === drawer)!.labelKey)}</strong>
            <button onClick={() => setDrawer(null)} aria-label="Close">×</button>
          </header>
          <div className="hudDrawerBody">{props.drawerContent(drawer)}</div>
        </aside>
      )}
      {/* Bottom-left ruler corner */}
      <div className="rulerCorner">
        <div className="stressGauge" title={`${t(lang, 'hud.stress')} ${Math.round(props.stress)}/300`}>
          <MedievalIcon name="hourglass" size={13} />
          <div className="stressBar">
            <div style={{ height: `${Math.min(100, props.stress / 3)}%` }} />
          </div>
          <span>{Math.round(props.stress)}</span>
        </div>
        {props.ruler && (
          <button className="rulerPortrait" onClick={props.onOpenCharacters}
            title={lang === 'ar' ? props.ruler.name.ar : props.ruler.name.en}>
            <PortraitSvg character={props.ruler} age={props.rulerAge}
              rank={props.rulerRank} size={104} />
            <span>{lang === 'ar' ? props.ruler.name.ar : props.ruler.name.en}</span>
          </button>
        )}
        <div className="rulerFamily">
          {props.spouse && (
            <PortraitSvg character={props.spouse} age={ageOf(props.spouse)} size={46}
              opinion={Math.round(props.spouse.loyalty - 50)} />
          )}
          {props.heir && (
            <PortraitSvg character={props.heir} age={Math.max(0, props.rulerAge - 22)} size={46}
              opinion={Math.round(props.heir.loyalty - 50)} />
          )}
        </div>
      </div>
      {/* Bottom-right time & map mode cluster */}
      <div className="timeCluster">
        <div className="datePlate">
          <strong>{props.dateAH}</strong>
          <span>{props.dateCE}</span>
        </div>
        <div className="speedPips">
          <button onClick={props.onTogglePlay} aria-label={props.playing ? 'Pause' : 'Play'}>
            {props.playing ? <MedievalIcon name="pause" size={15} /> : <MedievalIcon name="play" size={15} />}
          </button>
          <button onClick={props.onStep} aria-label="Step day">+1</button>
          {[1000, 333, 143, 67, 33].map((speed, i) => (
            <button key={speed} className={props.speed === speed ? 'active' : ''}
              onClick={() => props.onSpeed(speed)} aria-label={`Speed ${i + 1}`}>
              {'›'.repeat(i + 1)}
            </button>
          ))}
        </div>
        <MapModeBar lang={lang} mode={props.mapMode} onChange={props.onMapMode} />
      </div>
    </div>
  );
}
