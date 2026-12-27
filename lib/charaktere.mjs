import path from 'node:path';
import { pruefeCharakter } from '../public/plan.js';
import { Liste } from './liste.mjs';

/** Geplante Charaktere; gleiche Kennung ersetzt den alten Stand. */
export class Charaktere extends Liste {
  constructor(datenOrdner) { super(path.join(datenOrdner, 'charaktere.json')); }

  async setze(c) { return this.setzeEintrag(pruefeCharakter(c), (a, b) => a.id === b.id); }

  entferne(id) { return this.aendere((l) => l.filter((x) => x.id !== id)); }
}
