import directory from '../data/hardware_directory.json';

export type Cut = { length: number; label: string; used: number };
export type Bin = { stock: number; pieces: Cut[]; used: number; offcut?: boolean };
export type CutPlan = { bins: Bin[]; unfit: Cut[] };

export function parsePieces(lines: string, tolerance: number): Cut[] {
  const pieces: Cut[] = [];
  lines.split(',').forEach(x => {
    const [a, b] = x.trim().split('x').map(Number);
    if (a > 0 && b > 0) for (let i = 0; i < b; i++) pieces.push({ length: a, label: `${a} mm`, used: a + tolerance });
  });
  return pieces;
}

/** "1800x1, 950" -> [1800, 950] */
export function parseOffcuts(text: string): number[] {
  return text.split(',').flatMap(x => {
    const [a, b = '1'] = x.trim().split('x');
    const length = Number(a), count = Math.floor(Number(b));
    return length > 0 && count > 0 ? Array<number>(count).fill(length) : [];
  });
}

const fits = (bin: Bin, piece: Cut, kerf: number) => bin.stock - bin.used - piece.used - (bin.pieces.length ? kerf : 0);
function place(bin: Bin, piece: Cut, kerf: number) {
  bin.used += piece.used + (bin.pieces.length ? kerf : 0);
  bin.pieces.push(piece);
}

/** Best-fit decreasing. Yard offcuts are used up before new stock is opened. */
export function solveCuts(lines: string, stock: number, kerf: number, tolerance: number, offcuts: number[] = []): CutPlan {
  const yard: Bin[] = offcuts.map(length => ({ stock: length, pieces: [], used: 0, offcut: true }));
  const fresh: Bin[] = [], unfit: Cut[] = [];
  const bestFit = (bins: Bin[], p: Cut) => bins.filter(b => fits(b, p, kerf) >= 0).sort((a, b) => fits(a, p, kerf) - fits(b, p, kerf))[0];
  parsePieces(lines, tolerance).sort((a, b) => b.used - a.used).forEach(p => {
    let bin = bestFit(yard, p) ?? bestFit(fresh, p);
    if (!bin) {
      if (p.used > stock) { unfit.push(p); return; }
      bin = { stock, pieces: [], used: 0 };
      fresh.push(bin);
    }
    place(bin, p, kerf);
  });
  return { bins: [...yard.filter(b => b.pieces.length), ...fresh], unfit };
}

/** Naive cutting: pieces in list order, new stock only, never going back. */
export function solveSequential(lines: string, stock: number, kerf: number, tolerance: number): CutPlan {
  const bins: Bin[] = [], unfit: Cut[] = [];
  parsePieces(lines, tolerance).forEach(p => {
    if (p.used > stock) { unfit.push(p); return; }
    let bin = bins[bins.length - 1];
    if (!bin || fits(bin, p, kerf) < 0) { bin = { stock, pieces: [], used: 0 }; bins.push(bin); }
    place(bin, p, kerf);
  });
  return { bins, unfit };
}

export function planStats({ bins }: CutPlan) {
  const consumed = bins.reduce((a, b) => a + b.stock, 0);
  const useful = bins.reduce((a, b) => a + b.pieces.reduce((s, p) => s + p.length, 0), 0);
  const newBins = bins.filter(b => !b.offcut);
  return {
    wastePct: consumed ? (1 - useful / consumed) * 100 : 0,
    newStock: newBins.length,
    newMetres: newBins.reduce((a, b) => a + b.stock, 0) / 1000,
  };
}

export type Prices = {
  cement_50kg: number; sand_per_wheelbarrow: number; sand_per_tonne: number;
  ballast_per_wheelbarrow: number; ballast_per_tonne: number; precast_slab_per_meter: number;
};
export type QuoteInput = Pick<Prices, 'cement_50kg' | 'sand_per_tonne' | 'ballast_per_tonne' | 'precast_slab_per_meter'>;
export type Yard = { name: string; area: string; type: string; distance_note: string; contact_phone: string; last_updated: string; source_url: string | null } & { [K in keyof Prices]: number | null };
export type PricedYard = Yard & Prices;

export const AREAS: string[] = directory.areas;
export const DEFAULT_AREA = 'Kiserian';
export const YARDS = directory.yards as Yard[];
const BASE_LITRES = directory.wheelbarrow_litres;

export function withQuote(yard: Yard, q?: Partial<QuoteInput>): PricedYard | null {
  if (!q?.cement_50kg || !q.sand_per_tonne || !q.ballast_per_tonne || !q.precast_slab_per_meter) return null;
  return {
    ...yard, ...(q as QuoteInput),
    sand_per_wheelbarrow: Math.round(q.sand_per_tonne * BASE_LITRES / 1000 * 1.6),
    ballast_per_wheelbarrow: Math.round(q.ballast_per_tonne * BASE_LITRES / 1000 * 1.5),
  };
}

/** Yards to rank for an area: real quotes entered by the user if there are any, otherwise the sample yards. */
export function rankableYards(area: string, quotes: Record<string, Partial<QuoteInput>>) {
  const local = YARDS.filter(y => y.area === area);
  const quoted = local.filter(y => y.type === 'supplier').map(y => withQuote(y, quotes[y.name])).filter((y): y is PricedYard => y !== null);
  return quoted.length ? { yards: quoted, sample: false } : { yards: local.filter(y => y.type === 'sample') as PricedYard[], sample: true };
}

export type Quantities = { bags: number; sandWb: number; ballastWb: number; metres: number; litres: number };

export function boq(y: Prices, q: Quantities) {
  const size = q.litres / BASE_LITRES;
  const cement = q.bags * y.cement_50kg;
  const sand = Math.round(q.sandWb * y.sand_per_wheelbarrow * size);
  const ballast = Math.round(q.ballastWb * y.ballast_per_wheelbarrow * size);
  const precast = Math.round(q.metres * y.precast_slab_per_meter);
  return { cement, sand, ballast, precast, total: cement + sand + ballast + precast };
}
