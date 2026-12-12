import { useMemo, useState } from 'react';
import type { Character, CourtOffice } from '../engine/characters';
import { getChildren } from '../engine/characters';
import type { GameState } from '../engine/types';
import { t, type Lang, type StringKey } from '../i18n/strings';
import PortraitSvg from './portraits/PortraitSvg';

type Tab = 'dynasty' | 'commanders' | 'scholars' | 'all';
const OFFICES: { id: CourtOffice; key: StringKey }[] = [
  { id: 'qadi', key: 'officeQadi' }, { id: 'vizier', key: 'officeVizier' },
  { id: 'poet', key: 'officePoet' }, { id: 'physician', key: 'officePhysician' },
];

export function CharacterDirectory({ state, lang, hijriYear, onAssign, onAppoint, onInvite, onClose, onSelect }: {
  state: GameState;
  lang: Lang;
  hijriYear: number;
  onAssign: (characterId: string, armyId: number) => void;
  onAppoint: (characterId: string, office: CourtOffice) => void;
  onInvite: (characterId: string) => void;
  onClose: () => void;
  onSelect?: (characterId: string) => void;
}) {
  const [tab, setTab] = useState<Tab>('dynasty');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const all = useMemo(() => Object.values(state.characters).filter((c) => c.alive), [state.characters]);
  const playerDynasty = all.find((c) => c.role === 'ruler' && c.factionId === state.playerFaction)?.dynastyId;
  const filtered = all.filter((c) => {
    if (tab === 'dynasty' && !(c.factionId === state.playerFaction || (playerDynasty && c.dynastyId === playerDynasty))) return false;
    if (tab === 'commanders' && c.role !== 'commander') return false;
    if (tab === 'scholars' && c.role !== 'scholar') return false;
    const q = search.trim().toLowerCase();
    return !q || c.name.en.toLowerCase().includes(q) || c.name.ar.includes(search.trim());
  }).sort((a, b) => a.birthYearHijri - b.birthYearHijri);
  const selected = selectedId ? state.characters[selectedId] : undefined;
  const playerArmies = state.armies.filter((a) => a.faction === state.playerFaction);
  const name = (c: Character) => (lang === 'ar' ? c.name.ar : c.name.en);

  const renderTree = (c: Character, depth: number): React.ReactNode => (
    <div key={c.id} style={{ marginInlineStart: depth * 18 }}>
      <button className="treeNode" onClick={() => setSelectedId(c.id)}>
        {name(c)} ({hijriYear - c.birthYearHijri})
        {c.spouseIds.map((sid) => state.characters[sid]).filter(Boolean)
          .map((sp) => ` · ${name(sp!)}`).join('')}
      </button>
      {getChildren(state.characters, c.id).filter((ch) => ch.alive).map((ch) => renderTree(ch, depth + 1))}
    </div>
  );
  const roots = all.filter((c) => playerDynasty && c.dynastyId === playerDynasty &&
    (!c.fatherId || !state.characters[c.fatherId]?.alive) &&
    (!c.motherId || !state.characters[c.motherId]?.alive) &&
    // A spouse married into the dynasty appears beside their partner, not as a second root.
    !c.spouseIds.some((sid) => state.characters[sid]?.alive &&
      state.characters[sid]?.dynastyId === playerDynasty &&
      state.characters[sid]?.gender === 'M' && c.gender === 'F'));

  return (
    <div className="eventOverlay" role="dialog" aria-modal="true">
      <div className="eventModal directoryModal">
        <h2>{t(lang, 'directory')}</h2>
        <div className="dirTabs">
          {([['dynasty', 'tabDynasty'], ['commanders', 'tabCommanders'],
             ['scholars', 'tabScholars'], ['all', 'tabAll']] as [Tab, StringKey][]).map(([id, key]) => (
            <button key={id} className={tab === id ? 'primary' : ''} onClick={() => setTab(id)}>{t(lang, key)}</button>
          ))}
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder={t(lang, 'searchCharacters')} />
          <button onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="dirBody">
          <ul className="charList">
            {filtered.map((c) => (
              <li key={c.id}>
                <button className="charRow" onClick={() => { setSelectedId(c.id); onSelect?.(c.id); }}>
                  <PortraitSvg character={c} age={Math.max(0, hijriYear - c.birthYearHijri)}
                    rank={c.role === 'ruler' ? 'ruler' : 'courtier'}
                    opinion={Math.round(c.loyalty - 50)} size={44} />
                  <b>{name(c)}</b>
                  <span>{c.title ? (lang === 'ar' ? c.title.ar : c.title.en) : c.role} · {hijriYear - c.birthYearHijri}
                    {c.isClaimant ? ` · ${t(lang, 'claimant')}` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="charDetail">
            {selected ? (
              <>
                <h3>{name(selected)}</h3>
                <p className="desc">
                  {t(lang, 'martial')} {selected.martial} · {t(lang, 'statecraft')} {selected.statecraft} ·{' '}
                  {t(lang, 'charLearning')} {selected.learning} · {t(lang, 'charLoyalty')} {selected.loyalty}
                  {selected.discipline ? ` · ${selected.discipline}` : ''}
                </p>
                <div className="traitRow">
                  {selected.traits.map((trait) => (
                    <span key={trait} className="traitChip">{t(lang, `trait.${trait}` as StringKey)}</span>
                  ))}
                </div>
                {selected.factionId === state.playerFaction && (selected.role === 'commander' || selected.martial >= 6) &&
                  playerArmies.map((army) => (
                    <button key={army.id} onClick={() => onAssign(selected.id, army.id)}>
                      {t(lang, 'assignCommander')} ({army.strength})
                    </button>
                  ))}
                {selected.role === 'scholar' && selected.factionId === state.playerFaction &&
                  OFFICES.map((office) => (
                    <button key={office.id} disabled={selected.courtOffice === office.id}
                      onClick={() => onAppoint(selected.id, office.id)}>
                      {t(lang, 'appoint')}: {t(lang, office.key)}
                    </button>
                  ))}
                {selected.role === 'scholar' && selected.factionId !== state.playerFaction && (
                  <button onClick={() => onInvite(selected.id)}>{t(lang, 'inviteScholar')}</button>
                )}
              </>
            ) : <p className="desc">{t(lang, 'searchCharacters')}</p>}
            <h3>{t(lang, 'familyTree')}</h3>
            <div className="familyTree">{roots.map((r) => renderTree(r, 0))}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
