import { useEffect, useMemo, useState } from 'react';
import MapCanvas from '../map/MapCanvas';
import { MAP_MODES, type MapMode } from './MapModeBar';
import HudLayout, { type DrawerId, type HudAlert, type HudResource } from './HudLayout';
import { SaveLoadModal, AUTOSAVE_KEY } from './SaveLoadModal';
import { exportSave, importSave } from '../engine/serialization';
import TitleScreen from './TitleScreen';
import EndgameModal from './EndgameModal';
import CharacterActionPanel from './CharacterActionPanel';
import ActivitiesPanel from './ActivitiesPanel';
import TreasuryDrawer from './TreasuryDrawer';
import CharacterFinderModal from './CharacterFinderModal';
import BirthModal from './BirthModal';
import { COURT_POSITIONS, aptitude, aptitudeTier } from '../engine/courtPositions';
import { activeKnights, knightCap } from '../engine/commanders';
import { skillOf } from '../engine/skills';
import { eligibleForOffice } from '../engine/household';
import {
  directVassalCap, getAllSubVassals, getDirectVassals, realmAuthority,
  vassalRecord, vassalStance,
} from '../engine/vassalage';
import { produceOf, workCost, zoneOf } from '../engine/agriculture';
import { HOLDING_BY_ID } from '../engine/data/holdings';
import { WARSCORE_COST } from '../engine/holdings';
import { remittanceEfficiency } from '../engine/governors';
import { evaluateEndgame } from '../engine/endgame';
import { currentHijriDate } from '../engine/simulation';
import { formatGregorian, formatHijri } from '../engine/calendar';
import { MedievalIcon } from './icons/MedievalIcons';
import { playClick, setAudioMuted } from './audio';
import { LIFESTYLES, MAJOR_DECISIONS } from '../engine/lifestyle';
import { MAA_TYPES, MAA_COST } from '../engine/combat';
import type { SchemeType } from '../engine/types';
import { BOOKMARKS, FACTIONS, FACTION_BY_ID } from '../engine/data/factions';
import { PROVINCE_BY_ID } from '../engine/data/provinces';
import { ADJACENCY } from '../engine/mapData';
import {
  applyCommand, createGame, hijriDate, pariasAmount, provincesOf,
  hasTruce, inLeague, tributeBetween, isSupplied, caliphateEligible, saifaAvailable,
} from '../engine/simulation';
import { COURT_FACTIONS, type Command, type GameState } from '../engine/types';
import { activeMarriage, factionMarried, rulerAge } from '../engine/dynasty';
import { HISTORICAL_EVENTS } from '../engine/data/events';
import { EventModal } from './EventModal';
import { CharacterDirectory } from './CharacterDirectory';
import { t, type Lang, type StringKey } from '../i18n/strings';

const factionName = (lang: Lang, id: string) => {
  const f = FACTION_BY_ID.get(id);
  return f ? (lang === 'ar' ? `${f.nameAr} (${f.dynastyAr})` : `${f.nameEn} (${f.dynastyEn})`) : id;
};
const provinceName = (lang: Lang, id: string) => {
  const p = PROVINCE_BY_ID.get(id);
  return p ? (lang === 'ar' ? p.nameAr : p.nameEn) : id;
};


/** Handcrafted procedural terrain vignette for the province header. */
function TerrainVignette({ terrain }: { terrain: string }) {
  return (
    <svg className="terrainVignette" viewBox="0 0 320 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="64" fill="#c9b183" />
      <circle cx="282" cy="14" r="9" fill="#e8c766" />
      {terrain === 'mountains' && (<>
        <path d="M0 64 L70 14 L120 44 L180 8 L240 42 L320 20 V64 Z" fill="#6d5b44" />
        <path d="M180 8 l-13 16 h26 zM70 14 l-10 12 h20 z" fill="#f3e5c3" />
        <g fill="#3d2c1c"><rect x="238" y="26" width="16" height="26" />
          <path d="M236 26 h20 l-4 -8 h-12 z" /></g>
      </>)}
      {terrain === 'plains' && (<>
        <path d="M0 44 Q160 34 320 42 V64 H0 Z" fill="#97824e" />
        <path d="M0 58 Q120 48 320 56" fill="none" stroke="#4d6577" strokeWidth="6" />
        {[50, 110, 180, 250].map((x) => (
          <g key={x}><path d={`M${x} 46 v-12`} stroke="#5e4630" strokeWidth="3" />
            <circle cx={x} cy="28" r="11" fill="#6d7a4a" /></g>
        ))}
      </>)}
      {terrain === 'hills' && (<>
        <path d="M0 64 Q90 26 180 40 T320 34 V64 Z" fill="#8a7a52" />
        <path d="M20 52 h280M40 42 h240" stroke="#6d5b44" strokeWidth="3" />
        <g fill="#3d2c1c"><rect x="140" y="12" width="42" height="26" />
          <rect x="140" y="6" width="10" height="10" /><rect x="172" y="6" width="10" height="10" /></g>
      </>)}
      {(terrain === 'coast' || terrain === 'desert') && (<>
        <path d="M0 40 Q160 30 320 38 V64 H0 Z" fill="#33495c" />
        <path d="M0 40 h320" stroke="#cbb98a" strokeWidth="7" />
        {[60, 120, 180].map((x) => (
          <path key={x} d={`M${x} 40 V22 a14 14 0 0 1 28 0 V40`} fill="none" stroke="#5e4630" strokeWidth="4" />
        ))}
        <g transform="translate(258 34)">
          <path d="M-18 12 h36 l-7 8 h-22 z" fill="#3d2c1c" />
          <path d="M0 10 V-20 L20 8 Z" fill="#f3e5c3" stroke="#9e7e43" />
        </g>
      </>)}
      <rect x="2" y="2" width="316" height="60" fill="none" stroke="#9e7e43" strokeWidth="1.6" />
    </svg>
  );
}

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [bookmarkId, setBookmarkId] = useState(BOOKMARKS[0]!.id);
  const [player, setPlayer] = useState('tariq');
  const [seed, setSeed] = useState('zallaqa-1086');
  const [state, setState] = useState<GameState>(() => createGame(BOOKMARKS[0]!.id, 'tariq', 'zallaqa-1086'));
  const [selected, setSelected] = useState<string | null>('algeciras');
  const [previewFaction, setPreviewFaction] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [showDirectory, setShowDirectory] = useState(false);
  const [dossierId, setDossierId] = useState<string | null>(null);
  const [governorPicker, setGovernorPicker] = useState<string | null>(null);
  const [showFinder, setShowFinder] = useState(false);
  const [mapMode, setMapMode] = useState<MapMode>('political');
  const [showScenario, setShowScenario] = useState(false);
  const [provinceOpen, setProvinceOpen] = useState(false);
  const [showSaveLoad, setShowSaveLoad] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showTitle, setShowTitle] = useState(true);
  const [freeplay, setFreeplay] = useState(false);
  const [endgameDismissed, setEndgameDismissed] = useState(false);
  const verdict = showTitle || endgameDismissed ? null : evaluateEndgame(state, freeplay);
  const autosaveLabel = (() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return null;
      const result = importSave(raw);
      if (!result.ok) return null;
      const st = result.envelope.state;
      return `${factionName(lang, st.playerFaction)} · ${st.yearCE} CE`;
    } catch { return null; }
  })();
  // Rolling autosave every 6 in-game months.
  useEffect(() => {
    if (state.tick > 0 && state.tick % 6 === 0) {
      try {
        localStorage.setItem(AUTOSAVE_KEY,
          exportSave(state, seed, new Date().toISOString()));
      } catch { /* storage unavailable: autosave is best-effort */ }
    }
  }, [state, seed]);
  // Ctrl+S opens Save/Load; Esc closes modals/drawers (pause menu).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setShowSaveLoad(true);
      } else if (e.key === ' ' &&
          !(e.target instanceof HTMLInputElement) &&
          !(e.target instanceof HTMLSelectElement) &&
          !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (['1', '2', '3', '4', '5'].includes(e.key) &&
          !(e.target instanceof HTMLInputElement) &&
          !(e.target instanceof HTMLSelectElement)) {
        setSpeed([1000, 333, 143, 67, 33][Number(e.key) - 1]!);
      } else if (e.key === '+' || e.key === '=') {
        setSpeed((current) => {
          const speeds = [1000, 333, 143, 67, 33];
          const idx = speeds.indexOf(current);
          return speeds[Math.min(4, (idx < 0 ? 1 : idx) + 1)]!;
        });
      } else if (e.key === '-') {
        setSpeed((current) => {
          const speeds = [1000, 333, 143, 67, 33];
          const idx = speeds.indexOf(current);
          return speeds[Math.max(0, (idx < 0 ? 1 : idx) - 1)]!;
        });
      } else if (e.key === 'Escape') {
        setShowSaveLoad(false);
        setShowScenario(false);
        setProvinceOpen(false);
        setPlaying(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const found = e.shiftKey ? MAP_MODES.find((m) => m.shortcut === e.key) : undefined;
      if (found && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLSelectElement)) {
        setMapMode(found.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [speed, setSpeed] = useState(333);

  const dispatch = (cmd: Command) => setState((s) => applyCommand(s, cmd));
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  useEffect(() => {
    if (!playing || state.pendingEvent) return;
    const id = window.setInterval(() => dispatch({ type: 'stepDay' }), speed);
    return () => window.clearInterval(id);
  }, [playing, speed, state.pendingEvent]);

  const bookmark = BOOKMARKS.find((b) => b.id === bookmarkId) ?? BOOKMARKS[0]!;
  const stateBookmark = BOOKMARKS.find((b) => b.id === state.bookmarkId) ?? BOOKMARKS[0]!;
  const courtLabel = (court: string) =>
    stateBookmark.courtFactions[court as keyof typeof stateBookmark.courtFactions]?.[lang] ?? court;
  const playableOptions = bookmark.playable.filter((id) => FACTION_BY_ID.get(id)?.playable);
  const bookmarkFactions = FACTIONS.filter((f) => Object.values(bookmark.owners).includes(f.id));
  const previewIsAiOnly = previewFaction !== null && !FACTION_BY_ID.get(previewFaction)?.playable;
  const me = state.factions[state.playerFaction]!;
  const hijri = hijriDate(state.yearCE, state.monthCE);
  const monthsCE = t(lang, 'monthsCE').split('|');
  const monthsAH = t(lang, 'monthsAH').split('|');
  const neighbours = useMemo(() => {
    const out = new Set<string>();
    for (const pid of provincesOf(state, state.playerFaction)) {
      for (const e of ADJACENCY[pid] ?? []) {
        const owner = state.provinces[e.to]!.owner;
        if (owner !== state.playerFaction) out.add(owner);
      }
    }
    return [...out].sort();
  }, [state]);

  const selSeed = selected ? PROVINCE_BY_ID.get(selected) : undefined;
  const selState = selected ? state.provinces[selected] : undefined;
  const selArmies = selected ? state.armies.filter((a) => a.province === selected) : [];
  const marchable = selected
    ? state.armies.filter((a) => a.faction === state.playerFaction && a.province !== selected &&
        (ADJACENCY[a.province] ?? []).some((e) => e.to === selected))
        .sort((a, b) => b.strength - a.strength)[0]
    : undefined;

  const eventText = (key: string, params: Record<string, string | number>): string => {
    const resolved: Record<string, string | number> = { ...params };
    if (typeof params.a === 'string') resolved.a = factionName(lang, params.a);
    if (typeof params.b === 'string') resolved.b = factionName(lang, params.b);
    if (typeof params.province === 'string') resolved.province = provinceName(lang, params.province);
    if (typeof params.faction === 'string') resolved.faction = courtLabel(params.faction);
    if (typeof params.event === 'string') resolved.event = t(lang, params.event as StringKey);
    if (typeof params.choice === 'string') resolved.choice = t(lang, params.choice as StringKey);
    if (typeof params.rulerEn === 'string') resolved.ruler = lang === 'ar' ? String(params.rulerAr ?? params.rulerEn) : params.rulerEn;
    return t(lang, key as StringKey, resolved);
  };

  const playerDynasty = state.dynasties[state.playerFaction]!;
  const rulerCharacter = Object.values(state.characters).find(
    (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler') ??
    Object.values(state.characters).find((c) => c.alive && c.factionId === state.playerFaction) ?? null;
  const spouseCharacter = rulerCharacter
    ? state.characters[rulerCharacter.spouseIds[0] ?? ''] ?? null : null;
  const heirCharacter = rulerCharacter
    ? Object.values(state.characters).find(
        (c) => c.alive && (c.fatherId === rulerCharacter.id || c.motherId === rulerCharacter.id)) ?? null
    : null;
  const myProvinces = provincesOf(state, state.playerFaction);
  const taxIncome = myProvinces.reduce((sum, pid) => sum + (PROVINCE_BY_ID.get(pid)?.wealth ?? 0), 0);
  const pariasOut = state.tributes.filter((tr) => tr.payer === state.playerFaction)
    .reduce((sum, tr) => sum + tr.amount, 0);
  const pariasIn = state.tributes.filter((tr) => tr.receiver === state.playerFaction)
    .reduce((sum, tr) => sum + tr.amount, 0);
  const armyStrength = state.armies.filter((a) => a.faction === state.playerFaction)
    .reduce((sum, a) => sum + a.strength, 0);
  const upkeep = Math.round(armyStrength / 900 + state.mercenaries
    .filter((m) => m.employer === state.playerFaction).reduce((sum, m) => sum + m.wage, 0));
  const goldDelta = taxIncome + pariasIn - pariasOut - upkeep;
  const fmtDelta = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}${t(lang, 'hud.perMonth')}`;
  const hudResources: HudResource[] = [
    { id: 'gold', icon: 'dinar', labelKey: 'hud.dinars', value: `${Math.round(me.treasury)}`,
      delta: fmtDelta(goldDelta),
      rows: [
        { label: t(lang, 'hud.tax'), value: `+${taxIncome.toFixed(1)}`, tone: 'positive' },
        { label: t(lang, 'hud.parias'), value: `${(pariasIn - pariasOut).toFixed(1)}`,
          tone: pariasIn >= pariasOut ? 'positive' : 'negative' },
        { label: t(lang, 'hud.upkeep'), value: `-${upkeep.toFixed(1)}`, tone: 'negative' },
      ],
      total: fmtDelta(goldDelta) },
    { id: 'prestige', icon: 'banner', labelKey: 'prestige', value: `${Math.round(me.prestige)}`,
      delta: fmtDelta(me.prestige / 60),
      rows: [{ label: t(lang, 'prestige'), value: `${Math.round(me.prestige)}` }],
      total: fmtDelta(me.prestige / 60) },
    { id: 'piety', icon: 'astrolabe', labelKey: 'hud.piety',
      value: `${Math.round(playerDynasty.ruler.legitimacy)}`, delta: fmtDelta(0.4),
      rows: [{ label: t(lang, 'legitimacy'), value: `${Math.round(playerDynasty.ruler.legitimacy)}` }],
      total: fmtDelta(0.4) },
    { id: 'army', icon: 'scimitars', labelKey: 'hud.army', value: `${armyStrength}`,
      delta: fmtDelta(-upkeep),
      rows: [{ label: t(lang, 'hud.upkeep'), value: `-${upkeep}`, tone: 'negative' }],
      total: fmtDelta(-upkeep) },
    { id: 'domain', icon: 'citadel', labelKey: 'hud.domain', value: `${myProvinces.length}`,
      delta: '',
      rows: [{ label: t(lang, 'hud.tax'), value: `+${taxIncome}`, tone: 'positive' }],
      total: `${myProvinces.length}` },
    { id: 'dread', icon: 'dagger', labelKey: 'dread.label',
      value: `${Math.round(state.dread?.[rulerCharacter?.id ?? ''] ?? 0)}`,
      delta: (state.tyranny ?? 0) > 0 ? `${t(lang, 'tyranny.label')} ${Math.round(state.tyranny ?? 0)}` : '',
      rows: [
        { label: t(lang, 'dread.natural'),
          value: `${rulerCharacter?.traits.includes('cruel') ? 45 : rulerCharacter?.traits.includes('warlike') ? 25 : 10}` },
        { label: t(lang, 'tyranny.label'), value: `${Math.round(state.tyranny ?? 0)}` },
      ],
      total: `${Math.round(state.dread?.[rulerCharacter?.id ?? ''] ?? 0)}` },
  ];
  const hudAlerts: HudAlert[] = [];
  if (heirCharacter && heirCharacter.spouseIds.length === 0) {
    hudAlerts.push({ id: 'heir', labelKey: 'hud.alertHeir', drawer: 'characters' });
  }
  const offices = new Set(Object.values(state.characters)
    .filter((c) => c.factionId === state.playerFaction && c.courtOffice).map((c) => c.courtOffice));
  if (offices.size < 4) hudAlerts.push({ id: 'office', labelKey: 'hud.alertOffice', drawer: 'court' });
  if (state.armies.some((a) => a.besieging && (a.faction === state.playerFaction ||
      state.provinces[a.besieging]?.owner === state.playerFaction))) {
    hudAlerts.push({ id: 'siege', labelKey: 'hud.alertSiege', drawer: 'military' });
  }
  if (COURT_FACTIONS.some((court) => me.court[court] < 32)) {
    hudAlerts.push({ id: 'loyalty', labelKey: 'hud.alertLoyalty', drawer: 'court' });
  }
  if (caliphateEligible(state)) {
    hudAlerts.push({ id: 'decision', labelKey: 'hud.alertDecision', drawer: 'decisions' });
  }
  const drawerContent = (drawer: DrawerId) => {
    switch (drawer) {
      case 'chronicle': return (
        <ul className="chronicleList">
          {[...state.log].reverse().slice(0, 60).map((e, i) => (
            <li key={`${e.tick}-${i}`}>{eventText(e.key, e.params)}</li>
          ))}
        </ul>
      );
      case 'realm': return (<>
        <h3>{t(lang, 'vassals.title')}</h3>
        <p>{t(lang, 'vassals.authority')}: {realmAuthority(state, state.playerFaction)}
          {' · '}{t(lang, 'vassals.direct')}:{' '}
          {getDirectVassals(state, state.playerFaction).length}
          /{directVassalCap(state, state.playerFaction)}
          {[1, 2, 3, 4].map((tier) => (
            <button key={tier}
              className={realmAuthority(state, state.playerFaction) === tier ? 'active' : ''}
              onClick={() => dispatch({
                type: 'setRealmAuthority', tier: tier as 1 | 2 | 3 | 4 })}>
              {tier}</button>
          ))}
        </p>
        {getAllSubVassals(state, state.playerFaction).map((vassalId) => {
          const record = vassalRecord(state, vassalId);
          const ruler = Object.values(state.characters).find(
            (c) => c.alive && c.factionId === vassalId && c.role === 'ruler');
          const depth = record.liegeId === state.playerFaction ? 0 : 1;
          return (
            <p key={vassalId} className="budgetRow"
              style={{ marginInlineStart: depth * 24 }}>
              <span>{ruler ? (lang === 'ar' ? ruler.name.ar : ruler.name.en) : vassalId}
                {' · '}{t(lang, `rank.${record.rank}` as StringKey)}
                {' · '}{t(lang, `stance.${vassalStance(state, vassalId)}` as StringKey)}</span>
              <span>{t(lang, 'vassals.tribute')} {Math.round(record.tributeRate * 100)}%
                {' · '}{t(lang, 'vassals.liberty')} {record.libertyDesire}
                <button onClick={() => dispatch({
                  type: 'modifyContract', vassalId, tributeRate: 0.1 })}>
                  {t(lang, 'vassals.contract')} 10%</button>
                <button onClick={() => dispatch({
                  type: 'modifyContract', vassalId, tributeRate: 0.3 })}>
                  30%</button>
                {depth === 1 && (
                  <button onClick={() => dispatch({ type: 'retractVassal', vassalId })}>
                    {t(lang, 'vassals.retract')}</button>
                )}
              </span>
            </p>
          );
        })}
        <p>
          <button onClick={() => {
            const holding = Object.values(state.holdings ?? {}).find(
              (h) => h.ownerId === state.playerFaction && h.type === 'hisn');
            const candidate = Object.values(state.characters).find(
              (c) => c.alive && c.factionId === state.playerFaction &&
                c.gender === 'M' && c.role === 'commander' &&
                eligibleForOffice(state, c.id));
            if (holding && candidate) dispatch({
              type: 'grantHolding', holdingId: holding.id,
              characterId: candidate.id });
          }}>{t(lang, 'vassals.grant')}</button>
        </p>
        <TreasuryDrawer state={state} lang={lang} dispatch={dispatch}
          provinceName={provinceName} />
        <p>{factionName(lang, state.playerFaction)} — {myProvinces.length} {t(lang, 'provinces')}</p>
        <p>{t(lang, 'hud.tax')}: +{taxIncome}{t(lang, 'hud.perMonth')}</p>
      </>);
      case 'military': return (<>
        <h3>{t(lang, 'fursan.title')} ({activeKnights(state, state.playerFaction).length}
          /{knightCap(state, state.playerFaction)})</h3>
        {activeKnights(state, state.playerFaction).map((knight) => (
          <p key={knight.id} className="budgetRow">
            <button onClick={() => setDossierId(knight.id)}>
              {lang === 'ar' ? knight.name.ar : knight.name.en}</button>
            <span>{t(lang, 'skill.prowess')} {skillOf(state, knight.id, 'prowess')}
              {(knight.ckTraits ?? []).filter((trait) =>
                ['siege_engineer','mountain_warrior','cavalry_raider','organizer',
                 'unyielding_defender','aggressive_attacker','desert_frontier',
                 'inspiring_leader'].includes(trait)).map((trait) => (
                <span key={trait} className="relBadge">
                  {t(lang, `trait.${trait}` as StringKey)}</span>))}
              {(['force', 'allow', 'forbid'] as const).map((flag) => (
                <button key={flag}
                  className={(state.knightFlags?.[knight.id] ?? 'allow') === flag ? 'active' : ''}
                  onClick={() => dispatch({
                    type: 'setKnightFlag', characterId: knight.id, flag })}>
                  {t(lang, `fursan.${flag}` as StringKey)}</button>
              ))}
            </span>
          </p>
        ))}
        <p><strong>{t(lang, 'war.title')}</strong></p>
        {(state.wars ?? []).filter((w) => w.a === state.playerFaction || w.b === state.playerFaction)
          .map((w) => {
            const enemy = w.a === state.playerFaction ? w.b : w.a;
            const score = w.a === state.playerFaction ? w.warscoreA : -w.warscoreA;
            const exhaustion = Math.round(w.a === state.playerFaction ? w.exhaustionA : w.exhaustionB);
            return (
              <p key={`${w.a}-${w.b}`}>
                {factionName(lang, enemy)} · {t(lang, 'war.score')} {Math.round(score)} ·
                {' '}{t(lang, 'war.exhaustion')} {exhaustion}
                <button disabled={score < 60} onClick={() => dispatch({
                  type: 'peaceTreaty', faction: state.playerFaction, target: enemy, kind: 'enforce' })}>
                  {t(lang, 'war.enforce')}</button>
                <button onClick={() => dispatch({
                  type: 'peaceTreaty', faction: state.playerFaction, target: enemy, kind: 'whitePeace' })}>
                  {t(lang, 'war.whitePeace')}</button>
                <button onClick={() => dispatch({
                  type: 'peaceTreaty', faction: state.playerFaction, target: enemy, kind: 'surrender' })}>
                  {t(lang, 'war.surrender')}</button>
              </p>
            );
          })}
        <p>{t(lang, 'hud.army')}: {armyStrength} · {t(lang, 'hud.upkeep')}: -{upkeep}{t(lang, 'hud.perMonth')}</p>
        {MAA_TYPES.map((maa) => (
          <p key={maa}>{t(lang, `maa.${maa}` as StringKey)}: {state.armies
            .filter((a) => a.faction === state.playerFaction)
            .reduce((sum, a) => sum + (a.maa?.[maa] ?? 0), 0)}
            <button disabled={me.treasury < MAA_COST[maa]}
              onClick={() => dispatch({ type: 'recruitMaa', maa })}>
              {t(lang, 'maa.recruit')} ({MAA_COST[maa]})
            </button></p>
        ))}
        <button disabled={me.treasury < 120}
          onClick={() => dispatch({ type: 'hireMercenaries', faction: state.playerFaction })}>
          {t(lang, 'hireMercs')}
        </button>
        {state.prisoners.filter((pr) => pr.captorFaction === state.playerFaction).map((pr) => {
          const c = state.characters[pr.characterId];
          return c ? (<p key={pr.characterId}>{lang === 'ar' ? c.name.ar : c.name.en}
            <button onClick={() => dispatch({ type: 'prisonerAction', characterId: c.id, action: 'ransom' })}>{t(lang, 'prisoner.ransom')}</button>
            <button onClick={() => dispatch({ type: 'prisonerAction', characterId: c.id, action: 'execute' })}>{t(lang, 'prisoner.execute')}</button>
            <button onClick={() => dispatch({ type: 'prisonerAction', characterId: c.id, action: 'release' })}>{t(lang, 'prisoner.release')}</button>
          </p>) : null;
        })}
        <h3>{t(lang, 'peace.holdings')}</h3>
        {Object.values(state.holdings ?? {})
          .filter((h) => h.ownerId !== state.playerFaction &&
            (h.occupiedBy === state.playerFaction ||
             state.provinces[h.provinceId]?.owner === state.playerFaction))
          .slice(0, 12)
          .map((holding) => {
            const seed = HOLDING_BY_ID.get(holding.id);
            return (
              <p key={holding.id}>
                <label>
                  <input type="checkbox"
                    onChange={() => dispatch({ type: 'annexHolding', holdingId: holding.id })} />
                  {' '}{lang === 'ar' ? seed?.nameAr : seed?.nameEn}
                  {' · '}{t(lang, `holding.${holding.type}` as StringKey)}
                  {' · '}{provinceName(lang, holding.provinceId)}
                  {' · '}{WARSCORE_COST[holding.type]}
                </label>
              </p>
            );
          })}
      </>);
      case 'court': return (<>
        {COURT_FACTIONS.map((court) => (
          <p key={court}>{courtLabel(court)}: {Math.round(me.court[court])}</p>
        ))}
      </>);
      case 'intrigue': {
        const targets = Object.values(state.characters)
          .filter((c) => c.alive && c.factionId !== state.playerFaction)
          .sort((a, b) => a.id.localeCompare(b.id)).slice(0, 8);
        const rulerId = rulerCharacter?.id;
        const knownSecrets = (state.secrets ?? []).filter((secret) =>
          !secret.exposed && rulerId && secret.knownBy.includes(rulerId));
        const myHooks = (state.hooks ?? []).filter((h) => h.holderId === rulerId);
        const courtFactions = Object.keys(state.factions)
          .filter((id) => state.factions[id]!.alive).sort();
        return (<>
          <h3>{t(lang, 'intrigue.findSecrets')}</h3>
          <p>
            <select value={state.findSecretsTarget ?? ''}
              onChange={(e) => dispatch({ type: 'findSecrets',
                factionId: e.target.value || null })}>
              <option value="">{t(lang, 'dossier.none')}</option>
              {courtFactions.map((id) => (
                <option key={id} value={id}>{factionName(lang, id)}</option>
              ))}
            </select>
          </p>
          <h3>{t(lang, 'intrigue.secrets')}</h3>
          {knownSecrets.length === 0 && <p>{t(lang, 'intrigue.noSecrets')}</p>}
          {knownSecrets.map((secret) => (
            <p key={secret.id}>
              {lang === 'ar' ? state.characters[secret.ownerId]?.name.ar
                : state.characters[secret.ownerId]?.name.en}
              {' — '}{t(lang, `secret.${secret.type}` as StringKey)}
              <button onClick={() => dispatch({ type: 'blackmail', secretId: secret.id })}>
                {t(lang, 'action.blackmail')}</button>
              <button onClick={() => dispatch({ type: 'exposeSecret', secretId: secret.id })}>
                {t(lang, 'action.expose')}</button>
            </p>
          ))}
          <h3>{t(lang, 'intrigue.hooks')}</h3>
          {myHooks.length === 0 && <p>{t(lang, 'intrigue.noHooks')}</p>}
          {myHooks.map((hook, i) => (
            <p key={i}>
              <span className="relBadge">{t(lang, `hook.${hook.tier}` as StringKey)}</span>
              {' '}{lang === 'ar' ? state.characters[hook.targetId]?.name.ar
                : state.characters[hook.targetId]?.name.en}
              {hook.cooldownUntilTick && hook.cooldownUntilTick > state.tick
                ? ` (${hook.cooldownUntilTick - state.tick})` : ''}
              <button onClick={() => dispatch({ type: 'useHookPayment', targetId: hook.targetId })}>
                {t(lang, 'action.demandPayment')}</button>
            </p>
          ))}
          <h3>{t(lang, 'intrigue.schemes')}</h3>
          {state.schemes.length === 0 && <p>{t(lang, 'scheme.none')}</p>}
          {state.schemes.map((scheme) => (
            <p key={scheme.type}>{t(lang, `scheme.${scheme.type}` as StringKey)} — {t(lang, 'scheme.progress')} {scheme.progress}/10 · {t(lang, 'scheme.success')} {scheme.successChance}% · {t(lang, 'scheme.secrecy')} {scheme.secrecy}%
              {Object.values(state.characters)
                .filter((c) => c.alive && c.factionId === state.characters[scheme.targetId]?.factionId && !scheme.agents.includes(c.id))
                .slice(0, 2).map((agent) => (
                  <button key={agent.id} onClick={() => dispatch({ type: 'bribeAgent', scheme: scheme.type, agentId: agent.id })}>
                    {t(lang, 'scheme.bribe')}: {lang === 'ar' ? agent.name.ar : agent.name.en}
                  </button>
                ))}
            </p>
          ))}
          {targets.map((target) => (
            <p key={target.id}>{lang === 'ar' ? target.name.ar : target.name.en}
              {(['sway', 'befriend', 'assassinate', 'fabricate_claim', 'sow_dissent'] as SchemeType[]).map((scheme) => (
                <button key={scheme} onClick={() => dispatch({ type: 'startScheme', scheme, targetId: target.id })}>
                  {t(lang, `scheme.${scheme}` as StringKey)}
                </button>
              ))}
            </p>
          ))}
        </>);
      }
      case 'characters': return (<>
        <button onClick={() => setShowDirectory(true)}>{t(lang, 'characters')}</button>
        <button onClick={() => setShowFinder(true)}>{t(lang, 'finder.title')}</button>
        <button onClick={() => setShowSaveLoad(true)}>{t(lang, 'save.title')}</button>
        <button onClick={() => { setPlaying(false); setShowTitle(true); }}>
          {t(lang, 'title.returnToTitle')}</button>
        <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => {
          setMuted((m) => { setAudioMuted(!m); return !m; });
        }}><MedievalIcon name={muted ? 'mute' : 'sound'} size={16} /></button>
        {rulerCharacter && <p>{lang === 'ar' ? rulerCharacter.name.ar : rulerCharacter.name.en}</p>}
        {rulerCharacter && (() => {
          const household = state.households?.[rulerCharacter.id] ??
            { wifeIds: rulerCharacter.spouseIds, concubineIds: [], ummWaladIds: [] };
          const nameOf = (id: string) => {
            const c = state.characters[id];
            return c ? (lang === 'ar' ? c.name.ar : c.name.en) : id;
          };
          const childrenOf = (motherId: string) => Object.values(state.characters)
            .filter((c) => c.motherId === motherId).length;
          return (<>
            <h3>{t(lang, 'household.title')}</h3>
            <p><strong>{t(lang, 'household.wives')} ({household.wifeIds.length} / 4)</strong></p>
            {household.wifeIds.map((id) => (
              <p key={id}>
                <button onClick={() => setDossierId(id)}>{nameOf(id)}</button>
                {' '}<span className="relBadge">{t(lang, 'household.wife')}</span>
                {' '}{childrenOf(id)}
                <button onClick={() => dispatch({ type: 'divorceWife', characterId: id })}>
                  {t(lang, 'household.divorce')}</button>
              </p>
            ))}
            <p><strong>{t(lang, 'household.concubines')} ({household.concubineIds.length})</strong></p>
            {household.concubineIds.map((id) => (
              <p key={id}>
                <button onClick={() => setDossierId(id)}>{nameOf(id)}</button>
                {' '}<span className="relBadge">{t(lang,
                  household.ummWaladIds.includes(id)
                    ? 'household.ummWalad' : 'household.concubine')}</span>
                {' '}{childrenOf(id)}
                {household.wifeIds.length < 4 && (
                  <button onClick={() => dispatch({ type: 'manumitMarry', characterId: id })}>
                    {t(lang, 'household.manumit')}</button>
                )}
                <button onClick={() => dispatch({ type: 'dismissConcubine', characterId: id })}>
                  {t(lang, 'household.dismiss')}</button>
              </p>
            ))}
            <p><strong>{t(lang, 'household.children')}</strong></p>
            {Object.values(state.characters)
              .filter((c) => c.alive && c.fatherId === rulerCharacter.id)
              .map((child) => (
                <p key={child.id}>
                  {lang === 'ar' ? child.name.ar : child.name.en}
                  {child.motherId ? ` · ${nameOf(child.motherId)}` : ''}
                </p>
              ))}
          </>);
        })()}
        <h3>{t(lang, 'court.title')}</h3>
        <p>
          <button onClick={() => dispatch({ type: 'summonChampions' })}>
            {t(lang, 'court.summon')}</button>
          <button onClick={() => dispatch({ type: 'inviteLearned' })}>
            {t(lang, 'court.invite')}</button>
          {[0, 1, 2].map((tier) => (
            <button key={tier}
              className={(state.hospitality?.[state.playerFaction] ?? 0) === tier ? 'active' : ''}
              onClick={() => dispatch({ type: 'setHospitality', tier: tier as 0 | 1 | 2 })}>
              {t(lang, 'court.hospitality')} {tier}</button>
          ))}
        </p>
        {COURT_POSITIONS.map((position) => {
          const holderId = state.courtPositions?.[state.playerFaction]?.[position.id];
          const holder = holderId ? state.characters[holderId] : undefined;
          const best = Object.values(state.characters)
            .filter((c) => c.alive && c.factionId === state.playerFaction &&
              c.role !== 'ruler' && eligibleForOffice(state, c.id))
            .sort((a, b) => aptitude(state, position.id, b.id) -
              aptitude(state, position.id, a.id))[0];
          return (
            <p key={position.id} className="budgetRow">
              <span>{t(lang, `court.${position.id}` as StringKey)}</span>
              <span>
                {holder ? `${lang === 'ar' ? holder.name.ar : holder.name.en} · ${aptitudeTier(aptitude(state, position.id, holder.id))} ${aptitude(state, position.id, holder.id)}`
                  : t(lang, 'court.vacant')}
                {' · '}{position.salary}/mo
                {best && best.id !== holderId && (
                  <button onClick={() => dispatch({
                    type: 'appointCourtPosition', position: position.id,
                    characterId: best.id })}>
                    {t(lang, 'court.appoint')}: {lang === 'ar' ? best.name.ar : best.name.en}
                    {' '}({aptitude(state, position.id, best.id)})</button>
                )}
              </span>
            </p>
          );
        })}
        <h3>{t(lang, 'wanderers.title')}</h3>
        {(state.wanderers ?? []).map((wanderer) => {
          const c = state.characters[wanderer.characterId];
          if (!c) return null;
          return (
            <p key={wanderer.characterId}>
              <button onClick={() => setDossierId(c.id)}>
                {lang === 'ar' ? c.name.ar : c.name.en}</button>
              {' '}<span className="relBadge">
                {t(lang, `archetype.${wanderer.archetype}` as StringKey)}</span>
              {' '}{factionName(lang, wanderer.courtFaction)}
              <button onClick={() => dispatch({ type: 'hireWanderer', characterId: c.id })}>
                {t(lang, 'wanderers.hire')} (100)</button>
            </p>
          );
        })}
      </>);
      case 'decisions': return (<>
        <ActivitiesPanel state={state} lang={lang} dispatch={dispatch} />
        {LIFESTYLES.map((lifestyle) => (
          <p key={lifestyle}>
            <button className={state.lifestyle === lifestyle ? 'active' : ''}
              onClick={() => dispatch({ type: 'setLifestyle', lifestyle })}>
              {t(lang, `lifestyle.${lifestyle}` as StringKey)}
            </button> {t(lang, 'lifestyle.tier')} {state.perks[lifestyle]}/3
          </p>
        ))}
        <p>{t(lang, 'lifestyle.focus')}: {state.focusPoints}
          <button onClick={() => dispatch({ type: 'unlockPerk' })}>{t(lang, 'lifestyle.unlock')}</button></p>
        {MAJOR_DECISIONS.map((decision) => (
          <p key={decision.id}>{t(lang, decision.labelKey as StringKey)} ({decision.goldCost})
            <button disabled={!decision.available(state)}
              onClick={() => dispatch({ type: 'enactDecision', decisionId: decision.id })}>
              {t(lang, 'decision.enact')}
            </button></p>
        ))}
      </>);
    }
  };

  return (
    <div className="app" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {!showTitle && (<header className="menuBar">
        <button className="menuBtn" aria-label={t(lang, 'newGame')}
          onClick={() => { playClick(); setShowScenario((v) => !v); }}><MedievalIcon name="menu" size={17} /></button>
        <span className="menuTitle">{t(lang, 'title')}</span>
        <button className="langBtn" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}>{t(lang, 'language')}</button>
        <button onClick={() => setShowDirectory(true)}>{t(lang, 'characters')}</button>
        <button onClick={() => setShowFinder(true)}>{t(lang, 'finder.title')}</button>
        <button onClick={() => setShowSaveLoad(true)}>{t(lang, 'save.title')}</button>
        <button onClick={() => { setPlaying(false); setShowTitle(true); }}>
          {t(lang, 'title.returnToTitle')}</button>
        <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => {
          setMuted((m) => { setAudioMuted(!m); return !m; });
        }}><MedievalIcon name={muted ? 'mute' : 'sound'} size={16} /></button>
      </header>)}

      <main>
        <aside className={`panel scenarioDrawer ${showScenario ? 'open' : ''}`}>
          <section>
            <h2>{t(lang, 'newGame')}</h2>
            <label>{t(lang, 'bookmark')}
              <select value={bookmarkId} onChange={(e) => {
                setBookmarkId(e.target.value);
                setPreviewFaction(null);
                const b = BOOKMARKS.find((x) => x.id === e.target.value)!;
                if (!b.playable.includes(player)) setPlayer(b.playable[0]!);
              }}>
                {BOOKMARKS.map((b) => <option key={b.id} value={b.id}>{lang === 'ar' ? b.nameAr : b.nameEn}</option>)}
              </select>
            </label>
            <p className="desc">{lang === 'ar' ? bookmark.descAr : bookmark.descEn}</p>
            <label>{t(lang, 'playAs')}
              <select value={player} onChange={(e) => { setPlayer(e.target.value); setPreviewFaction(e.target.value); }}>
                {playableOptions.map((id) => <option key={id} value={id}>{factionName(lang, id)}</option>)}
              </select>
            </label>
            <div className="inspectFactions">
              <span>{t(lang, 'inspectFactions')}</span>
              <div className="factionGrid">
                {bookmarkFactions.map((f) => (
                  <button key={f.id} type="button"
                    className={previewFaction === f.id ? 'active' : ''}
                    onClick={() => {
                      setPreviewFaction(f.id);
                      setSelected(f.capital);
                      if (f.playable) setPlayer(f.id);
                    }}>
                    <span className="swatch" style={{ background: f.color }} />
                    {factionName(lang, f.id)}
                    {!f.playable && <em className="aiBadge">{t(lang, 'aiOnly')}</em>}
                  </button>
                ))}
              </div>
              {previewIsAiOnly && previewFaction && (
                <p className="desc">{factionName(lang, previewFaction)} — {t(lang, 'aiOnly')}</p>
              )}
            </div>
            <label>{t(lang, 'seed')}<input value={seed} onChange={(e) => setSeed(e.target.value)} /></label>
            <button className="primary" disabled={previewIsAiOnly} onClick={() => {
              setState(createGame(bookmarkId, player, seed));
              setSelected(FACTION_BY_ID.get(player)?.capital ?? null);
              setPlaying(false);
              setShowScenario(false);
            }}>{t(lang, 'start')}</button>
          </section>

          <section>
            <h2>{t(lang, 'court')}</h2>
            {(() => {
              const dynasty = state.dynasties[state.playerFaction]!;
              const ruler = dynasty.ruler;
              return (
                <div className="rulerBox">
                  <div className="rulerName">
                    {lang === 'ar' ? ruler.nameAr : ruler.nameEn}
                    <span> · {lang === 'ar' ? ruler.titleAr : ruler.titleEn} · {t(lang, 'age', { age: rulerAge(ruler, state.yearCE) })}</span>
                    {dynasty.regencyUntilTick > state.tick && <em className="aiBadge">{t(lang, 'regency')}</em>}
                  </div>
                  <p className="desc">
                    {t(lang, 'dynasty')}: {lang === 'ar' ? ruler.dynastyNameAr : ruler.dynastyId} · {t(lang, 'succession')}: {t(lang, `succession.${dynasty.successionType}` as StringKey)}
                  </p>
                  <div className="traitRow">
                    {ruler.traits.map((trait) => (
                      <span key={trait} className="traitChip" title={t(lang, `trait.${trait}` as StringKey)}>
                        {t(lang, `trait.${trait}` as StringKey)}
                      </span>
                    ))}
                  </div>
                  <div className="courtRow">
                    <span>{t(lang, 'legitimacy')}</span>
                    <div className="bar"><div style={{ width: `${ruler.legitimacy}%` }} className={ruler.legitimacy < 25 ? 'danger' : ''} /></div>
                    <b>{Math.round(ruler.legitimacy)}</b>
                  </div>
                  {state.bookmarkId === '366ah' && state.playerFaction === 'caliphate366' && (
                    <div className="courtRow">
                      <span>{t(lang, 'regencyControl')}</span>
                      <div className="bar"><div style={{ width: `${state.regencyControl}%` }} className={state.regencyControl < 30 ? 'danger' : ''} /></div>
                      <b>{Math.round(state.regencyControl)}</b>
                    </div>
                  )}
                  <p className="desc">
                    {t(lang, 'heir')}: {dynasty.heir
                      ? `${lang === 'ar' ? dynasty.heir.nameAr : dynasty.heir.nameEn} · ${t(lang, 'age', { age: state.yearCE - dynasty.heir.birthYear })}`
                      : t(lang, 'noHeir')}
                  </p>
                </div>
              );
            })()}
            {COURT_FACTIONS.map((court) => (
              <div key={court} className="courtRow">
                <span>{courtLabel(court)}</span>
                <div className="bar"><div style={{ width: `${me.court[court]}%` }} className={me.court[court] < 25 ? 'danger' : ''} /></div>
                <b>{Math.round(me.court[court])}</b>
                <button disabled={me.treasury < 40} onClick={() => dispatch({ type: 'appease', faction: state.playerFaction, court })}>
                  {t(lang, 'appease')}
                </button>
              </div>
            ))}
            {state.bookmarkId === '138ah' && <p className="desc">{t(lang, 'polarizationWarning')}</p>}
            <p className="desc">{t(lang, 'guardLevel', { level: me.guard })}</p>
            <button disabled={me.guard >= 3 || me.treasury < 150}
              onClick={() => dispatch({ type: 'recruitGuard', faction: state.playerFaction })}>
              {t(lang, 'recruitGuard')}
            </button>
            <div className="taxRow">
              <span>{t(lang, 'taxRate')}</span>
              {(['low', 'normal', 'high'] as const).map((label, i) => (
                <button key={label} className={me.taxRate === i ? 'active' : ''}
                  onClick={() => dispatch({ type: 'setTax', faction: state.playerFaction, taxRate: i as 0 | 1 | 2 })}>
                  {t(lang, label)}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h2>{t(lang, 'diplomacy')}</h2>
            {neighbours.map((n) => {
              const trib = tributeBetween(state, state.playerFaction, n);
              return (
                <div key={n} className="diploRow">
                  <span className="swatch" style={{ background: FACTION_BY_ID.get(n)?.color }} />
                  <span className="diploName">{factionName(lang, n)}</span>
                  {trib && <em>{t(lang, 'tribute')} {trib.amount}{t(lang, 'perMonth')}</em>}
                  {inLeague(state, state.playerFaction, n) && <em>{t(lang, 'league')}</em>}
                  {!trib && hasTruce(state, state.playerFaction, n) && <em>{t(lang, 'truceUntil')}</em>}
                  <button disabled={!!trib} onClick={() => dispatch({ type: 'offerParias', from: state.playerFaction, to: n })}>
                    {t(lang, 'offerParias', { faction: factionName(lang, n), amount: pariasAmount(state, state.playerFaction, n) })}
                  </button>
                  <button disabled={inLeague(state, state.playerFaction, n)}
                    onClick={() => dispatch({ type: 'formLeague', from: state.playerFaction, to: n })}>
                    {t(lang, 'formLeague', { faction: factionName(lang, n) })}
                  </button>
                  {state.dynasties[state.playerFaction]!.successionType !== 'hereditary' ||
                    FACTION_BY_ID.get(n)?.polityGroup === 'christian_kingdom'
                    ? null
                    : activeMarriage(state.marriages, state.playerFaction, n, state.tick)
                    ? <em>{t(lang, 'married')}</em>
                    : <button disabled={factionMarried(state.marriages, state.playerFaction, state.tick) || factionMarried(state.marriages, n, state.tick)}
                        onClick={() => dispatch({ type: 'royalMarriage', from: state.playerFaction, to: n })}>
                        {t(lang, 'royalMarriage', { faction: factionName(lang, n) })}
                      </button>}
                </div>
              );
            })}
            {caliphateEligible(state) && (
              <div className="almoravidBox">
                <button className="primary" onClick={() => dispatch({ type: 'proclaimCaliphate' })}>
                  {t(lang, 'proclaimCaliphate')}
                </button>
              </div>
            )}
            {bookmark.almoravidDecision && state.playerFaction !== 'almoravids' && (
              <div className="almoravidBox">
                {state.almoravid
                  ? <p>{t(lang, 'almoravidsCalled')}</p>
                  : <>
                      <p>{t(lang, 'almoravidWarn')}</p>
                      <button className="primary" onClick={() => dispatch({ type: 'callAlmoravids', faction: state.playerFaction })}>
                        {t(lang, 'callAlmoravids')}
                      </button>
                    </>}
              </div>
            )}
          </section>

          <section>
            <h2>{t(lang, 'mercenaries')}</h2>
            {state.mercenaries.filter((m) => m.employer === state.playerFaction).length === 0 && <p className="desc">{t(lang, 'noMercs')}</p>}
            {state.mercenaries.filter((m) => m.employer === state.playerFaction).map((m) => (
              <p key={m.id}>{t(lang, 'mercCompany', { captain: m.captain, strength: m.strength, wage: m.wage })}</p>
            ))}
            <button disabled={me.treasury < 120} onClick={() => dispatch({ type: 'hireMercenaries', faction: state.playerFaction })}>
              {t(lang, 'hireMercs')}
            </button>
          </section>
        </aside>

        <div className="mapStage">
          <MapCanvas state={state} lang={lang} selected={selected}
            onSelect={(id) => { setSelected(id); if (id) { playClick(); setProvinceOpen(true); } }} mode={mapMode} />
          {!showTitle && (<HudLayout lang={lang}
            ruler={rulerCharacter}
            rulerAge={rulerAge(playerDynasty.ruler, state.yearCE)}
            rulerRank={state.flags.includes('caliphate_proclaimed') || state.bookmarkId === '366ah' ? 'caliph' : 'ruler'}
            spouse={spouseCharacter} heir={heirCharacter}
            stress={state.stress}
            resources={hudResources} alerts={hudAlerts}
            dateAH={formatHijri(currentHijriDate(state), lang)}
            dateCE={formatGregorian({ year: state.yearCE, month: state.monthCE, day: state.dayCE }, lang)}
            playing={playing} speed={speed} mapMode={mapMode}
            drawerContent={drawerContent}
            onTogglePlay={() => setPlaying((p) => !p)}
            onStep={() => dispatch({ type: 'stepDay' })}
            onSpeed={setSpeed} onMapMode={setMapMode}
            onOpenCharacters={() => rulerCharacter && setDossierId(rulerCharacter.id)} />)}
        </div>

        <aside className={`panel provinceDrawer ${provinceOpen ? 'open' : ''}`}>
          <section>
            <h2>{t(lang, 'province')} <button className="drawerClose" onClick={() => setProvinceOpen(false)}>×</button></h2>
            {selSeed && selState ? (
              <dl className="inspect">
                <TerrainVignette terrain={selSeed.terrain} />
                <dt>{provinceName(lang, selSeed.id)}</dt>
                <dd className="inspectOwner">
                  <span className="swatch" style={{ background: FACTION_BY_ID.get(selState.owner)?.color }} />
                  {factionName(lang, selState.owner)}
                  {state.dynasties[selState.owner] && (
                    <em> · {lang === 'ar'
                      ? state.dynasties[selState.owner]!.ruler.nameAr
                      : state.dynasties[selState.owner]!.ruler.nameEn}</em>
                  )}
                </dd>
                <dd className="statRow" title={t(lang, 'terrain')}>
                  <MedievalIcon name="astrolabe" size={15} /> {t(lang, selSeed.terrain)}
                </dd>
                <dd className="statRow" title={t(lang, 'fortification')}>
                  <MedievalIcon name="citadel" size={15} /> {selSeed.fortification}/10
                  <span className="statBar"><span style={{ width: `${selSeed.fortification * 10}%` }} /></span>
                </dd>
                <dd className="statRow" title={t(lang, 'garrison')}>
                  <MedievalIcon name="scimitars" size={15} /> {Math.round(selState.garrison)}
                </dd>
                <dd className="statRow" title={t(lang, 'foodStores')}>
                  <MedievalIcon name="hourglass" size={15} /> {Math.round(selState.food)}
                </dd>
                <dd className="statRow" title={t(lang, 'wealth')}>
                  <MedievalIcon name="dinar" size={15} /> {selSeed.wealth}
                </dd>
                {state.provincePop?.[selSeed.id] && (
                  <dd className="popStrip">
                    <strong>{t(lang, 'pop.title')}</strong><br />
                    {t(lang, 'pop.rural')}: {state.provincePop[selSeed.id]!.rural.toLocaleString()}
                    {' · '}{t(lang, 'pop.urban')}: {state.provincePop[selSeed.id]!.urban.toLocaleString()}
                    <br />{t(lang, 'pop.total')}: {(state.provincePop[selSeed.id]!.rural +
                      state.provincePop[selSeed.id]!.urban).toLocaleString()}
                    {' · '}{t(lang, 'pop.trend')}: {state.provincePop[selSeed.id]!.trend > 0 ? '+' : ''}
                    {state.provincePop[selSeed.id]!.trend}
                  </dd>
                )}
                <dd className="governorCard">
                  <strong>{t(lang, 'governor.title')}</strong><br />
                  {(() => {
                    const gid = state.governors?.[selSeed.id];
                    const governor = gid ? state.characters[gid] : undefined;
                    return governor ? (
                      <span>
                        <button onClick={() => setDossierId(governor.id)}>
                          {lang === 'ar' ? governor.name.ar : governor.name.en}
                        </button>
                        {' '}{t(lang, 'statecraft')} {governor.statecraft}
                        {' · '}{t(lang, 'governor.efficiency')}{' '}
                        {remittanceEfficiency(state, selSeed.id).toFixed(2)}x
                      </span>
                    ) : FACTION_BY_ID.get(selState.owner)?.capital === selSeed.id
                      ? <span>{lang === 'ar'
                          ? state.dynasties[selState.owner]?.ruler.nameAr
                          : state.dynasties[selState.owner]?.ruler.nameEn} · 1.00x</span>
                      : <span>{t(lang, 'governor.none')}</span>;
                  })()}
                  {selState.owner === state.playerFaction && (
                    <span>
                      <button onClick={() => setGovernorPicker(selSeed.id)}>
                        {t(lang, 'governor.appoint')}</button>
                      {state.governors?.[selSeed.id] && (
                        <button onClick={() => dispatch({
                          type: 'dismissGovernor', provinceId: selSeed.id })}>
                          {t(lang, 'governor.dismiss')}</button>
                      )}
                    </span>
                  )}
                </dd>
                <dd className="agriCard">
                  <strong>{t(lang, `produce.${produceOf(selSeed.id)}` as StringKey)}</strong>
                  {' · '}{t(lang, `weather.${state.weather?.[zoneOf(selSeed.id)] ?? 'normal'}` as StringKey)}
                  {selState.owner === state.playerFaction && (
                    <span>
                      {(['irrigation', 'noria', 'funduq', 'granary', 'fortification'] as const).map((work) => {
                        const tier = state.provinceUpgrades?.[selSeed.id]?.[work] ?? 0;
                        return (
                          <button key={work} disabled={tier >= 3}
                            onClick={() => dispatch({
                              type: 'buildWork', provinceId: selSeed.id, work })}>
                            {t(lang, `work.${work}` as StringKey)} {tier}/3
                            {' '}({workCost(state, state.playerFaction, work)})
                          </button>
                        );
                      })}
                    </span>
                  )}
                </dd>
                <dd className="settlements">
                  <strong>{t(lang, 'holdings.title')}</strong>
                  {Object.values(state.holdings ?? {})
                    .filter((h) => h.provinceId === selSeed.id)
                    .map((holding) => {
                      const seed = HOLDING_BY_ID.get(holding.id);
                      return (
                        <p key={holding.id}>
                          {lang === 'ar' ? seed?.nameAr : seed?.nameEn}
                          {' · '}{t(lang, `holding.${holding.type}` as StringKey)}
                          {' · '}{factionName(lang, holding.ownerId)}
                          {holding.ownerId !== selState.owner && (
                            <span className="relBadge">{t(lang, 'holding.foreign')}</span>
                          )}
                          {' · '}{holding.fortification}/10 · {holding.garrison}
                          {state.castellans?.[holding.id] && (
                            <span> · {t(lang, 'castellan.title')}: {' '}
                              <button onClick={() => setDossierId(state.castellans![holding.id]!)}>
                                {(() => { const c = state.characters[state.castellans![holding.id]!];
                                  return c ? (lang === 'ar' ? c.name.ar : c.name.en) : ''; })()}
                              </button>
                            </span>
                          )}
                          {' · '}{holding.occupiedBy
                            ? t(lang, 'holding.occupied') : t(lang, 'holding.secure')}
                        </p>
                      );
                    })}
                </dd>
                {selArmies.map((a) => (
                  <dd key={a.id}>
                    {t(lang, 'armies')}: {factionName(lang, a.faction)} · {t(lang, 'strength')} {a.strength} ·{' '}
                    {t(lang, 'supply')}: {isSupplied(state, a) ? t(lang, 'supplied') : t(lang, 'cutOff')}
                    {a.besieging ? ` · ${t(lang, 'besieging')}` : ''}
                  </dd>
                ))}
                <dd className="edges">
                  {(ADJACENCY[selSeed.id] ?? []).map((e) => (
                    <button key={e.to} onClick={() => {
                        setSelected(e.to);
                        window.dispatchEvent(new CustomEvent('muluk:flyTo', { detail: e.to }));
                      }}>
                      {provinceName(lang, e.to)} ({t(lang, e.kind)})
                    </button>
                  ))}
                </dd>
              </dl>
            ) : <p className="desc">{t(lang, 'selectProvince')}</p>}
            {selected && selState && saifaAvailable(state) &&
              FACTION_BY_ID.get(selState.owner)?.polityGroup === 'christian_kingdom' && (
              <button className="primary" onClick={() => dispatch({ type: 'launchSaifa', target: selected })}>
                {t(lang, 'launchSaifa')}
              </button>
            )}
            {marchable && selected && (
              <button className="primary" onClick={() => dispatch({ type: 'marchArmy', armyId: marchable.id, target: selected })}>
                {t(lang, 'moveArmyHere')} ({marchable.strength})
              </button>
            )}
            {selected && selState?.owner === state.playerFaction && (
              <p>
                {(['irrigation', 'fortification', 'granary'] as const).map((kind) => (
                  <button key={kind} disabled={me.treasury < 220}
                    onClick={() => dispatch({ type: 'investProvince', province: selected, kind })}>
                    {t(lang, `invest.${kind}` as StringKey)}
                  </button>
                ))}
              </p>
            )}
            {selected && selState && selState.sulhUntilTick > state.tick && (
              <p className="desc">{t(lang, 'sulhActive')}</p>
            )}
            {selected && (() => {
              const besieger = state.armies.find((a) => a.faction === state.playerFaction && a.besieging === selected);
              return besieger ? (
                <>
                  <button className="primary" onClick={() => dispatch({ type: 'offerSulh', armyId: besieger.id })}>
                    {t(lang, 'offerSulh')}
                  </button>
                  {state.bookmarkId === '300ah' && state.playerFaction === 'emirate300' && (
                    <button className="primary" onClick={() => dispatch({ type: 'offerTaa', armyId: besieger.id })}>
                      {t(lang, 'offerTaa')}
                    </button>
                  )}
                </>
              ) : null;
            })()}
          </section>
        </aside>
      </main>
        {showTitle && (
          <TitleScreen lang={lang} muted={muted} autosaveLabel={autosaveLabel}
            onToggleLang={() => setLang(lang === 'en' ? 'ar' : 'en')}
            onToggleMute={() => setMuted((m) => { setAudioMuted(!m); return !m; })}
            onContinue={() => {
              try {
                const raw = localStorage.getItem(AUTOSAVE_KEY);
                const result = raw ? importSave(raw) : null;
                if (result?.ok) {
                  setState(result.envelope.state);
                  setBookmarkId(result.envelope.bookmarkId);
                  setPlayer(result.envelope.state.playerFaction);
                  setSeed(result.envelope.seed);
                }
              } catch { /* ignore */ }
              setShowTitle(false);
            }}
            onLoadSave={() => setShowSaveLoad(true)}
            onPreview={(bm, faction) => {
              setBookmarkId(bm); setPlayer(faction);
              setState(createGame(bm, faction, seed));
            }}
            onBegin={(bm, faction, newSeed) => {
              setBookmarkId(bm); setPlayer(faction); setSeed(newSeed);
              setState(createGame(bm, faction, newSeed));
              setFreeplay(false); setEndgameDismissed(false);
              setShowTitle(false); setPlaying(false);
            }} />
        )}
        {verdict && (
          <EndgameModal lang={lang} state={state} verdict={verdict}
            onFreeplay={() => { setFreeplay(true); setEndgameDismissed(true); }}
            onExport={() => setShowSaveLoad(true)}
            onReturnTitle={() => { setEndgameDismissed(true); setShowTitle(true); }} />
        )}
      {showDirectory && (
        <CharacterDirectory state={state} lang={lang} hijriYear={hijri.year}
          onClose={() => setShowDirectory(false)}
          onAssign={(characterId, armyId) => dispatch({ type: 'assignCommander', characterId, armyId })}
          onAppoint={(characterId, office) => dispatch({ type: 'appointScholar', characterId, office })}
          onInvite={(characterId) => dispatch({ type: 'inviteScholar', characterId })}
          onSelect={(characterId) => { setShowDirectory(false); setDossierId(characterId); }} />
      )}
      {showSaveLoad && (
        <SaveLoadModal lang={lang} state={state} seed={seed}
          onClose={() => setShowSaveLoad(false)}
          onLoad={(envelope) => {
            setState(envelope.state);
            setBookmarkId(envelope.bookmarkId);
            setPlayer(envelope.state.playerFaction);
            setSeed(envelope.seed);
            setSelected(FACTION_BY_ID.get(envelope.state.playerFaction)?.capital ?? null);
            setPlaying(false);
          }} />
      )}
      {state.pendingMentalBreak && (
        <div className="eventOverlay" role="dialog" aria-modal="true">
          <div className="eventModal">
            <h2>{t(lang, 'stress.break')} — {Math.round(state.stress)}/300</h2>
            <div className="eventChoices">
              {(['stress.retreat', 'stress.crackdown', 'stress.coping'] as StringKey[]).map((key, i) => (
                <button key={key} className="eventChoice"
                  onClick={() => dispatch({ type: 'mentalBreakChoice', choice: i as 0 | 1 | 2 })}>
                  <span>{t(lang, key)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {state.lastBattle && !state.pendingEvent && (
        <div className="battleReport" onClick={() =>
            window.dispatchEvent(new CustomEvent('muluk:flyTo',
              { detail: state.lastBattle!.provinceId }))}>
          <strong>{t(lang, 'battle.report')}: {provinceName(lang, state.lastBattle.provinceId)} — {state.lastBattle.attackerWon ? t(lang, 'battle.won') : t(lang, 'battle.lost')}</strong>
          <span>{t(lang, 'battle.attacker')} {factionName(lang, state.lastBattle.attackerFaction)} {state.lastBattle.attackerStrength} · {t(lang, 'battle.casualties')} {state.lastBattle.attackerCasualties}</span>
          <span>{t(lang, 'battle.defender')} {factionName(lang, state.lastBattle.defenderFaction)} {state.lastBattle.defenderStrength} · {t(lang, 'battle.casualties')} {state.lastBattle.defenderCasualties}</span>
          <span>{t(lang, 'battle.counter')}: {Math.round(state.lastBattle.counterEfficiency * 100)}%</span>
          {state.lastBattle.champions.filter((c) => c.outcome !== 'unharmed').map((c) => (
            <span key={c.characterId}>{lang === 'ar' ? state.characters[c.characterId]?.name.ar : state.characters[c.characterId]?.name.en}: {c.outcome}</span>
          ))}
        </div>
      )}
      {dossierId && state.characters[dossierId] && (
        <CharacterActionPanel state={state} lang={lang} characterId={dossierId}
          onClose={() => setDossierId(null)} dispatch={dispatch} />
      )}
      {state.pendingProposal && !showTitle && (
        <div className="eventOverlay" role="dialog" aria-modal="true">
          <div className="eventModal">
            <h2>{t(lang, `proposal.${state.pendingProposal.kind}` as StringKey)}</h2>
            <p>{factionName(lang, state.pendingProposal.fromFaction)}
              {state.pendingProposal.gold ? ` — ${state.pendingProposal.gold}` : ''}</p>
            <div className="eventChoices">
              <button className="eventChoice"
                onClick={() => dispatch({ type: 'proposalResponse', accept: true })}>
                <span>{t(lang, 'proposal.accept')}</span></button>
              <button className="eventChoice"
                onClick={() => dispatch({ type: 'proposalResponse', accept: false })}>
                <span>{t(lang, 'proposal.refuse')}</span></button>
            </div>
          </div>
        </div>
      )}
      {state.pendingEducation && !showTitle && (() => {
        const age = state.pendingEducation.age;
        const base = `education.dilemma${age}` as StringKey;
        return (
          <div className="eventOverlay" role="dialog" aria-modal="true">
            <div className="eventModal">
              <h2>{t(lang, 'education.title')}</h2>
              <p>{t(lang, base)}</p>
              <div className="eventChoices">
                {([0, 1] as const).map((choice) => (
                  <button key={choice} className="eventChoice"
                    onClick={() => dispatch({ type: 'educationChoice', choice })}>
                    <span>{t(lang, `education.dilemma${age}.c${choice}` as StringKey)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
      {state.pendingPlotDiscovery && !showTitle && (
        <div className="eventOverlay" role="dialog" aria-modal="true">
          <div className="eventModal">
            <h2>{t(lang, 'plot.title')}</h2>
            <p>{t(lang, 'plot.body')}</p>
            <div className="eventChoices">
              {(['imprison', 'expose', 'guard'] as const).map((action) => (
                <button key={action} className="eventChoice"
                  onClick={() => dispatch({ type: 'plotResponse', action })}>
                  <span>{t(lang, `plot.${action}` as StringKey)}</span></button>
              ))}
            </div>
          </div>
        </div>
      )}
      {state.pendingBlackmail && !showTitle && (
        <div className="eventOverlay" role="dialog" aria-modal="true">
          <div className="eventModal">
            <h2>{t(lang, 'blackmail.title')}</h2>
            <p>{t(lang, 'blackmail.body')}</p>
            <div className="eventChoices">
              {(['yield', 'pay', 'refuse'] as const).map((action) => (
                <button key={action} className="eventChoice"
                  onClick={() => dispatch({ type: 'blackmailResponse', action })}>
                  <span>{t(lang, `blackmail.${action}` as StringKey)}</span></button>
              ))}
            </div>
          </div>
        </div>
      )}
      {state.pendingSecretDiscovery && !showTitle && (
        <div className="eventOverlay" role="dialog" aria-modal="true">
          <div className="eventModal">
            <h2>{t(lang, 'secretDiscovery.title')}</h2>
            <p>{t(lang, 'secretDiscovery.body')}</p>
            <div className="eventChoices">
              <button className="eventChoice"
                onClick={() => dispatch({ type: 'dismissSecretDiscovery' })}>
                <span>{t(lang, 'secretDiscovery.dismiss')}</span></button>
            </div>
          </div>
        </div>
      )}
      {state.activeActivity && !showTitle && (
        <div className="activityBadge">
          {t(lang, `activity.${state.activeActivity.type}` as StringKey)}
          {' — '}{t(lang, 'activity.day')} {state.activeActivity.day}/{state.activeActivity.totalDays}
        </div>
      )}
      {state.pendingInvitation && !showTitle && (
        <div className="eventOverlay" role="dialog" aria-modal="true">
          <div className="eventModal">
            <h2>{t(lang, 'invitation.title')}</h2>
            <p>{factionName(lang, state.pendingInvitation.fromFaction)} — {t(lang, 'invitation.body')}</p>
            <div className="eventChoices">
              <button className="eventChoice"
                onClick={() => dispatch({ type: 'invitationResponse', accept: true })}>
                <span>{t(lang, 'invitation.attend')}</span></button>
              <button className="eventChoice"
                onClick={() => dispatch({ type: 'invitationResponse', accept: false })}>
                <span>{t(lang, 'invitation.decline')}</span></button>
            </div>
          </div>
        </div>
      )}
      {state.pendingActivityStage && state.activeActivity && !showTitle && (() => {
        const act = state.activeActivity;
        const stage = state.pendingActivityStage.stage;
        const ambush = state.pendingActivityStage.variant === 99;
        const base = ambush ? 'activity.stage.hunt.ambush'
          : `activity.stage.${act.type}.${stage}`;
        const guest = act.targetId ? state.characters[act.targetId] : undefined;
        return (
          <div className="eventOverlay" role="dialog" aria-modal="true">
            <div className="eventModal">
              <h2>{t(lang, `activity.${act.type}` as StringKey)}</h2>
              {rulerCharacter && guest && (
                <p>{lang === 'ar' ? rulerCharacter.name.ar : rulerCharacter.name.en}
                  {' · '}{lang === 'ar' ? guest.name.ar : guest.name.en}</p>
              )}
              <p>{t(lang, base as StringKey)}</p>
              <div className="eventChoices">
                {([0, 1] as const).map((choice) => (
                  <button key={choice} className="eventChoice"
                    onClick={() => dispatch({ type: 'activityChoice', choice })}>
                    <span>{t(lang, `${base}.c${choice}` as StringKey)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
      {governorPicker && (
        <div className="eventOverlay" role="dialog" aria-modal="true">
          <div className="eventModal">
            <h2>{t(lang, 'governor.candidates')} — {provinceName(lang, governorPicker)}</h2>
            <div className="eventChoices">
              {Object.values(state.characters)
                .filter((c) => c.alive && c.factionId === state.playerFaction &&
                  c.role !== 'ruler')
                .sort((a, b) => b.statecraft - a.statecraft)
                .slice(0, 10)
                .map((candidate) => (
                  <button key={candidate.id} className="eventChoice"
                    onClick={() => {
                      dispatch({ type: 'appointGovernor',
                        provinceId: governorPicker, characterId: candidate.id });
                      setGovernorPicker(null);
                    }}>
                    <span>{lang === 'ar' ? candidate.name.ar : candidate.name.en}
                      {' · '}{t(lang, 'statecraft')} {candidate.statecraft}
                      {' · '}{t(lang, 'charLoyalty')} {candidate.loyalty}</span>
                  </button>
                ))}
              <button className="eventChoice" onClick={() => setGovernorPicker(null)}>
                <span>{t(lang, 'proposal.refuse')}</span></button>
            </div>
          </div>
        </div>
      )}
      {state.pendingFamine && !showTitle && (
        <div className="eventOverlay" role="dialog" aria-modal="true">
          <div className="eventModal">
            <h2>{t(lang, 'famine.title')}</h2>
            <p>{t(lang, 'famine.body', { a: provinceName(lang, state.pendingFamine.provinceId) })}</p>
            <div className="eventChoices">
              <button className="eventChoice"
                onClick={() => dispatch({ type: 'famineChoice', choice: 0 })}>
                <span>{t(lang, 'famine.granaries')}</span></button>
              <button className="eventChoice"
                onClick={() => dispatch({ type: 'famineChoice', choice: 1 })}>
                <span>{t(lang, 'famine.kharaj')}</span></button>
            </div>
          </div>
        </div>
      )}
      {state.pendingHousehold && !showTitle && (
        <div className="eventOverlay" role="dialog" aria-modal="true">
          <div className="eventModal">
            <h2>{t(lang, 'household.dilemma')}</h2>
            <p>{t(lang, `household.${state.pendingHousehold.kind}` as StringKey)}</p>
            <div className="eventChoices">
              <button className="eventChoice"
                onClick={() => dispatch({ type: 'householdChoice', choice: 0 })}>
                <span>{t(lang, 'household.kind')}</span></button>
              <button className="eventChoice"
                onClick={() => dispatch({ type: 'householdChoice', choice: 1 })}>
                <span>{t(lang, 'household.ignore')}</span></button>
            </div>
          </div>
        </div>
      )}
      {state.pendingBirth && !showTitle && (
        <BirthModal state={state} lang={lang} dispatch={dispatch} />
      )}
      {showFinder && !showTitle && (
        <CharacterFinderModal state={state} lang={lang}
          onSelect={(id) => { setDossierId(id); setShowFinder(false); }}
          onClose={() => setShowFinder(false)} />
      )}
      {state.pendingEvent && (() => {
        const ev = HISTORICAL_EVENTS.find((e) => e.id === state.pendingEvent!.eventId);
        return ev ? (
          <EventModal event={ev} lang={lang} courtLabel={courtLabel} characters={state.characters} hijriYear={hijri.year} ruler={rulerCharacter}
            dateLabel={`${monthsAH[hijri.month - 1]} ${hijri.year} ${lang === 'ar' ? 'هـ' : 'AH'} · ${monthsCE[state.monthCE - 1]} ${state.yearCE} ${lang === 'ar' ? 'م' : 'CE'}`}
            onChoice={(choiceIndex) => dispatch({ type: 'eventChoice', choiceIndex })} />
        ) : null;
      })()}
    </div>
  );
}
