import { boq, type PricedYard, type Quantities } from './engine';

/** What the fundi would order without the app. Blank means no figure has been given yet. */
export type Estimate = Record<string, string>;

type Props = {
  yards: PricedYard[]; sample: boolean; area: string; qty: Quantities;
  /** Metres of precast bought when cutting in list order. Leave out to compare concrete only. */
  naiveMetres?: number;
  estimate: Estimate; setEstimate: (e: Estimate) => void;
};

const kes = (v: number) => `KES ${Math.round(v).toLocaleString()}`;
const amount = (v: number) => Number(v.toFixed(1)).toLocaleString();

/** Compares quantities only. Both sides use the same price, so a price difference never counts as a saving. */
export function compare({ yards, qty, naiveMetres, estimate }: Props) {
  const best = [...yards].sort((a, b) => boq(a, qty).total - boq(b, qty).total)[0];
  const size = qty.litres / 65;
  const items = [
    { key: 'cement', name: 'Cement', unit: 'bags', need: qty.bags, price: best.cement_50kg },
    { key: 'sand', name: 'River sand', unit: 'wheelbarrows', need: qty.sandWb, price: best.sand_per_wheelbarrow * size },
    { key: 'ballast', name: 'Ballast', unit: 'wheelbarrows', need: qty.ballastWb, price: best.ballast_per_wheelbarrow * size },
    ...(naiveMetres === undefined ? [] : [{ key: 'precast', name: 'Precast slab / T-beam', unit: 'metres', need: qty.metres, price: best.precast_slab_per_meter }]),
  ];
  const rows = items.map(item => {
    const typed = estimate[`${item.key}-qty`];
    // Precast has a calculated starting point: the metres needed when the list is cut in written order.
    const order = typed ? Number(typed) : item.key === 'precast' ? naiveMetres! : null;
    const gap = order === null ? 0 : order - item.need;
    return { ...item, order, gap, value: Math.round(Math.abs(gap) * item.price) };
  });
  return {
    rows, best,
    over: rows.filter(r => r.gap > 0), under: rows.filter(r => r.gap < 0), missing: rows.filter(r => r.order === null),
    overKes: rows.reduce((a, r) => a + (r.gap > 0 ? r.value : 0), 0),
    underKes: rows.reduce((a, r) => a + (r.gap < 0 ? r.value : 0), 0),
  };
}

export default function Comparison(props: Props) {
  const { estimate, setEstimate, sample, area } = props;
  const c = compare(props);
  const list = (rows: typeof c.rows) => rows.map(r => `${amount(Math.abs(r.gap))} ${r.unit} of ${r.name.toLowerCase()}`).join(', ');

  return <div className="vs">
    <h3>Fundi’s order vs what the job needs</h3>
    <p>Type what the fundi would order for this job. CutSmart shows what is over-ordered or short.</p>
    {estimate.example && <div className="warn">EXAMPLE FIGURES for the demo. Replace them with the fundi’s own order.</div>}
    <div className="vs-scroll"><table role="table">
      <thead role="rowgroup"><tr role="row"><th role="columnheader">Material</th><th role="columnheader">Fundi orders</th><th role="columnheader" className="app-col">Job needs (CutSmart)</th><th role="columnheader">Result</th></tr></thead>
      <tbody role="rowgroup">{c.rows.map(r => <tr role="row" key={r.key}>
        <th role="rowheader">{r.name}<small>{r.unit}</small></th>
        <td role="cell" data-label="Fundi orders"><input type="number" min="0" aria-label={`${r.name} the fundi orders`} value={estimate[`${r.key}-qty`] ?? ''}
          placeholder={r.order === null ? 'type' : amount(r.order)} onChange={e => setEstimate({ ...estimate, [`${r.key}-qty`]: e.target.value, example: '' })} /></td>
        <td role="cell" data-label="Job needs (CutSmart)" className="app-col">{amount(r.need)}</td>
        <td role="cell" data-label="Result" className={r.gap < 0 ? 'short' : r.gap > 0 ? 'over' : r.order === null ? '' : 'gain'}>
          {r.order === null ? '—' : r.gap === 0 ? 'Correct' : `${amount(Math.abs(r.gap))} ${r.gap > 0 ? 'too many' : 'short'}`}
          {r.gap !== 0 && <small>{r.gap > 0 ? `${kes(r.value)} wasted money` : `${kes(r.value)} more to buy`}</small>}
        </td>
      </tr>)}</tbody>
    </table></div>
    {c.under.length > 0 && <div className="verdict short"><strong>Under-ordered: the work would stop</strong><span>Missing {list(c.under)}. CutSmart catches this before the pour.</span></div>}
    {c.over.length > 0 && <div className="verdict gain"><strong>{kes(c.overKes)} of over-ordering avoided</strong><span>Extra that would have been bought: {list(c.over)}.</span></div>}
    {!c.over.length && !c.under.length && <div className="verdict"><strong>{c.missing.length ? 'Enter the fundi’s order' : 'The order matches the job'}</strong><span>{c.missing.length ? 'Fill in the white boxes to see the difference.' : 'Nothing extra and nothing missing.'}</span></div>}
    {(c.over.length > 0 || c.under.length > 0) && c.missing.length > 0 && <div className="vs-note">Not yet compared: {c.missing.map(r => r.name.toLowerCase()).join(', ')}.</div>}
    <small className="vs-note">
      Money values use {c.best.name}, {area}{sample ? ' (SAMPLE prices, not a real yard)' : ' (your quote)'} on both sides.
      {props.naiveMetres !== undefined && ' Grey precast figure: metres needed if the list is cut in the order written.'}
    </small>
  </div>;
}
