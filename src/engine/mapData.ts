import mapJson from './data/map.json';

export type EdgeKind = 'land' | 'mountain_pass' | 'river_crossing' | 'sea_strait';
export interface MapEdge { to: string; kind: EdgeKind; cost: number }
export interface MapProvince {
  id: string; lon: number; lat: number;
  polygons: [number, number][][][]; // MultiPolygon: polygons -> rings -> points
}
export interface MapData {
  bbox: { minLon: number; maxLon: number; minLat: number; maxLat: number };
  source: string;
  provinces: MapProvince[];
  adjacency: Record<string, MapEdge[]>;
}
export const MAP = mapJson as unknown as MapData;
export const ADJACENCY: Readonly<Record<string, MapEdge[]>> = MAP.adjacency;
export function edgeBetween(a: string, b: string): MapEdge | undefined {
  return ADJACENCY[a]?.find((e) => e.to === b);
}
