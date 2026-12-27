// Holt die aktuelle Fassung von NeverSinks Filter und legt sie zum Mitliefern nach lib/neversink.json: node werkzeug/neversink.mjs
import { writeFile } from 'node:fs/promises';
import { hole } from '../lib/neversink.mjs';

const f = await hole();
await writeFile(new URL('../lib/neversink.json', import.meta.url), JSON.stringify(f));
console.log(`NeverSink ${f.version}, ${f.regeln.length} Regeln`);
