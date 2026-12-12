/** Birth modal: custom newborn naming. */
import { useState } from 'react';
import type { Command, GameState } from '../engine/types';
import { t, type Lang, type StringKey } from '../i18n/strings';

export default function BirthModal({ state, lang, dispatch }: {
  state: GameState; lang: Lang; dispatch: (cmd: Command) => void;
}) {
  const pending = state.pendingBirth;
  const child = pending ? state.characters[pending.childId] : undefined;
  const mother = pending ? state.characters[pending.motherId] : undefined;
  const [name, setName] = useState('');
  if (!pending || !child || !mother) return null;
  const suggested = lang === 'ar' ? child.name.ar : child.name.en;
  const value = name || suggested;
  return (
    <div className="eventOverlay" role="dialog" aria-modal="true">
      <div className="eventModal birthModal">
        <h2>{t(lang, child.gender === 'M' ? 'birth.son' : 'birth.daughter')}</h2>
        <p>{lang === 'ar' ? mother.name.ar : mother.name.en}</p>
        <p>
          {(child.ckTraits ?? []).map((trait) => (
            <span key={trait} className="relBadge">
              {t(lang, `trait.${trait}` as StringKey)}</span>
          ))}
        </p>
        <p>
          <input value={value} aria-label="Newborn name"
            onChange={(e) => setName(e.target.value)} />
        </p>
        <p>
          <button onClick={() => setName(suggested)}>{t(lang, 'birth.random')}</button>
          <button onClick={() => setName(
            lang === 'ar' ? mother.name.ar : mother.name.en)}>
            {t(lang, 'birth.afterParent')}</button>
        </p>
        <div className="eventChoices">
          <button className="eventChoice primary"
            onClick={() => dispatch({
              type: 'nameNewborn', childId: child.id, name: value })}>
            <span>{t(lang, 'birth.bestow')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
