// Was von der Projektseite auf GitHub abhängt. Steht in package.json keine "homepage" (https://github.com/<konto>/<projekt>),
// ist die App privat: Preise kommen direkt von poe.ninja, und nach neuen Versionen sucht sie nicht.
import { readFileSync } from 'node:fs';

const paket = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export const VERSION = paket.version;

export function adressen(homepage) {
  const [, konto, projekt] = /^https:\/\/github\.com\/([a-z\d-]+)\/([\w.-]+)$/i.exec(homepage ?? '') ?? [];
  return konto ? { seite: homepage, preise: `https://${konto.toLowerCase()}.github.io/${projekt}/preise` } : { seite: null, preise: null };
}
const hier = adressen(process.env.POE2_MARKT_SEITE ?? paket.homepage);
export const SEITE = hier.seite;
export const PREISE = process.env.POE2_MARKT_PREISE ?? hier.preise; // die Umgebungsvariablen sind nur zum Testen da

/** Ist "neu" eine höhere Versionsnummer als "alt"? "0.10.0" kommt nach "0.9.1". */
export function istNeuer(neu, alt) {
  const [a, b] = [neu, alt].map((v) => String(v).split('.').map(Number));
  if (![...a, ...b].every(Number.isInteger)) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
}

/** Fragt höchstens alle 6 Stunden nach der neuesten Version: GitHub leitet /releases/latest auf /releases/tag/v1.2.3 weiter. */
export class Versionen {
  constructor({ seite = SEITE, version = VERSION, abruf = fetch } = {}) { Object.assign(this, { seite, version, abruf, bis: 0, neu: null }); }

  async stand() {
    if (this.seite && Date.now() > this.bis) {
      this.bis = Date.now() + 6 * 3_600_000;
      try {
        const r = await this.abruf(`${this.seite}/releases/latest`, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
        const v = /\/releases\/tag\/v?(\d+(?:\.\d+)*)$/.exec(r.headers.get('location') ?? '')?.[1];
        this.neu = v && istNeuer(v, this.version) ? v : null;
      } catch { this.bis = Date.now() + 600_000; } // kein Netz: in zehn Minuten wieder
    }
    return { version: this.version, neu: this.neu, laden: this.neu ? `${this.seite}/releases/latest/download/PoE2-Markt-Installer.exe` : null };
  }
}
