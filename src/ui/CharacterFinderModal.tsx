/** CK3-style Character Finder: search, filters, sort, pagination. */
import { useMemo, useState } from 'react';
import type { GameState } from '../engine/types';
import { t, type Lang } from '../i18n/strings';

export type FinderScope = 'all' | 'mine' | 'wandering' | 'unmarried';
export type FinderSort = 'age' | 'martial' | 'statecraft' | 'learning';

export function filterCharacters(
  state: GameState, query: string, scope: FinderScope, sort: FinderSort,
) {
  const q = query.trim().toLowerCase();
  const wandererIds = new Set((state.wanderers ?? []).map((w) => w.characterId));
  const hijriYear = Math.round((state.yearCE - 622) * 33 / 32);
  const list = Object.values(state.characters).filter((c) => {
    if (!c.alive) return false;
    if (scope === 'mine' && c.factionId !== state.playerFaction) return false;
    if (scope === 'wandering' && !wandererIds.has(c.id)) return false;
    if (scope === 'unmarried' && c.spouseIds.length) return false;
    if (q && !c.name.en.toLowerCase().includes(q) &&
        !c.name.ar.includes(query.trim())) return false;
    return true;
  });
  const age = (id: string) => hijriYear - (state.characters[id]?.birthYearHijri ?? hijriYear);
  list.sort((a, b) => sort === 'age' ? age(b.id) - age(a.id)
    : b[sort] - a[sort] || a.id.localeCompare(b.id));
  return list;
}

export default function CharacterFinderModal({ state, lang, onSelect, onClose }: {
  state: GameState; lang: Lang;
  onSelect: (id: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<FinderScope>('all');
  const [sort, setSort] = useState<FinderSort>('martial');
  const [page, setPage] = useState(0);
  const results = useMemo(
    () => filterCharacters(state, query, scope, sort), [state, query, scope, sort]);
  const living = Object.values(state.characters).filter((c) => c.alive).length;
  const hijriYear = Math.round((state.yearCE - 622) * 33 / 32);
  const pageRows = results.slice(page * 25, page * 25 + 25);
  return (
    <div className="eventOverlay" role="dialog" aria-modal="true">
      <div className="eventModal finderModal">
        <h2>{t(lang, 'finder.title')} — {t(lang, 'finder.living')}: {living}</h2>
        <p>
          <input value={query} placeholder={t(lang, 'finder.search')}
            onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
          {(['all', 'mine', 'wandering', 'unmarried'] as FinderScope[]).map((option) => (
            <button key={option} className={scope === option ? 'active' : ''}
              onClick={() => { setScope(option); setPage(0); }}>
              {t(lang, `finder.${option}`)}
            </button>
          ))}
          <select value={sort} onChange={(e) => setSort(e.target.value as FinderSort)}>
            <option value="age">Age</option>
            <option value="martial">Martial</option>
            <option value="statecraft">Stewardship</option>
            <option value="learning">Scholarship</option>
          </select>
        </p>
        <div className="finderRows">
          {pageRows.map((c) => (
            <p key={c.id} className="budgetRow">
              <button onClick={() => onSelect(c.id)}>
                {lang === 'ar' ? c.name.ar : c.name.en}</button>
              <span>{hijriYear - c.birthYearHijri} · {c.martial}/{c.statecraft}/{c.learning}
                {' · '}{c.factionId}</span>
            </p>
          ))}
        </div>
        <p>
          <button disabled={page === 0} onClick={() => setPage(page - 1)}>-</button>
          {page + 1} / {Math.max(1, Math.ceil(results.length / 25))} ({results.length})
          <button disabled={(page + 1) * 25 >= results.length}
            onClick={() => setPage(page + 1)}>+</button>
          <button onClick={onClose}>{t(lang, 'proposal.refuse')}</button>
        </p>
      </div>
    </div>
  );
}
