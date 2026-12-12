import { useRef, useState } from 'react';
import type { GameState } from '../engine/types';
import { exportSave, importSave, type SaveEnvelope } from '../engine/serialization';
import { hijriDate, stateHash } from '../engine/simulation';
import { FACTION_BY_ID, BOOKMARKS } from '../engine/data/factions';
import { t, type Lang, type StringKey } from '../i18n/strings';

export const AUTOSAVE_KEY = 'muluk-autosave';
export const slotKey = (slot: number) => `muluk-save-${slot}`;

function slotSummary(lang: Lang, raw: string | null): string {
  if (!raw) return t(lang, 'save.empty');
  const result = importSave(raw);
  if (!result.ok) return t(lang, result.error as StringKey);
  const { state } = result.envelope;
  const faction = FACTION_BY_ID.get(state.playerFaction);
  const bookmark = BOOKMARKS.find((b) => b.id === state.bookmarkId);
  const ruler = state.dynasties[state.playerFaction]?.ruler;
  const hijri = hijriDate(state.yearCE, state.monthCE);
  const factionName = lang === 'ar' ? faction?.nameAr : faction?.nameEn;
  const rulerName = lang === 'ar' ? ruler?.nameAr : ruler?.nameEn;
  const bookmarkName = lang === 'ar' ? bookmark?.nameAr : bookmark?.nameEn;
  return `${factionName} · ${rulerName} · ${hijri.year} ${lang === 'ar' ? 'هـ' : 'AH'} / ${state.yearCE} ${lang === 'ar' ? 'م' : 'CE'} · ${bookmarkName}`;
}

export function SaveLoadModal({ lang, state, seed, onLoad, onClose }: {
  lang: Lang;
  state: GameState;
  seed: string;
  onLoad: (envelope: SaveEnvelope) => void;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [, setRefresh] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const saveTo = (key: string) => {
    localStorage.setItem(key, exportSave(state, seed, new Date().toISOString()));
    setNotice(t(lang, 'save.saved'));
    setRefresh((n) => n + 1);
  };
  const loadFrom = (key: string) => {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const result = importSave(raw);
    if (!result.ok) { setError(t(lang, result.error as StringKey)); return; }
    onLoad(result.envelope);
    onClose();
  };
  const download = () => {
    const blob = new Blob([exportSave(state, seed, new Date().toISOString())],
      { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `muluk-${state.bookmarkId}-tick${state.tick}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const upload = async (file: File) => {
    const result = importSave(await file.text());
    if (!result.ok) { setError(t(lang, result.error as StringKey)); return; }
    onLoad(result.envelope);
    onClose();
  };
  const copySeed = async () => {
    try {
      await navigator.clipboard.writeText(`${state.bookmarkId} + ${seed}`);
      setNotice(t(lang, 'save.copied'));
    } catch {
      setNotice(`${state.bookmarkId} + ${seed}`);
    }
  };

  const slots = [
    { key: AUTOSAVE_KEY, label: t(lang, 'save.autosave'), manual: false },
    { key: slotKey(1), label: `${t(lang, 'save.slot')} 1`, manual: true },
    { key: slotKey(2), label: `${t(lang, 'save.slot')} 2`, manual: true },
    { key: slotKey(3), label: `${t(lang, 'save.slot')} 3`, manual: true },
  ];
  return (
    <div className="eventOverlay" role="dialog" aria-modal="true">
      <div className="eventModal saveModal">
        <h2>{t(lang, 'save.title')}</h2>
        {slots.map((slot) => {
          const raw = localStorage.getItem(slot.key);
          return (
            <div key={slot.key} className="saveSlot">
              <div>
                <strong>{slot.label}</strong>
                <p>{slotSummary(lang, raw)}</p>
              </div>
              <div className="saveActions">
                {slot.manual && (
                  <button onClick={() => saveTo(slot.key)}>{t(lang, 'save.save')}</button>
                )}
                <button disabled={!raw} onClick={() => loadFrom(slot.key)}>
                  {t(lang, 'save.load')}
                </button>
              </div>
            </div>
          );
        })}
        {error && <p className="saveError">{error}</p>}
        {notice && <p className="saveNotice">{notice}</p>}
        <p className="diagnostics">
          Diagnostics · tick {state.tick} · day {state.totalDays} · hash {stateHash(state).slice(0, 12)}
        </p>
        <div className="saveFooter">
          <button onClick={download}>{t(lang, 'save.export')}</button>
          <button onClick={() => fileRef.current?.click()}>{t(lang, 'save.import')}</button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          <button onClick={() => void copySeed()}>{t(lang, 'save.copySeed')}</button>
          <button onClick={onClose}>{t(lang, 'save.close')}</button>
        </div>
      </div>
    </div>
  );
}
