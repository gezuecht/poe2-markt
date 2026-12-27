// Holt die Preise aller Ligen einmal von poe.ninja und legt sie als Dateien ab. Läuft stündlich auf GitHub
// (.github/workflows/preise.yml), damit nicht jede App einzeln bei poe.ninja anfragt: https://poe.ninja/docs/api
// Aufruf: node werkzeug/preise.mjs <Zielordner> <Ordner für den Zwischenspeicher>
import path from 'node:path';
import { KATEGORIEN, NINJA, adresse, dateiname } from '../lib/katalog.mjs';
import { holeJson, mitGrenze, schreibeAtomar } from '../lib/netz.mjs';

const [ziel, speicher] = process.argv.slice(2);
if (!ziel || !speicher) { console.error('Aufruf: node werkzeug/preise.mjs <Zielordner> <Zwischenspeicher>'); process.exit(2); }
const hole = (url, name) => holeJson(url, { datei: path.join(speicher, `${dateiname(name)}.json`), maxAlterMs: 5 * 60_000 });
const schreibe = (name, daten) => schreibeAtomar(path.join(ziel, `${name}.json`), JSON.stringify(daten));

const ligen = await hole(`${NINJA}/leagues`, 'ligen');
if (!ligen.daten?.length) throw new Error(`Ligen nicht abrufbar: ${ligen.fehler}`);
await schreibe('ligen', { geholt: ligen.geholt, daten: ligen.daten });
for (const { id: liga } of ligen.daten) {
  const teile = await mitGrenze(KATEGORIEN, 2, (k) => hole(adresse(liga, k), `${liga}_${k.id}`));
  // Lieber abbrechen als leere Preise verteilen: Die Seite behält dann ihren letzten Stand.
  if (!teile.some((t) => t.daten)) throw new Error(`${liga}: keine Preise, ${teile[0].fehler}`);
  await schreibe(dateiname(liga), { kategorien: Object.fromEntries(KATEGORIEN.map((k, i) => [k.id, { geholt: teile[i].geholt, daten: teile[i].daten }])) });
  console.log(`${liga}: ${teile.filter((t) => !t.veraltet).length} von ${teile.length} Kategorien frisch`);
}
