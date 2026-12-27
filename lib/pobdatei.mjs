// Findet den zuletzt gespeicherten Build von Path of Building (PoE 2). Gelesen werden nur die Build-Dateien,
// nie die Einstellungen daneben: dort liegt die Anmeldung.
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { dokumentordner } from './lootfilter.mjs';

const HOECHSTENS = 20_000_000;

/** Alle Orte, an denen Path of Building von sich aus speichert. */
const bauordner = (env) => (env.POE2_MARKT_BAUORDNER ? [env.POE2_MARKT_BAUORDNER] : dokumentordner(env).map((d) => path.join(d, 'Path of Building (PoE2)', 'Builds')));

/** Name und Zeit des neuesten Builds oder null. Den Inhalt gibt es nur, wenn er nach "seit" gespeichert wurde. */
export async function neuesterBuild(seit = null, env = process.env) {
  let neuester = null;
  for (const ordner of new Set(bauordner(env))) {
    const alle = await readdir(ordner, { recursive: true }).catch(() => []);
    for (const datei of alle.filter((d) => /\.xml$/i.test(d) && !path.basename(d).startsWith('~~'))) {
      const voll = path.join(ordner, datei);
      const s = await stat(voll).catch(() => null);
      if (s?.isFile() && s.size <= HOECHSTENS && s.mtimeMs > (neuester?.stand ?? 0)) neuester = { voll, datei, name: path.basename(datei).slice(0, -4), stand: s.mtimeMs };
    }
  }
  if (!neuester) return null;
  const { voll, ...info } = neuester;
  if (seit === null || info.stand <= seit) return info;
  const xml = await readFile(voll, 'utf8').catch(() => '');
  return xml.trimEnd().endsWith('</PathOfBuilding2>') ? { ...info, xml } : info; // sonst wird gerade noch geschrieben
}
