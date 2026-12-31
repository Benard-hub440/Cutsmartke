/** Turns the assistant's JSON reply into values the calculators can load. The user never sees the JSON. */
export type Grade = 'Class 15' | 'Class 20' | 'Class 25' | 'Mortar';
export type Material = 'Mbao / Timber' | 'Deformed Rebar' | 'Mabati / Roofing sheets';

export type Pour = { element: string; length: number; width: number; depth: number; quantity: number; grade: Grade; gradeStated: boolean };
export type CutGroup = { material: Material; pieces: { length: number; quantity: number }[] };
/** Amounts the message asks to buy, keyed like the comparison table. */
export type Order = Partial<Record<'cement' | 'sand' | 'ballast', number>>;
export type SitePlan = { order: Order; message: string; pours: Pour[]; cuts: CutGroup[]; questions: string[] };

function normalizeGrade(value: unknown): Grade {
  const text = String(value ?? '').toLowerCase();
  if (text.includes('mortar') || text.includes('plaster') || text.includes('sarufi')) return 'Mortar';
  if (text.includes('25')) return 'Class 25';
  if (text.includes('15')) return 'Class 15';
  return 'Class 20';
}

function normalizeMaterial(value: unknown): Material {
  const text = String(value ?? '').toLowerCase();
  if (text.includes('rebar') || text.includes('chuma')) return 'Deformed Rebar';
  if (text.includes('mabati')) return 'Mabati / Roofing sheets';
  return 'Mbao / Timber';
}

function firstNumber(...values: unknown[]) {
  for (const value of values) {
    const number = typeof value === 'number' ? value : Number(String(value ?? '').replace(',', '.').match(/-?\d+(?:\.\d+)?/)?.[0]);
    if (Number.isFinite(number) && number > 0) return number;
  }
  return NaN;
}

/** Throws if the reply holds no readable plan. */
export function readSitePlan(reply: string): SitePlan {
  const start = reply.indexOf('{'), end = reply.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('No plan found');
  const data = JSON.parse(reply.slice(start, end + 1));

  const questions: string[] = Array.isArray(data.missing) ? data.missing.map(String) : [];
  const pours: Pour[] = [];
  for (const c of [data.concrete ?? []].flat()) {
    const pour = {
      element: String(c.element || 'Concrete'),
      length: firstNumber(c.length_m, c.length, c.urefu_m, c.urefu),
      width: firstNumber(c.width_m, c.width, c.upana_m, c.upana),
      depth: firstNumber(c.depth_m, c.depth, c.thickness_m, c.thickness, c.unene_m, c.unene),
      quantity: firstNumber(c.quantity, c.qty, c.idadi, c.number),
    };
    const absent = (['length', 'width', 'depth', 'quantity'] as const).filter(key => !Number.isFinite(pour[key]));
    const grade = c.grade || c.class || c.daraja;
    if (!absent.length) pours.push({ ...pour, grade: normalizeGrade(grade), gradeStated: Boolean(grade) });
    else if (!questions.length) questions.push(`What is the ${absent.join(', ')} of the ${pour.element}?`);
  }

  const cuts: CutGroup[] = [];
  for (const x of Array.isArray(data.cuts) ? data.cuts : []) {
    const length = firstNumber(x.length_mm, x.length, x.urefu_mm, x.urefu), quantity = firstNumber(x.quantity, x.qty, x.idadi);
    if (!Number.isFinite(length) || !Number.isFinite(quantity)) continue;
    const material = normalizeMaterial(x.material);
    let group = cuts.find(g => g.material === material);
    if (!group) cuts.push(group = { material, pieces: [] });
    group.pieces.push({ length, quantity });
  }

  const order: Order = {};
  for (const [key, field] of [['cement', 'cement_bags'], ['sand', 'sand_wheelbarrows'], ['ballast', 'ballast_wheelbarrows']] as const) {
    const value = firstNumber(data.order?.[field]);
    if (Number.isFinite(value)) order[key] = value;
  }

  const message = typeof data.reply === 'string' ? data.reply.trim() : '';
  if (!message && !pours.length && !cuts.length && !questions.length) throw new Error('No plan found');
  return { order, message, pours, cuts, questions };
}
