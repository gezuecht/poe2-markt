// Lootfilter: Einstellungen in "daten", die fertige Datei im Ordner des Spiels.
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { DATEINAME, MARKE, leereEinstellungen, pruefeEinstellungen } from '../public/lootregeln.js';
import { schreibeAtomar } from './netz.mjs';

const istOrdner = (p) => stat(p).then((s) => s.isDirectory(), () => false);

/** Den Dokumente-Ordner nennt das Programmfenster; ohne Fenster kommen die üblichen Orte in Frage. */
export function dokumentordner(env = process.env) {
  const nutzer = env.USERPROFILE ?? '';
  return [env.POE2_MARKT_DOKUMENTE, path.join(nutzer, 'Documents'), ...[env.OneDrive, path.join(nutzer, 'OneDrive')].filter(Boolean).flatMap((o) => [path.join(o, 'Documents'), path.join(o, 'Dokumente')])].filter(Boolean);
}

/** Der Ordner, in dem das Spiel nach Filtern sucht. */
export async function spielordner(env = process.env) {
  if (env.POE2_MARKT_SPIELORDNER) return (await istOrdner(env.POE2_MARKT_SPIELORDNER)) ? env.POE2_MARKT_SPIELORDNER : null;
  for (const d of dokumentordner(env)) {
    const p = path.join(d, 'My Games', 'Path of Exile 2');
    if (await istOrdner(p)) return p;
  }
  return null;
}

export class Lootfilter {
  constructor(datenOrdner, finde = spielordner) {
    this.merkdatei = path.join(datenOrdner, 'lootfilter.json');
    this.finde = finde;
    this.kette = Promise.resolve();
  }

  async #lies() {
    try {
      const d = JSON.parse(await readFile(this.merkdatei, 'utf8'));
      return { einstellungen: d.einstellungen ? pruefeEinstellungen(d.einstellungen) : null, stand: d.stand ?? null };
    } catch { return { einstellungen: null, stand: null }; }
  }

  #aendere(f) {
    const lauf = this.kette.then(async () => { const d = await f(await this.#lies()); await schreibeAtomar(this.merkdatei, JSON.stringify(d, null, 2)); return this.lies(); });
    this.kette = lauf.catch(() => {});
    return lauf;
  }

  /** "stand" beschreibt die zuletzt geschriebene Datei; er fehlt, wenn sie nicht mehr da ist. "ordner" ist null, solange es den Spielordner nicht gibt. */
  async lies() {
    const d = await this.#lies();
    const ordner = await this.finde();
    const da = ordner && await stat(path.join(ordner, DATEINAME)).then(() => true, () => false);
    return { einstellungen: d.einstellungen ?? leereEinstellungen(), neu: !d.einstellungen, stand: da ? d.stand : null, ordner };
  }

  merke(einstellungen) {
    const sauber = pruefeEinstellungen(einstellungen);
    return this.#aendere((d) => ({ ...d, einstellungen: sauber }));
  }

  /** Schreibt den Filter ins Spiel. Eine gleichnamige Datei, die nicht von der App stammt, bleibt unangetastet. */
  schreibe(text, einstellungen, angaben) {
    return this.#aendere(async (d) => {
      const ordner = await this.finde();
      if (!ordner) throw new Error('Der Spielordner fehlt noch. Starte Path of Exile 2 einmal und versuch es dann wieder.');
      const datei = path.join(ordner, DATEINAME);
      const alt = await readFile(datei, 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
      if (alt !== null && !alt.startsWith(MARKE)) throw new Error('Im Spielordner liegt schon ein anderer Filter mit dem Namen PoE2-Markt. Benenn ihn um und versuch es dann wieder.');
      await schreibeAtomar(datei, text);
      return { einstellungen, stand: { ...angaben, zeit: Date.now(), einstellungen } };
    });
  }
}
