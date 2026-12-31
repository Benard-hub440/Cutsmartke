import { useState } from 'react';
import { Phone, Printer, Sparkles } from 'lucide-react';
import Comparison, { compare, type Estimate } from './Comparison';
import { AREAS, YARDS, boq, planStats, rankableYards, type CutPlan, type QuoteInput } from './engine';

type Props = {
  plan: CutPlan; naive: CutPlan; kerf: number; tolerance: number;
  offcutText: string; setOffcutText: (v: string) => void; offcutsOn: boolean;
  calc: { wet: number; dry: number; cementBags: number; sandWb: number; ballastWb: number };
  litres: number; gradeLabel: string; waste: number;
  area: string; setArea: (v: string) => void;
  estimate: Estimate; setEstimate: (e: Estimate) => void;
  explain: (summary: string) => Promise<string>;
};

const kes = (v: number) => `KES ${Math.round(v).toLocaleString()}`;
const QUOTE_FIELDS: [keyof QuoteInput, string][] = [
  ['cement_50kg', 'Cement / 50 kg bag'], ['sand_per_tonne', 'Sand / tonne'],
  ['ballast_per_tonne', 'Ballast / tonne'], ['precast_slab_per_meter', 'Precast / metre'],
];

function CutStrips({ plan, kerf }: { plan: CutPlan; kerf: number }) {
  const longest = Math.max(1, ...plan.bins.map(b => b.stock));
  return <div className="strip-scroll" role="region" aria-label="Precast slab / T-beam cut strips" tabIndex={0}>{plan.bins.map((b, i) => {
    const left = b.stock - b.used;
    return <div className="strip-row" key={i}>
      <b>{b.offcut ? 'Yard offcut' : `Stock ${i + 1 - plan.bins.filter(x => x.offcut).length}`}<small>{(b.stock / 1000).toFixed(1)} m</small></b>
      <div><div className="strip" style={{ width: `${b.stock / longest * 100}%` }}>
        {b.pieces.map((p, j) => <div className="strip-part" key={j} style={{ flexGrow: p.used + (j ? kerf : 0) }}>
          {j > 0 && kerf > 0 && <i className="strip-kerf" />}
          <span className={`strip-piece c${j % 4}`}>{p.length}</span>
        </div>)}
        {left > 0 && <div className="strip-left" style={{ flexGrow: left }}>{left >= 500 ? `${Math.round(left)} mm` : ''}</div>}
      </div></div>
      <em>{Math.round(left)} mm left</em>
    </div>;
  })}</div>;
}

/** Optional assistant explanation. An answer is hidden once the figures it described change. */
function Explain({ summary, explain }: { summary: string; explain: Props['explain'] }) {
  const [reply, setReply] = useState({ summary: '', text: '' });
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { setReply({ summary, text: await explain(summary) }); }
    catch (error) { setReply({ summary, text: error instanceof Error ? error.message : 'The assistant request failed' }); }
    finally { setBusy(false); }
  };
  return <div className="explain">
    <button className="outline" onClick={run} disabled={busy}><Sparkles size={15} /> {busy ? 'Asking…' : 'Explain these results'}</button>
    {reply.summary === summary && <p>{reply.text}</p>}
  </div>;
}

export default function QuoteView(p: Props) {
  const [quotes, setQuotes] = useState<Record<string, Partial<QuoteInput>>>(() => {
    try { return JSON.parse(localStorage.getItem('cutsmart-quotes') || '{}'); } catch { return {}; }
  });
  const setQuote = (name: string, key: keyof QuoteInput, value: string) => setQuotes(current => {
    const next = { ...current, [name]: { ...current[name], [key]: Math.max(0, Number(value)) } };
    localStorage.setItem('cutsmart-quotes', JSON.stringify(next));
    return next;
  });

  const best = planStats(p.plan), naive = planStats(p.naive);
  const bags = Math.ceil(p.calc.cementBags), sandWb = Math.ceil(p.calc.sandWb), ballastWb = Math.ceil(p.calc.ballastWb);
  const qty = { bags, sandWb, ballastWb, litres: p.litres, metres: best.newMetres };
  const { yards, sample } = rankableYards(p.area, quotes);
  const ranked = yards.map(y => ({ yard: y, cost: boq(y, qty) })).sort((a, b) => a.cost.total - b.cost.total);

  const comparison = { yards, sample, area: p.area, qty, naiveMetres: naive.newMetres, estimate: p.estimate, setEstimate: p.setEstimate };
  const result = compare(comparison);
  // Waste saved is over-ordering not bought; price saved is the cheapest yard against the area average, on the same quantities.
  const priceSaved = ranked.reduce((a, r) => a + r.cost.total, 0) / ranked.length - ranked[0].cost.total;
  const totalSaved = result.overKes + priceSaved;

  const summary = [
    `Cutting: ${best.newStock} new stock lengths, ${best.wastePct.toFixed(1)}% waste (in list order: ${naive.newStock} lengths, ${naive.wastePct.toFixed(1)}%). Saw kerf ${p.kerf} mm, handling margin ${p.tolerance} mm.`,
    ...p.plan.bins.map(b => `${b.offcut ? 'Yard offcut' : 'New stock'} ${b.stock} mm: cuts ${b.pieces.map(x => x.length).join(', ')} mm; ${Math.round(b.stock - b.used)} mm left`),
    p.plan.unfit.length ? `Too long for the stock and not planned: ${p.plan.unfit.map(x => x.label).join(', ')}` : '',
    `Concrete ${p.gradeLabel}, ${p.waste}% wastage: ${bags} bags of 50 kg cement, ${sandWb} wheelbarrows sand, ${ballastWb} wheelbarrows ballast (${p.litres} L each), ${p.calc.wet.toFixed(2)} m3 wet, ${p.calc.dry.toFixed(2)} m3 dry.`,
    `Yard totals in ${p.area}${sample ? ' (SAMPLE yards, illustrative prices)' : ' (quotes entered by the user)'}: ${ranked.slice(0, 3).map(r => `${r.yard.name} ${kes(r.cost.total)}`).join('; ')}`,
  ].filter(Boolean).join('\n').slice(0, 6000);

  return <section className="quote">
    <div className="savings">
      <div><span>NAIVE CUT WASTE</span><strong className="bad">{naive.wastePct.toFixed(1)}%</strong><small>{naive.newStock} new stock lengths</small></div>
      <div><span>CUTSMART WASTE</span><strong className="good">{best.wastePct.toFixed(1)}%</strong><small>{best.newStock} new stock lengths</small></div>
      <div className="total"><span>TOTAL KES SAVED</span><strong>{kes(totalSaved)}</strong><small>{kes(result.overKes)} over-ordering avoided + {kes(priceSaved)} by buying at the cheapest yard (vs area average){result.under.length ? `. Also catches a shortage worth ${kes(result.underKes)}` : ''}{sample ? ' · sample prices' : ''}{p.estimate.example ? ' · example order' : ''}</small></div>
    </div>
    <Comparison {...comparison} />
    {p.plan.unfit.length > 0 && <div className="warn">{p.plan.unfit.length} piece(s) are longer than the stock length and are NOT in this plan or price: {p.plan.unfit.map(x => x.label).join(', ')}</div>}

    <div className="layout-card">
      <div className="layout-header"><span>Precast slab / T-beam cut strips · {p.kerf} mm kerf · {p.tolerance} mm handling tolerance</span>
        <span className="legend"><i className="piece-key" /> cut <i className="kerf-key" /> kerf (not to scale) <i className="left-key" /> offcut</span></div>
      <CutStrips plan={p.plan} kerf={p.kerf} />
      <label className="offcut-input">Existing offcuts in yard (mm × qty)<input value={p.offcutText} onChange={e => p.setOffcutText(e.target.value)} disabled={!p.offcutsOn} /></label>
    </div>

    <h3 className="quote-title">Concrete batch · {p.gradeLabel} · {p.waste}% site wastage</h3>
    <div className="batch-cards">
      <div><strong>{bags}</strong><span>50 kg cement bags</span></div>
      <div><strong>{sandWb}</strong><span>wheelbarrows river sand</span></div>
      <div><strong>{ballastWb}</strong><span>wheelbarrows ballast</span></div>
      <div><strong>{p.calc.wet.toFixed(2)} / {p.calc.dry.toFixed(2)}</strong><span>wet / dry volume (m³)</span></div>
    </div>

    <Explain summary={summary} explain={p.explain} />

    <div className="section-title yard-title">
      <div><h3>Top {ranked.slice(0, 3).length} hardware prices</h3><small>{bags} bags, {sandWb} + {ballastWb} wheelbarrows ({p.litres} L), {best.newMetres.toFixed(1)} m precast. Delivery not included.</small></div>
      <div className="yard-controls">
        <label>Location / corridor<select value={p.area} onChange={e => p.setArea(e.target.value)}>{AREAS.map(a => <option key={a}>{a}</option>)}</select></label>
        <button className="outline" onClick={() => window.print()}><Printer size={15} /> Print</button>
      </div>
    </div>
    {sample && <div className="warn">SAMPLE PRICES. These yards are illustrative, not real businesses. Enter a phone quote from a supplier below to rank real prices.</div>}
    <div className="yards">{ranked.slice(0, 3).map(({ yard, cost }, i) => <div className={`yard ${i === 0 ? 'cheapest' : ''}`} key={yard.name}>
      {i === 0 && <span className="badge">CHEAPEST</span>}
      <h4>{yard.name}</h4><small>{yard.distance_note} · {yard.contact_phone}</small>
      <strong>{kes(cost.total)}</strong>
      <dl>
        <dt>Cement {kes(yard.cement_50kg)}/bag</dt><dd>{kes(cost.cement)}</dd>
        <dt>Sand {kes(yard.sand_per_wheelbarrow)}/wb · {kes(yard.sand_per_tonne)}/t</dt><dd>{kes(cost.sand)}</dd>
        <dt>Ballast {kes(yard.ballast_per_wheelbarrow)}/wb · {kes(yard.ballast_per_tonne)}/t</dt><dd>{kes(cost.ballast)}</dd>
        <dt>Precast {kes(yard.precast_slab_per_meter)}/m</dt><dd>{kes(cost.precast)}</dd>
      </dl>
      <small>{sample ? 'Sample data' : 'Your quote'} · directory {yard.last_updated}</small>
    </div>)}</div>

    <details className="suppliers"><summary><Phone size={14} /> Real suppliers to call in {p.area}</summary>
      <p>Numbers come from public web listings and have not been phone-verified. Fill all four prices to add a supplier to the ranking.</p>
      {YARDS.filter(y => y.area === p.area && y.type === 'supplier').map(y => <div className="supplier" key={y.name}>
        <div><strong>{y.name}</strong><small>{y.distance_note} · {y.contact_phone}{y.precast_slab_per_meter ? ` · published T-beam ${kes(y.precast_slab_per_meter)}/m` : ''}</small><small className="source">{y.source_url}</small></div>
        {QUOTE_FIELDS.map(([key, label]) => <label key={key}>{label}<input type="number" min="0" value={quotes[y.name]?.[key] || ''} onChange={e => setQuote(y.name, key, e.target.value)} /></label>)}
      </div>)}
    </details>
  </section>;
}
