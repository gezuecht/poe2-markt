// Große Listen vom eigenen Server, einmal geladen und von allen Bereichen geteilt.
import { api } from './dom.js';
import { suchtext } from './format.js';
import { baueStatIndex } from './item.js';
import { SPRACHE } from './sprache.js';

const einmal = (lade) => { let p = null; return () => { p ??= lade().catch((e) => { p = null; throw e; }); return p; }; };

export const holeKlassen = einmal(() => api(`/api/klassen?sprache=${SPRACHE}`));
export const holeWissen = einmal(() => api(`/api/wissen?sprache=${SPRACHE}`));
export const holeStats = einmal(async () => {
  const l = await api('/api/stats');
  for (const s of l) s.such = suchtext({ name: s.en, de: s.de });
  return l;
});
export const holeStatIndex = einmal(async () => baueStatIndex(await holeStats()));
