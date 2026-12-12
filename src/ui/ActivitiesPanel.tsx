/** Activities / Gatherings panel: Majlis, Hunt, Banquet. */
import { useState } from 'react';
import type { ActivityIntent, ActivityType, Command, GameState } from '../engine/types';
import { ACTIVITY_COSTS, ACTIVITY_COOLDOWN_DAYS, compileGuestList } from '../engine/activities';
import { t, type Lang, type StringKey } from '../i18n/strings';

const ACTIVITIES: ActivityType[] = ['majlis', 'hunt', 'banquet'];
const INTENTS: ActivityIntent[] = ['shed_stress', 'befriend', 'fish_secrets', 'court_loyalty'];

export default function ActivitiesPanel({ state, lang, dispatch }: {
  state: GameState; lang: Lang; dispatch: (cmd: Command) => void;
}) {
  const [activity, setActivity] = useState<ActivityType>('majlis');
  const [extravagance, setExtravagance] = useState<'modest' | 'splendid'>('modest');
  const [intent, setIntent] = useState<ActivityIntent>('shed_stress');
  const guests = compileGuestList(state);
  const [targetId, setTargetId] = useState<string>('');
  const last = state.activityCooldowns?.[activity] ?? -99999;
  const cooldown = Math.max(0, ACTIVITY_COOLDOWN_DAYS - (state.totalDays - last));
  const cost = ACTIVITY_COSTS[activity][extravagance];
  const name = (id: string) => {
    const c = state.characters[id];
    return c ? (lang === 'ar' ? c.name.ar : c.name.en) : id;
  };
  return (
    <div className="activitiesPanel">
      {ACTIVITIES.map((type) => (
        <button key={type} className={activity === type ? 'active' : ''}
          onClick={() => setActivity(type)}>
          {t(lang, `activity.${type}` as StringKey)}
        </button>
      ))}
      <p>
        {(['modest', 'splendid'] as const).map((tier) => (
          <button key={tier} className={extravagance === tier ? 'active' : ''}
            onClick={() => setExtravagance(tier)}>
            {t(lang, `activity.${tier}` as StringKey)} ({ACTIVITY_COSTS[activity][tier]})
          </button>
        ))}
      </p>
      <p>
        <select value={intent} onChange={(e) => setIntent(e.target.value as ActivityIntent)}
          aria-label="Intent">
          {INTENTS.map((option) => (
            <option key={option} value={option}>
              {t(lang, `intent.${option}` as StringKey)}
            </option>
          ))}
        </select>
      </p>
      <p>
        <label>{t(lang, 'activity.target')}{' '}
          <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
            <option value="">{t(lang, 'dossier.none')}</option>
            {guests.map((id) => <option key={id} value={id}>{name(id)}</option>)}
          </select>
        </label>
      </p>
      <p>{t(lang, 'activity.guests')}: {guests.map(name).join(' · ')}</p>
      {cooldown > 0 && <p>{t(lang, 'activity.cooldown')}: {cooldown}</p>}
      <button className="primary" disabled={!!state.activeActivity || cooldown > 0 ||
          (state.factions[state.playerFaction]?.treasury ?? 0) < cost}
        onClick={() => dispatch({
          type: 'startActivity', activity, extravagance, intent,
          ...(targetId ? { targetId } : {}),
        })}>
        {t(lang, 'activity.convene')} ({cost})
      </button>
    </div>
  );
}
