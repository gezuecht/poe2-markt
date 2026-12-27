import { spawn } from 'node:child_process';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Boerse, BASIS } from './lib/boerse.mjs';
import { holeBuild } from './lib/build.mjs';
import { Charaktere } from './lib/charaktere.mjs';
import { Katalog, KATEGORIEN } from './lib/katalog.mjs';
import { Klassen } from './lib/klassen.mjs';
import { Lootfilter } from './lib/lootfilter.mjs';
import { Merkliste } from './lib/merkliste.mjs';
import { NeverSink } from './lib/neversink.mjs';
import { neuesterBuild } from './lib/pobdatei.mjs';
import { Versionen } from './lib/projekt.mjs';
import { Stats } from './lib/stats.mjs';
import { Suchen } from './lib/suchen.mjs';
import { rechne } from './lib/tausch.mjs';
import { Wissen } from './lib/wissen.mjs';
import { alsText, baueRegeln, pruefeEinstellungen, wunschliste } from './public/lootregeln.js';

const WURZEL = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.POE2_MARKT_PORT ?? 8820);
const DATEN = process.env.POE2_MARKT_DATEN ?? path.join(WURZEL, 'daten');
const SEITEN = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/builds.js': ['builds.js', 'text/javascript; charset=utf-8'],
  '/dom.js': ['dom.js', 'text/javascript; charset=utf-8'],
  '/gamepad.js': ['gamepad.js', 'text/javascript; charset=utf-8'],
  '/karten.js': ['karten.js', 'text/javascript; charset=utf-8'],
  '/klasse.js': ['klasse.js', 'text/javascript; charset=utf-8'],
  '/passend.js': ['passend.js', 'text/javascript; charset=utf-8'],
  '/sprache.js': ['sprache.js', 'text/javascript; charset=utf-8'],
  '/suche.js': ['suche.js', 'text/javascript; charset=utf-8'],
  '/suchmaske.js': ['suchmaske.js', 'text/javascript; charset=utf-8'],
  '/format.js': ['format.js', 'text/javascript; charset=utf-8'],
  '/daten.js': ['daten.js', 'text/javascript; charset=utf-8'],
  '/handel.js': ['handel.js', 'text/javascript; charset=utf-8'],
  '/item.js': ['item.js', 'text/javascript; charset=utf-8'],
  '/lootfilter.js': ['lootfilter.js', 'text/javascript; charset=utf-8'],
  '/lootregeln.js': ['lootregeln.js', 'text/javascript; charset=utf-8'],
  '/nachschlagen.js': ['nachschlagen.js', 'text/javascript; charset=utf-8'],
  '/plan.js': ['plan.js', 'text/javascript; charset=utf-8'],
  '/planer.js': ['planer.js', 'text/javascript; charset=utf-8'],
  '/pob.js': ['pob.js', 'text/javascript; charset=utf-8'],
  '/pruefer.js': ['pruefer.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};

const stats = new Stats(DATEN);
const katalog = new Katalog(DATEN, () => stats.woerterbuch());
const SPRACHEN = ['de', 'en'];
const klassen = Object.fromEntries(SPRACHEN.map((s) => [s, new Klassen(DATEN, s)]));
const boerse = new Boerse(DATEN);
const versionen = new Versionen();
const merkliste = new Merkliste(DATEN);
const suchen = new Suchen(DATEN);
const charaktere = new Charaktere(DATEN);
const lootfilter = new Lootfilter(DATEN);
const neversink = new NeverSink(DATEN);
const wissen = Object.fromEntries(SPRACHEN.map((s) => [s, new Wissen(DATEN, s)]));
const spracheAus = (url) => (url.searchParams.get('sprache') === 'en' ? 'en' : 'de');

class Anfragefehler extends Error {}

async function ligaAus(url) {
  const liga = url.searchParams.get('liga');
  if (!(await katalog.ligen()).some((l) => l.id === liga)) throw new Anfragefehler('Unbekannte Liga');
  return liga;
}

async function itemAus(liga, key) {
  const item = (await katalog.lade(liga)).items.find((i) => i.key === key);
  if (!item) throw new Anfragefehler('Item nicht gefunden');
  return item;
}

async function boersenId(liga, item) {
  if (item.art !== 'boerse') return null;
  const namen = await katalog.ladeNamen();
  return boerse.findeId(liga, namen.ids(item.name));
}

async function koerper(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Anfragefehler('JSON erwartet');
  let text = '';
  for await (const teil of req) {
    text += teil;
    if (text.length > 50_000) throw new Anfragefehler('Anfrage zu groß');
  }
  try { return JSON.parse(text); } catch { throw new Anfragefehler('Ungültiges JSON'); }
}

/** Preise, Einkaufszettel und Merkliste zu einem Filter verrechnen und ins Spiel legen. */
async function schreibeFilter({ liga, einstellungen }) {
  const e = pruefeEinstellungen(einstellungen);
  if (!(await katalog.ligen()).some((l) => l.id === liga)) throw new Error('Unbekannte Liga');
  const [k, namen, grundlage, { basen }, lizenz] = await Promise.all([katalog.lade(liga), katalog.ladeNamen(), neversink.stand(), wissen.de.alle(), readFile(path.join(WURZEL, 'lizenzen', 'NeverSink.txt'), 'utf8')]);
  if (!k.items.some((i) => i.art === 'boerse')) throw new Error('Gerade sind keine Preise da. Ohne sie kann der Filter nichts einordnen, versuch es gleich noch einmal.');
  const wuensche = wunschliste(await charaktere.alle(), await merkliste.alle(), liga, k.items);
  const regeln = baueRegeln({ einstellungen: e, items: k.items, grundlage, basen, wuensche, kennt: (n) => namen.ids(n).length > 0 });
  const kopf = [`Liga: ${liga}, Preise vom ${new Date(k.stand ?? Date.now()).toLocaleString('de-DE')}`, 'Diese Datei schreibt die App. Eigene Änderungen gehen beim nächsten Übernehmen verloren.',
    `Grundlage: NeverSink's Filter ${grundlage.version}, angepasst. https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2`, ...lizenz.trim().split(/\r?\n/)];
  return lootfilter.schreibe(alsText(regeln, { ...e, kopf }), e, { liga, preise: k.stand, wuensche, grundlage: grundlage.version });
}

const API = {
  'GET /api/start': async () => ({ ligen: await katalog.ligen(), kategorien: KATEGORIEN }),
  'GET /api/status': async () => boerse.status(),
  'GET /api/version': async () => versionen.stand(),
  'GET /api/katalog': async (url) => katalog.lade(await ligaAus(url)),
  'GET /api/tausch': async (url) => {
    const liga = await ligaAus(url);
    const menge = Number(url.searchParams.get('menge'));
    if (!(Number.isFinite(menge) && menge > 0)) throw new Anfragefehler('Menge muss größer als 0 sein');
    const [von, nach] = await Promise.all(['von', 'nach'].map((n) => itemAus(liga, url.searchParams.get(n))));
    const [vonId, nachId] = await Promise.all([boersenId(liga, von), boersenId(liga, nach)]);
    if (von.key === nach.key) throw new Anfragefehler('Bitte zwei verschiedene Items wählen');
    if (!vonId || !nachId) return { wege: [], urteil: 'keine-daten', ueber: null, knapp: false, boerse: boerse.status() };
    return { ...(await rechne(boerse, liga, vonId, nachId, menge)), boerse: boerse.status() };
  },
  'GET /api/merkliste': async () => merkliste.alle(),
  'PUT /api/merkliste': async (_url, req) => {
    const e = await koerper(req);
    try { return await merkliste.setze(e); } catch (f) { throw f.code ? f : new Anfragefehler(f.message); }
  },
  'GET /api/basen': async () => (await katalog.ladeNamen()).basen,
  'GET /api/handelsnamen': async () => {
    const { handel } = await katalog.ladeNamen();
    if (!Object.keys(handel.basen).length || !Object.keys(handel.uniques).length) throw new Error('Deutsche Namen fehlen');
    return handel;
  },
  'GET /api/klassen': async (url) => klassen[spracheAus(url)].alle(),
  'GET /api/wissen': async (url) => wissen[spracheAus(url)].alle(),
  'GET /api/charaktere': async () => charaktere.alle(),
  'PUT /api/charaktere': async (_url, req) => {
    const c = await koerper(req);
    try { return await charaktere.setze(c); } catch (f) { throw f.code ? f : new Anfragefehler(f.message); }
  },
  'DELETE /api/charaktere': async (url) => charaktere.entferne(url.searchParams.get('id')),
  'GET /api/build': async (url) => {
    const b = await holeBuild(url.searchParams.get('link') ?? '');
    if (!b) throw new Anfragefehler('Von dieser Seite kann die App keinen Build laden');
    return b;
  },
  'GET /api/pobdatei': async (url) => {
    const seit = url.searchParams.get('seit');
    return neuesterBuild(seit === null ? null : Number(seit) || 0);
  },
  'GET /api/lootfilter': async () => lootfilter.lies(),
  'GET /api/lootgrundlage': async () => neversink.stand(),
  'PUT /api/lootfilter': async (_url, req) => {
    const e = await koerper(req);
    try { return await lootfilter.merke(e); } catch (f) { throw f.code ? f : new Anfragefehler(f.message); }
  },
  'POST /api/lootfilter': async (_url, req) => {
    const e = await koerper(req);
    try { return await schreibeFilter(e); } catch (f) { throw f.code ? f : new Anfragefehler(f.message); }
  },
  'GET /api/stats': async () => stats.alle(),
  'GET /api/suchen': async () => suchen.alle(),
  'PUT /api/suchen': async (_url, req) => {
    const e = await koerper(req);
    try { return await suchen.setze(e); } catch (f) { throw f.code ? f : new Anfragefehler(f.message); }
  },
  'DELETE /api/suchen': async (url) => suchen.entferne(url.searchParams.get('name')),
  'DELETE /api/merkliste': async (url) => merkliste.entferne(url.searchParams.get('liga'), url.searchParams.get('key')),
};

const server = http.createServer(async (req, res) => {
  const sende = (status, typ, inhalt) => {
    res.writeHead(status, {
      'Content-Type': typ, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https://assets.poe.ninja https://web.poecdn.com https://repoe-fork.github.io; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    });
    res.end(inhalt);
  };
  const json = (status, daten) => sende(status, 'application/json; charset=utf-8', JSON.stringify(daten));
  try {
    // Nur Aufrufe an den eigenen Rechner zulassen (Schutz vor fremden Webseiten).
    if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return json(403, { fehler: 'Nicht erlaubt' });
    const url = new URL(req.url, `http://${req.headers.host}`);
    const herkunft = req.headers.origin;
    if (req.method !== 'GET' && herkunft && herkunft !== url.origin) return json(403, { fehler: 'Nicht erlaubt' });
    const seite = req.method === 'GET' && SEITEN[url.pathname];
    if (seite) return sende(200, seite[1], await readFile(path.join(WURZEL, 'public', seite[0])));
    const handler = API[`${req.method} ${url.pathname}`];
    if (!handler) return json(404, { fehler: 'Nicht gefunden' });
    return json(200, await handler(url, req));
  } catch (e) {
    if (e instanceof Anfragefehler) return json(400, { fehler: e.message });
    console.error(new Date().toLocaleString('de-DE'), req.method, req.url, e);
    return json(500, { fehler: e.message });
  }
});

const ADRESSE = `http://localhost:${PORT}`;
const oeffne = () => { if (process.argv.includes('--oeffnen')) spawn('explorer.exe', [ADRESSE], { detached: true, stdio: 'ignore' }).unref(); };

server.on('error', async (e) => {
  if (e.code === 'EADDRINUSE') {
    const laeuft = await fetch(`${ADRESSE}/api/status`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).then((s) => 'geladen' in s).catch(() => false);
    if (laeuft) { console.log('Die App läuft bereits.'); oeffne(); setTimeout(() => process.exit(0), 500); return; }
    console.error(`Der Anschluss ${PORT}, den die App auf diesem PC braucht, wird schon von einem anderen Programm benutzt. Oft hilft es, den PC neu zu starten.`);
  } else if (e.code === 'EACCES') console.error(`Windows hält den Anschluss ${PORT} gesperrt, den die App auf diesem PC braucht. Oft hilft es, den PC neu zu starten.`);
  else console.error(e);
  process.exit(1);
});

await boerse.starte();
server.listen(PORT, '127.0.0.1', () => {
  console.log(`PoE2-Markt läuft: ${ADRESSE}  (dieses Fenster schließen = beenden)`);
  oeffne();
  const lauf = () => boerse.aktualisiere().catch((e) => console.error('Börsenhistorie:', e));
  lauf();
  setInterval(lauf, 5 * 60_000);
});
