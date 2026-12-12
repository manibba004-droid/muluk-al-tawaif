# Muluk al-Tawa'if — ملوك الطوائف

Offline-first, deterministic historical grand strategy across Al-Andalus and the
North African littoral. React + TypeScript (strict) + Vite + Vitest.

## Run

```bash
npm install
npm run dev        # play
npm test           # Vitest suite (determinism, map, supply, parias/mercs/coups, i18n parity)
npm run build      # typecheck + production build
npm run build:map  # regenerate src/engine/data/map.json from real 1:50m land data
```

## Architecture

- `src/engine/` — pure headless simulation. Zero DOM/React imports.
  - `simulation.ts` — monthly tick, parias diplomacy, court factions
    (Andalusi Nobles, Berber Commanders, Saqaliba, Ulema), mercenaries,
    defensive leagues, choke-point sieges, supply-line pathfinding/attrition,
    deterministic utility-scored AI, Almoravid intervention decision.
  - `rng.ts` — Mulberry32; the PRNG state lives inside `GameState`.
    No `Math.random()`, no `Date.now()`: same bookmark + seed + commands
    ⇒ identical `stateHash()` on every run.
  - `data/` — typed historical data: province seeds, factions/dynasties,
    bookmarks (422 AH/1031 CE Fall of the Caliphate; 479 AH/1086 CE Eve of
    Zallaqa), and the generated `map.json`. New eras are data, not code.
- `src/map/` — Canvas renderer: pan/zoom, hover tooltips, faction colours,
  capital markers, army counters, dashed supply-line overlays.
- `src/ui/` — React panels: court, diplomacy/parias, mercenaries, province
  inspection drawer, chronicle. Full English (LTR) / Arabic (RTL) switcher.
- `src/i18n/` — bilingual string tables with enforced key/token parity.

## Map generation

`scripts/build-map.ts` is fully deterministic and self-contained:

1. Extracts real 1:50m land polygons from `world-atlas/land-50m.json`
   (Natural Earth), bounded to lon −10.5…5.0, lat 33.5…44.0, with the
   northern theatre edge following the Pyrenees.
2. Places 53 historical seed points (Taifa capitals, Christian strongholds,
   Maghreb ports, Balearics), builds Voronoi cells with `d3-delaunay`, and
   clips each cell against the land geometry with `polygon-clipping`, so the
   coastline and Strait of Gibraltar are geographically accurate.
3. Precomputes a symmetric adjacency graph with edges tagged `land`,
   `mountain_pass` (Pyrenees, Sistema Central, Sierra Morena, Rif),
   `river_crossing` (Duero, Ebro, Tagus, Guadiana, Guadalquivir), or
   `sea_strait`, validates symmetry + connectivity, and writes the static
   offline asset `src/engine/data/map.json`.

## Systems at a glance

- **Parias**: weaker realms pay monthly tribute for timed truces; payment
  drains gold/prestige and angers Ulema/nobles; bankruptcy breaks the truce.
- **Court**: four factions whose loyalty shifts with taxes, tribute, and war
  exhaustion; collapse triggers coups (Saqaliba), garrison defections
  (Berbers), or tax strikes (nobles/Ulema).
- **Mercenaries & leagues**: hire companies or forge defensive leagues;
  unpaid companies pillage you or switch sides.
- **Supply & sieges**: armies trace Dijkstra supply paths through friendly
  territory (passes/straits cost more); cut-off armies attrit ~9%/month;
  fortified provinces fall only after multi-month sieges drain food stores.
- **AI**: rival Taifas, Christian kingdoms, and Maghreb powers score tribute
  demands, opportunistic attacks, and alliances with a deterministic utility
  function.
- **1086 decision**: summon Yusuf ibn Tashfin across the Strait for immediate
  relief — at growing annexation risk.
