import { useEffect, useRef, type ChangeEvent } from 'react';
import { Check, ChevronRight, Clipboard, Ruler, Sparkles, X } from 'lucide-react';
import type { Grade, Order, SitePlan } from './sitePlan';
import { FUNDI_MESSAGES } from './examples';

const ITEMS = [['cement', 'bags of cement'], ['sand', 'wheelbarrows of sand'], ['ballast', 'wheelbarrows of ballast']] as const;

type Props = {
  notes: string; setNotes: (v: string) => void;
  planImage: { data: string; name: string } | null;
  onPlanImage: (e: ChangeEvent<HTMLInputElement>) => void; clearPlanImage: () => void;
  busy: boolean; onAsk: () => void;
  pickMessage: (text: string) => void; needs: Required<Order>;
  copyPrompt: () => void; onReply: (reply: string) => void; onExample: () => void;
  plan: SitePlan | null; ratios: Record<Grade, string>;
  loadedPour: number; loadPour: (i: number) => void;
  loadedCuts: number; loadCuts: (i: number) => void;
  openConcrete: () => void; openCuts: () => void;
};

export default function Bridge(p: Props) {
  const { plan } = p;
  // On narrow screens step two is below step one, so bring a new answer into view.
  const answer = useRef<HTMLDivElement>(null), shown = useRef(plan);
  useEffect(() => {
    if (plan && plan !== shown.current && matchMedia('(max-width:900px)').matches) answer.current?.scrollIntoView();
    shown.current = plan;
  }, [plan]);
  return <section>
    <div className="bridge-intro"><div className="bridge-intro-icon"><Sparkles size={20} /></div><div><strong>English, Kiswahili, Sheng, or a floor plan</strong><span>Say what you are building. CutSmart fills in the concrete and cutting screens for you.</span></div><span className="pill purple-pill">NO GUESSING</span></div>
    <div className="bridge-grid">
      <div className="panel bridge-panel">
        <div className="step-number">1</div>
        <div className="panel-head"><div><span className="kicker purple-text">STEP ONE</span><h3>Hi! What are you building today?</h3></div></div>
        <p className="plain-help">Example: “Kesho tunacast slab ya 4m by 6m, unene 150mm, mix 1:2:4. Pia mbao 16 za 2.1m.”</p>
        <div className="fundi-picks">{FUNDI_MESSAGES.map(m => <button type="button" className="outline" key={m.label} onClick={() => p.pickMessage(m.text)}>{m.label}</button>)}</div>
        <textarea className="big-textarea" aria-label="Hi! What are you building today?" value={p.notes} onChange={e => p.setNotes(e.target.value)} />
        <label className="plan-upload"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={p.onPlanImage} /><Ruler size={16} /><span>{p.planImage ? 'Replace attached floor plan' : 'Attach a clear floor plan / slab drawing'}</span></label>
        {p.planImage && <div className="plan-preview"><img src={p.planImage.data} alt="Attached floor plan preview" /><div><strong>Image ready</strong><small>{p.planImage.name}</small><button type="button" onClick={p.clearPlanImage}><X size={14} /> Remove image</button></div></div>}
        <div className="bridge-actions"><button className="primary send-button" onClick={p.onAsk} disabled={p.busy}><Sparkles size={15} /> {p.busy ? 'Reading your message…' : 'Send'}</button></div>
        <details className="free-way"><summary>No connection set up? Use the free Claude app</summary>
          <p>1. Copy your message. 2. Paste it into Claude. 3. Paste Claude’s answer in the box below; it loads straight away.</p>
          <button className="outline" onClick={p.copyPrompt}><Clipboard size={15} /> Copy message for Claude</button>
          <textarea aria-label="Paste Claude’s answer" placeholder="Paste Claude’s answer here" value="" onChange={e => p.onReply(e.target.value)} />
        </details>
      </div>

      <div className="panel bridge-panel answer-panel" ref={answer}>
        <div className="step-number green-step">2</div>
        <div className="panel-head"><div><span className="kicker emerald-text">STEP TWO</span><h3>Here’s what I understood</h3></div></div>
        {!plan && <><p className="plain-help">Hello! Send me your job and I’ll lay it out here in plain words.</p><button className="outline" onClick={p.onExample}>Try a saved example</button></>}
        {plan && <div className="plan-read">
          {plan.message && <p className="plan-hello">{plan.message}</p>}
          {plan.questions.length > 0 && <div className="warn"><strong>Hi there! Just a little more detail, please. Add it to your message and send again:</strong><ul>{plan.questions.map(q => <li key={q}>{q}</li>)}</ul></div>}

          {plan.pours.length > 0 && ITEMS.map(([key, unit]) => {
            const asked = plan.order[key];
            if (asked === undefined) return null;
            const gap = asked - p.needs[key];
            return <div className={`fundi-check ${gap > 0 ? 'over' : gap < 0 ? 'short' : ''}`} key={key}>
              <strong>{gap > 0 ? `${gap} ${unit} too many` : gap < 0 ? `${-gap} ${unit} short` : `The ${unit} figure is right`}</strong>
              <span>Fundi asked for {asked}. The job needs {p.needs[key]}.</span>
            </div>;
          })}

          {plan.pours.length > 0 && <><h4>Concrete</h4>
            {plan.pours.map((c, i) => <div className={`plan-item ${i === p.loadedPour ? 'loaded' : ''}`} key={i}>
              <div><strong>{c.quantity} × {c.element}</strong><span>{c.length} m long × {c.width} m wide × {c.depth} m thick</span><span>{c.grade}, mix {p.ratios[c.grade]} {c.gradeStated ? '' : '(no grade given, so the usual one is used)'}</span></div>
              {i === p.loadedPour ? <em><Check size={13} /> Loaded</em> : <button className="outline" onClick={() => p.loadPour(i)}>Use this</button>}
            </div>)}
            <button className="primary green-button" onClick={p.openConcrete}>See materials needed <ChevronRight size={15} /></button></>}

          {plan.cuts.length > 0 && <><h4>Cuts</h4>
            {plan.cuts.map((g, i) => <div className={`plan-item ${i === p.loadedCuts ? 'loaded' : ''}`} key={g.material}>
              <div><strong>{g.material}</strong>{g.pieces.map((x, j) => <span key={j}>{x.quantity} pieces of {x.length / 1000} m</span>)}</div>
              {i === p.loadedCuts ? <em><Check size={13} /> Loaded</em> : <button className="outline" onClick={() => p.loadCuts(i)}>Use this</button>}
            </div>)}
            <button className="primary green-button" onClick={p.openCuts}>See cutting plan <ChevronRight size={15} /></button></>}
        </div>}
      </div>
    </div>
    <div className="bridge-info"><Sparkles size={18} /><div><strong>Check before you pour or cut</strong><span>Claude only reads what you wrote or what is labelled on the drawing. CutSmart does all the quantity maths.</span></div></div>
  </section>;
}
