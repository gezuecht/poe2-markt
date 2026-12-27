// Holt einen geteilten Build von pobb.in. Nur dort ist der Abruf für fremde Programme ausdrücklich freigegeben (https://github.com/Dav1dde/pasteofexile#public-api).
import { pobbinKennung } from '../public/pob.js';
import { USER_AGENT } from './netz.mjs';

const HOECHSTENS = 2_000_000;

export async function holeBuild(link, abruf = fetch) {
  const id = pobbinKennung(link);
  if (!id) return null;
  const r = await abruf(`https://pobb.in/${id}/raw`, { headers: { 'User-Agent': USER_AGENT }, redirect: 'error', signal: AbortSignal.timeout(20000) })
    .catch(() => { throw new Error('pobb.in antwortet gerade nicht. Versuch es gleich noch einmal.'); });
  if (r.status === 404) throw new Error('Diesen Build gibt es auf pobb.in nicht (mehr).');
  const code = r.ok ? (await r.text()).trim() : '';
  if (!/^[\w+/=-]+$/.test(code) || code.length > HOECHSTENS) throw new Error('pobb.in antwortet gerade nicht. Versuch es gleich noch einmal.');
  return { code };
}
