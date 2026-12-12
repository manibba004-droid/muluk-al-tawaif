import type { Character } from '../../engine/characters';
import { coaFor } from '../../map/heraldry';

/** Deterministic seeded trait picker (visual only). */
function seedFrom(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const pick = <T,>(seed: number, shift: number, options: T[]): T =>
  options[(seed >>> shift) % options.length]!;

const SKIN = ['#e8c39a', '#d9a878', '#c68e5e', '#a9713f', '#8a5a33'];
const HAIR = ['#1d140d', '#33200f', '#4a2f18', '#6e4a26', '#8a6a3a'];
const ROBES = ['#2e6e4e', '#7a3b2e', '#274156', '#5d3a6e', '#8c6a1d', '#1f4d5a'];

export type PortraitRank = 'courtier' | 'ruler' | 'caliph';

export interface PortraitProps {
  character: Pick<Character, 'id' | 'gender' | 'role' | 'traits' | 'dynastyId' | 'factionId' | 'assignedArmyId'>;
  age: number;
  rank?: PortraitRank;
  muslim?: boolean;
  opinion?: number;
  size?: number;
}

/**
 * Layered procedural SVG portrait seeded by character.id + live state:
 * skin, face, beard/hijab, aging/graying, scar overlays, era attire,
 * metallic rank ring, dynasty CoA corner, opinion badge.
 */
export default function PortraitSvg({
  character, age, rank = 'courtier', muslim = true, opinion, size = 72,
}: PortraitProps) {
  const seed = seedFrom(character.id);
  const skin = pick(seed, 0, SKIN);
  const gray = age >= 55;
  const hair = gray ? '#b8b0a4' : pick(seed, 4, HAIR);
  const robe = pick(seed, 8, ROBES);
  const faceW = 21 + (seed % 5);
  const beardStyle = character.gender === 'M' ? seed % 3 : 0;
  const scar = character.traits.includes('warlike') && seed % 3 === 0;
  const ill = character.traits.includes('cruel') && seed % 4 === 0;
  const commander = character.role === 'commander' || character.assignedArmyId !== undefined;
  const scholar = character.role === 'scholar';
  const ruler = character.role === 'ruler' || rank !== 'courtier';
  const ring = rank === 'caliph' ? '#e8c766' : rank === 'ruler' ? '#c6a15b' : '#9a8a72';
  const coa = coaFor(character.dynastyId ?? character.factionId, muslim);
  const uid = character.id.replace(/[^a-z0-9]/gi, '');
  return (
    <span className="portraitWrap" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={character.id}>
        <defs>
          <radialGradient id={`bg-${uid}`} cx="50%" cy="38%" r="75%">
            <stop offset="0%" stopColor="#3d3428" />
            <stop offset="100%" stopColor="#151311" />
          </radialGradient>
          <clipPath id={`clip-${uid}`}><circle cx="50" cy="50" r="46" /></clipPath>
        </defs>
        <circle cx="50" cy="50" r="48" fill={`url(#bg-${uid})`} />
        <g clipPath={`url(#clip-${uid})`}>
          {/* Attire */}
          {commander ? (
            <>
              <path d="M18 100 L26 72 Q50 62 74 72 L82 100 Z" fill="#6e6a60" />
              {[0, 1, 2, 3].map((row) => (
                <path key={row} d={`M24 ${78 + row * 6} Q50 ${70 + row * 6} 76 ${78 + row * 6}`}
                  stroke="#454138" strokeWidth="2.4" fill="none" />
              ))}
              <path d="M42 68 L50 76 L58 68 L58 100 L42 100 Z" fill={robe} />
            </>
          ) : (
            <>
              <path d="M16 100 L26 70 Q50 60 74 70 L84 100 Z" fill={robe} />
              <path d="M38 66 L50 84 L62 66 L62 100 L38 100 Z" fill="#f3e5c3" opacity="0.88" />
              <path d="M26 74 Q50 64 74 74" stroke="#c6a15b" strokeWidth="2.6" fill="none" />
              {ruler && muslim && (
                <path d="M30 82 Q50 74 70 82 M30 90 Q50 82 70 90" stroke="#c6a15b"
                  strokeWidth="1.4" fill="none" opacity="0.75" />
              )}
            </>
          )}
          {/* Neck + face */}
          <rect x="44" y="56" width="12" height="14" rx="4" fill={skin} />
          <ellipse cx="50" cy="42" rx={faceW} ry="25" fill={skin} />
          {ill && <ellipse cx="50" cy="46" rx={faceW - 3} ry="19" fill="#9aa578" opacity="0.35" />}
          {/* Ears */}
          <circle cx={50 - faceW} cy="44" r="4" fill={skin} />
          <circle cx={50 + faceW} cy="44" r="4" fill={skin} />
          {/* Eyes / brows / nose / mouth */}
          <path d="M36 36 Q41 33 46 36" stroke={hair} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M54 36 Q59 33 64 36" stroke={hair} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <ellipse cx="41" cy="41" rx="3.2" ry="2.2" fill="#fff" />
          <ellipse cx="59" cy="41" rx="3.2" ry="2.2" fill="#fff" />
          <circle cx="41" cy="41" r="1.5" fill="#241708" />
          <circle cx="59" cy="41" r="1.5" fill="#241708" />
          <path d="M50 42 L47.5 52 Q50 54.5 52.5 52" stroke="#00000044" strokeWidth="1.8" fill="none" />
          <path d="M43 59 Q50 62 57 59" stroke="#7a4636" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {age >= 45 && (
            <>
              <path d="M34 48 Q38 50 42 48 M58 48 Q62 50 66 48" stroke="#00000030" strokeWidth="1.2" fill="none" />
              <path d="M40 30 Q50 28 60 30" stroke="#00000026" strokeWidth="1.2" fill="none" />
            </>
          )}
          {scar && <path d="M62 34 L57 50" stroke="#a85a4a" strokeWidth="2" strokeLinecap="round" />}
          {/* Beard / mustache */}
          {character.gender === 'M' && beardStyle > 0 && (
            <path d={beardStyle === 1
              ? 'M32 46 Q34 72 50 76 Q66 72 68 46 Q60 62 50 62 Q40 62 32 46 Z'
              : 'M36 54 Q50 66 64 54 Q62 70 50 72 Q38 70 36 54 Z'}
              fill={hair} opacity="0.95" />
          )}
          {character.gender === 'M' && beardStyle === 0 && (
            <path d="M42 56 Q50 60 58 56 Q56 62 50 62 Q44 62 42 56 Z" fill={hair} />
          )}
          {/* Headwear by era/role/faith */}
          {character.gender === 'F' ? (
            <>
              <path d="M24 52 Q22 16 50 14 Q78 16 76 52 L72 78 Q50 68 28 78 Z" fill={robe} />
              <ellipse cx="50" cy="42" rx={faceW - 2} ry="23" fill={skin} />
              <ellipse cx="41" cy="41" rx="3.2" ry="2.2" fill="#fff" />
              <ellipse cx="59" cy="41" rx="3.2" ry="2.2" fill="#fff" />
              <circle cx="41" cy="41" r="1.5" fill="#241708" />
              <circle cx="59" cy="41" r="1.5" fill="#241708" />
              <path d="M43 59 Q50 62 57 59" stroke="#7a4636" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              <path d="M28 26 Q50 16 72 26" stroke="#c6a15b" strokeWidth="3.4" fill="none" />
              <circle cx="50" cy="19" r="3.4" fill="#7a2e4e" stroke="#c6a15b" />
            </>
          ) : commander ? (
            <>
              <path d="M27 38 Q28 12 50 11 Q72 12 73 38 L68 38 Q66 20 50 19 Q34 20 32 38 Z" fill="#8a8578" />
              <path d="M50 11 L50 34" stroke="#c6a15b" strokeWidth="3" />
              <path d="M27 38 L32 38 L32 52 L27 50 Z M73 38 L68 38 L68 52 L73 50 Z" fill="#6e6a60" />
            </>
          ) : !muslim && ruler ? (
            <>
              <path d="M28 30 L34 14 L43 25 L50 10 L57 25 L66 14 L72 30 Q50 36 28 30 Z"
                fill="#c6a15b" stroke="#8a6d2e" strokeWidth="1.4" />
              <circle cx="50" cy="24" r="3" fill="#8c2b1d" />
              <path d="M28 30 Q50 22 72 30 L72 36 Q50 30 28 36 Z" fill={hair} />
            </>
          ) : muslim ? (
            <>
              <path d="M26 34 Q28 12 50 12 Q72 12 74 34 Q50 26 26 34 Z"
                fill={scholar ? '#e8dfc8' : robe} stroke="#c6a15b" strokeWidth="1.6" />
              <path d="M28 28 Q50 20 72 28 M30 21 Q50 14 70 21" stroke="#c6a15b"
                strokeWidth="1.6" fill="none" opacity="0.85" />
              {scholar && <path d="M68 30 L74 58 L66 58 L62 34 Z" fill="#e8dfc8" opacity="0.9" />}
              {rank === 'caliph' && <circle cx="50" cy="16" r="4" fill="#7a2e4e" stroke="#e8c766" strokeWidth="1.6" />}
            </>
          ) : (
            <path d="M27 34 Q30 13 50 13 Q70 13 73 34 Q60 24 50 25 Q40 24 27 34 Z" fill={hair} />
          )}
        </g>
        {/* Rank ring */}
        <circle cx="50" cy="50" r="47" fill="none" stroke={ring} strokeWidth={rank === 'courtier' ? 3 : 4.6} />
        <circle cx="50" cy="50" r="43.5" fill="none" stroke="#151311" strokeWidth="1.2" opacity="0.7" />
        {rank === 'caliph' && [0, 60, 120, 180, 240, 300].map((deg) => (
          <circle key={deg}
            cx={50 + 47 * Math.cos((deg * Math.PI) / 180)}
            cy={50 + 47 * Math.sin((deg * Math.PI) / 180)}
            r="3" fill="#7a2e4e" stroke="#e8c766" strokeWidth="1" />
        ))}
        {/* Dynasty CoA corner */}
        <g transform="translate(80 80)">
          {coa.shape === 'adarga'
            ? <circle r="12" fill={coa.field} stroke="#c6a15b" strokeWidth="2" />
            : <path d="M-10 -11 L10 -11 L10 3 Q10 11 0 13 Q-10 11 -10 3 Z"
                fill={coa.field} stroke="#c6a15b" strokeWidth="2" />}
          <text textAnchor="middle" dy="4" fontSize="11" fill={coa.charge}>✦</text>
        </g>
      </svg>
      {opinion !== undefined && (
        <span className={`opinionBadge ${opinion >= 0 ? 'positive' : 'negative'}`}>
          {opinion >= 0 ? `+${opinion}` : opinion}
        </span>
      )}
    </span>
  );
}
