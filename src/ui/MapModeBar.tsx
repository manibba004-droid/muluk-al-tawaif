import { t, type Lang, type StringKey } from '../i18n/strings';

export type MapMode = 'political' | 'terrain' | 'diplomacy' | 'stability';
export const MAP_MODES: { id: MapMode; key: StringKey; shortcut: string }[] = [
  { id: 'political', key: 'mapMode.political', shortcut: '1' },
  { id: 'terrain', key: 'mapMode.terrain', shortcut: '2' },
  { id: 'diplomacy', key: 'mapMode.diplomacy', shortcut: '3' },
  { id: 'stability', key: 'mapMode.stability', shortcut: '4' },
];

export default function MapModeBar({ lang, mode, onChange }: {
  lang: Lang; mode: MapMode; onChange: (mode: MapMode) => void;
}) {
  return (
    <div className="mapModeBar" role="tablist" aria-label="Map mode">
      {MAP_MODES.map((m) => (
        <button
          key={m.id}
          role="tab"
          aria-selected={mode === m.id}
          className={mode === m.id ? 'active' : ''}
          onClick={() => onChange(m.id)}
          title={`${t(lang, m.key)} (${m.shortcut})`}
        >
          {t(lang, m.key)}
        </button>
      ))}
    </div>
  );
}
