/** Fundi messages for showing the app, one asking for too much cement and one for too little. */
export const FUNDI_MESSAGES = [
  { label: 'Fundi asks too much', text: 'Niaje mkubwa, kesho tunacast slab ya nyumba. Ni 10m by 5m, thickness ni 150mm, mix 1:2:4. Tuma doo ya cement bags 65.' },
  { label: 'Fundi asks too little', text: 'Mkubwa sasa, kesho tunamwaga slab ya kitchen. Ni 4m by 6m, thickness 150mm, mix 1:2:4. Nadhani cement bags 18 zitatosha.' },
];

/** A saved reading of the first message, used by "Try a saved example" when there is no internet. */
export const SAVED_EXAMPLE = JSON.stringify({
  reply: 'This is a saved example of a fundi asking for 65 bags of cement for a house slab.',
  concrete: [{ element: 'slab', length_m: 10, width_m: 5, depth_m: 0.15, quantity: 1, grade: 'Class 20' }],
  cuts: [], missing: [], order: { cement_bags: 65 },
});
