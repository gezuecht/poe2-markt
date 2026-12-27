// Abruf fremder Schnittstellen mit Zwischenspeicher auf der Platte.
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { VERSION } from './projekt.mjs';

export const USER_AGENT = `poe2-markt-app/${VERSION}`;

export async function schreibeAtomar(datei, inhalt) {
  await mkdir(path.dirname(datei), { recursive: true });
  const temp = `${datei}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    await writeFile(temp, inhalt);
    for (let versuch = 1; ; versuch++) {
      try { return await rename(temp, datei); } catch (e) {
        // Windows lehnt das ab, solange die Datei woanders gerade geschrieben oder gelesen wird: kurz warten, nochmal.
        if (versuch === 10 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e;
        await new Promise((r) => setTimeout(r, versuch * 10 * Math.random() + 5));
      }
    }
  } catch (e) { await rm(temp, { force: true }); throw e; }
}

export async function mitGrenze(aufgaben, grenze, arbeit) {
  const ergebnisse = new Array(aufgaben.length);
  let naechste = 0;
  const laeufer = Array.from({ length: Math.min(grenze, aufgaben.length) }, async () => {
    while (naechste < aufgaben.length) {
      const i = naechste++;
      ergebnisse[i] = await arbeit(aufgaben[i], i);
    }
  });
  await Promise.all(laeufer);
  return ergebnisse;
}

/**
 * Liefert { daten, geholt, veraltet, fehler }. Fällt bei Netzproblemen auf den
 * letzten gespeicherten Stand zurück und kennzeichnet ihn als veraltet.
 * Lässt sich der Zwischenspeicher nicht schreiben, gelten die frischen Daten trotzdem.
 */
export async function holeJson(url, { datei, maxAlterMs, timeoutMs = 25000 }) {
  const merke = (stand) => schreibeAtomar(datei, JSON.stringify(stand)).catch(() => {});
  let alt = null;
  try { alt = JSON.parse(await readFile(datei, 'utf8')); } catch { /* noch nichts gespeichert */ }
  if (alt && Date.now() - alt.geprueft < maxAlterMs) {
    return { daten: alt.daten, geholt: alt.geholt, veraltet: false, fehler: null };
  }
  try {
    const headers = { 'User-Agent': USER_AGENT, Accept: 'application/json' };
    if (alt?.etag) headers['If-None-Match'] = alt.etag;
    const antwort = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    const jetzt = Date.now();
    if (antwort.status === 304 && alt) {
      await merke({ ...alt, geprueft: jetzt, geholt: jetzt });
      return { daten: alt.daten, geholt: jetzt, veraltet: false, fehler: null };
    }
    if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
    const daten = await antwort.json();
    await merke({ etag: antwort.headers.get('etag'), geprueft: jetzt, geholt: jetzt, daten });
    return { daten, geholt: jetzt, veraltet: false, fehler: null };
  } catch (e) {
    const fehler = e.name === 'TimeoutError' ? 'Zeitüberschreitung' : e.message;
    if (alt) return { daten: alt.daten, geholt: alt.geholt, veraltet: true, fehler };
    return { daten: null, geholt: null, veraltet: true, fehler };
  }
}
