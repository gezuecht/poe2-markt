import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { deflateSync } from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { BASIS, Boerse, verdichte } from '../lib/boerse.mjs';
import { KATEGORIEN, Katalog, leitwaehrung, saeubere, spannen, wandleBoerse, wandleItems } from '../lib/katalog.mjs';
import { Merkliste, pruefeEintrag } from '../lib/merkliste.mjs';
import { holeJson, schreibeAtomar } from '../lib/netz.mjs';
import { Versionen, adressen, istNeuer } from '../lib/projekt.mjs';
import { bestaendigkeit, fasseZusammen, rechne, vergleiche } from '../lib/tausch.mjs';
import { baueStats } from '../lib/stats.mjs';
import { Suchen } from '../lib/suchen.mjs';
import { anfrage, istLeer, klassenZu, leereMaske, knappDaneben, passendeUniques, pruefeMaske, statPasst, suchlink } from '../public/suche.js';
import { baueWoerterbuch, namenslisten, Satzbau, uebersetze, verbinde } from '../lib/texte.mjs';
import { baueKlassen } from '../lib/klassen.mjs';
import { besteBasen, bewerte, levelplan, passendeFertigkeiten, uniquesFuerKlasse } from '../public/passend.js';
import { Charaktere } from '../lib/charaktere.mjs';
import { baueStatIndex, findeStat, gegenPlan, guete, liesItem, liesWare, liesWert, maskeZuItem, moeglich } from '../public/item.js';
import { holeBuild } from '../lib/build.mjs';
import { hinweise, kosten, leererCharakter, maskeFuerUnique, platzFuer, pruefeCharakter, vorschlag } from '../public/plan.js';
import { neuesterBuild } from '../lib/pobdatei.mjs';
import { alsSpieltext, bekannterCharakter, entpacke, istBuild, liesBuild, liesXml, maskeFuerBesseres, pobbinKennung, trageEin } from '../public/pob.js';
import { handelsadresse, setzeHandelsnamen } from '../public/handel.js';
import { EN, T, komma, statText, uebersetzt } from '../public/sprache.js';
import { Lootfilter, spielordner } from '../lib/lootfilter.mjs';
import { NeverSink, STUFEN, zerlege } from '../lib/neversink.mjs';
import { ARTEN, DATEINAME, MARKE, STRENGEN, alsText, baueRegeln, gemmenbereiche, leereEinstellungen, pruefeEinstellungen, werte, wunschliste } from '../public/lootregeln.js';
import { erreicht, handelslink, passt, suchtext, umgerechnet, zahl } from '../public/format.js';

const { divine: D, chaos: C, exalted: E } = BASIS;
const ordner = async (t) => { const o = await mkdtemp(path.join(os.tmpdir(), 'poe2-')); t.after(() => rm(o, { recursive: true, force: true })); return o; };
const markt = (a, b, va, vb, tief, hoch, league = 'L') => ({
  league, market_pair: [a, b], volume_traded: { [a]: va, [b]: vb },
  lowest_ratio: { [a]: tief[0], [b]: tief[1] }, highest_ratio: { [a]: hoch[0], [b]: hoch[1] },
});

test('verdichte: Kurs, Spanne und Märkte ohne Handel', () => {
  // Echte Werte vom 26.12.: 7.587.143 Chaos gegen 308.107 Divine
  const r = verdichte([markt(C, D, 7587143, 308107, [24, 1], [25, 1]), markt(C, E, 0, 5, [1, 1], [1, 1])]);
  assert.equal(r.L.length, 1);
  const [, , va, vb, tief, hoch] = r.L[0];
  assert.equal((va / vb).toFixed(2), '24.63');
  assert.equal(tief, 1 / 25);
  assert.equal(hoch, 1 / 24);
});

test('Börse: lädt, dreht Richtungen um, merkt sich Stunden', async (t) => {
  const daten = await ordner(t);
  let abrufe = 0;
  const abruf = async (url) => {
    abrufe++;
    const id = Number(url.split('/').pop());
    return { ok: true, json: async () => ({ next_change_id: id + 3600, markets: [markt(D, E, 10, 3400, [1, 300], [1, 377])] }) };
  };
  const b = new Boerse(daten, { stunden: 5, abruf });
  await b.starte();
  await b.aktualisiere();
  assert.equal(abrufe, 5);
  const vor = await b.reihe('L', D, E);
  const rueck = await b.reihe('L', E, D);
  assert.equal(vor.length, 5);
  assert.ok(vor[0].t < vor[4].t);
  assert.equal(vor[0].preis, 340);
  assert.ok(Math.abs(rueck[0].preis - 1 / 340) < 1e-12);
  assert.ok(rueck[0].tief < rueck[0].preis && rueck[0].preis < rueck[0].hoch);
  const neu = new Boerse(daten, { stunden: 5, abruf });
  await neu.starte();
  await neu.aktualisiere();
  assert.equal(abrufe, 5, 'vorhandene Stunden werden nicht erneut geladen');
  assert.equal((await neu.reihe('L', D, E)).length, 5);
});

test('Börse: unveröffentlichte Stunde wird nicht gespeichert, Störung stoppt', async (t) => {
  const daten = await ordner(t);
  let abrufe = 0;
  const b = new Boerse(daten, { stunden: 50, abruf: async (u) => { abrufe++; return { ok: true, json: async () => ({ next_change_id: Number(u.split('/').pop()), markets: [] }) }; } });
  await b.starte();
  await b.aktualisiere();
  assert.equal(b.status().geladen, 0);
  assert.ok(abrufe < 12);
  assert.match(b.status().fehler, /nicht veröffentlicht/);
});

test('Börse: beschädigte Datei wird neu geladen', async (t) => {
  const daten = await ordner(t);
  const abruf = async (u) => ({ ok: true, json: async () => ({ next_change_id: Number(u.split('/').pop()) + 3600, markets: [markt(D, E, 1, 300, [1, 300], [1, 300])] }) });
  const a = new Boerse(daten, { stunden: 2, abruf });
  await a.starte(); await a.aktualisiere();
  const [f] = await readdir(path.join(daten, 'boerse'));
  await writeFile(path.join(daten, 'boerse', f), 'kaputt');
  const b = new Boerse(daten, { stunden: 2, abruf });
  await b.starte();
  assert.equal((await b.reihe('L', D, E)).length, 1);
  await b.aktualisiere();
  assert.equal((await b.reihe('L', D, E)).length, 2);
});

const bein = (kurs, gehandeltVon = 1e6) => ({ kurs, tief: kurs * 0.9, hoch: kurs * 1.1, gehandeltVon, gehandeltNach: gehandeltVon * kurs });

test('Tausch: Umweg erst ab 3 % Vorteil', () => {
  const mit = vergleiche({ menge: 2, direkt: bein(10), umwege: [{ ueber: 'chaos', hin: bein(25), weiter: bein(0.44), bestand: { vorn: 3, von: 3 } }] });
  assert.equal(mit.urteil, 'umweg-lohnt');
  assert.equal(mit.ueber, 'chaos');
  assert.equal(mit.wege[0].ergebnis, 22);
  assert.ok(Math.abs(mit.wege[0].vorteil - 0.1) < 1e-9);
  const ohne = vergleiche({ menge: 2, direkt: bein(10), umwege: [{ ueber: 'chaos', hin: bein(25), weiter: bein(0.408), bestand: { vorn: 3, von: 3 } }] });
  assert.equal(ohne.urteil, 'direkt');
  assert.equal(ohne.ueber, null);
});

test('Tausch: dünner Umweg wird nicht empfohlen, fehlende Wege', () => {
  const r = vergleiche({ menge: 5, direkt: bein(10), umwege: [{ ueber: 'chaos', hin: bein(25), weiter: bein(1, 3), bestand: { vorn: 3, von: 3 } }] });
  assert.equal(r.urteil, 'direkt');
  assert.equal(r.wege.find((w) => w.ueber).knapp, true);
  assert.equal(vergleiche({ menge: 1, direkt: null, umwege: [{ ueber: 'chaos', hin: bein(2), weiter: bein(3) }] }).urteil, 'nur-umweg');
  assert.equal(vergleiche({ menge: 1, direkt: null, umwege: [{ ueber: 'chaos', hin: bein(2), weiter: null }] }).urteil, 'keine-daten');
});

test('Tausch: nur ein beständiger Vorteil wird empfohlen', () => {
  const p = (t, preis) => ({ t, preis });
  assert.deepEqual(bestaendigkeit([p(1, 10), p(2, 10), p(3, 10)], [p(1, 2), p(2, 2)], [p(1, 6), p(2, 5), p(3, 9)]), { vorn: 1, von: 2 });
  const urteil = (bestand) => vergleiche({ menge: 1, direkt: bein(10), umwege: [{ ueber: 'chaos', hin: bein(25), weiter: bein(0.5), bestand }] }).urteil;
  assert.equal(urteil({ vorn: 3, von: 3 }), 'umweg-lohnt');
  assert.equal(urteil({ vorn: 2, von: 3 }), 'direkt');
  assert.equal(urteil({ vorn: 1, von: 1 }), 'direkt');
});

test('Katalog: Ligen mit Exalted als Leitwährung', () => {
  assert.deepEqual(leitwaehrung({ primary: 'exalted', rates: { divine: 0.005, chaos: 0.1 } }), { faktor: 0.005, kurse: { divine: 1, exalted: 200, chaos: 20 } });
  assert.equal(leitwaehrung({ primary: 'divine', rates: { exalted: 340, chaos: 25 } }).faktor, 1);
  assert.equal(leitwaehrung({ primary: 'exalted', rates: {} }), null);
});

test('Tausch: mengengewichtet und nur mit den letzten 3 Stunden', async () => {
  assert.equal(fasseZusammen([]), null);
  const z = fasseZusammen([{ menge: 1, gegen: 10, tief: 9, hoch: 11 }, { menge: 9, gegen: 180, tief: 18, hoch: 22 }]);
  assert.equal(z.kurs, 19);
  const T = 3600 * 1000;
  const p = (t, preis) => ({ t, preis, menge: 10, gegen: 10 * preis, tief: preis, hoch: preis });
  const boerse = { letzteStunde: () => T, reihe: async (_l, a, b) => (a === D && b === 'X' ? [p(T - 3 * 3600, 999), p(T - 7200, 4), p(T, 4)] : []) };
  const r = await rechne(boerse, 'L', D, 'X', 2);
  assert.equal(r.wege.length, 1);
  assert.equal(r.wege[0].ergebnis, 8);
});

const namen = { deutsch: (n) => ({ 'Divine Orb': 'Göttliche Sphäre' }[n] ?? null) };

test('Projektseite: Adressen und Versionen', async () => {
  assert.deepEqual(adressen('https://github.com/Wer/poe2-markt'), { seite: 'https://github.com/Wer/poe2-markt', preise: 'https://wer.github.io/poe2-markt/preise' });
  for (const x of [undefined, '', 'https://example.org/a/b', 'https://github.com/nur-konto']) assert.deepEqual(adressen(x), { seite: null, preise: null });
  assert.ok(istNeuer('0.10.0', '0.9.1') && istNeuer('1.0', '0.9.9'));
  assert.ok(!istNeuer('0.2.0', '0.2.0') && !istNeuer('0.1.9', '0.2.0') && !istNeuer('kaputt', '0.2.0'));
  let anfragen = 0;
  const mit = (ort) => new Versionen({ seite: 'https://github.com/w/p', version: '0.2.0', abruf: async () => { anfragen++; return new Response(null, { status: ort ? 302 : 404, headers: ort ? { location: ort } : {} }); } });
  const v = mit('https://github.com/w/p/releases/tag/v0.3.0');
  assert.deepEqual(await v.stand(), { version: '0.2.0', neu: '0.3.0', laden: 'https://github.com/w/p/releases/latest/download/PoE2-Markt-Installer.exe' });
  await v.stand();
  assert.equal(anfragen, 1); // merkt sich die Antwort
  for (const ort of ['https://github.com/w/p/releases/tag/v0.2.0', 'https://github.com/w/p/releases', null]) assert.equal((await mit(ort).stand()).neu, null);
  const privat = new Versionen({ seite: null, version: '0.2.0', abruf: () => assert.fail('private App fragt nicht') });
  assert.deepEqual(await privat.stand(), { version: '0.2.0', neu: null, laden: null });
  const ohneNetz = new Versionen({ seite: 'https://github.com/w/p', version: '0.2.0', abruf: async () => { throw new Error('kein Netz'); } });
  assert.equal((await ohneNetz.stand()).neu, null);
});

test('Katalog: Preise aus dem Sammelstand der Projektseite', async (t) => {
  const core = { primary: 'divine', rates: { exalted: 100, chaos: 50 }, items: [] };
  const kategorien = { Currency: { geholt: Date.now() - 60_000, daten: { core, items: [{ id: 'x', name: 'Exalted Orb' }], lines: [{ id: 'x', primaryValue: 0.01 }] } },
    Runes: { geholt: Date.now() - 50 * 60_000, daten: { core, items: [{ id: 'r', name: 'Alte Rune' }], lines: [{ id: 'r', primaryValue: 2 }] } } };
  for (const { id } of KATEGORIEN) kategorien[id] ??= { geholt: Date.now(), daten: { core, items: [], lines: [] } };
  const abrufe = [];
  const server = http.createServer((req, res) => { abrufe.push(req.url); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(req.url === '/ligen.json' ? { geholt: Date.now(), daten: [{ id: 'HC Test', name: 'HC Test' }] } : { kategorien })); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); t.after(() => server.close());
  const k = new Katalog(await ordner(t), undefined, `http://127.0.0.1:${server.address().port}`);
  k.namen = { deutsch: () => null, ids: () => [] }; // ohne Namenslisten aus dem Netz
  assert.deepEqual(await k.ligen(), [{ id: 'HC Test', name: 'HC Test' }]);
  const r = await k.lade('HC Test');
  assert.deepEqual(abrufe, ['/ligen.json', '/HC_Test.json']); // eine Datei statt 24 Anfragen
  assert.deepEqual(r.items.map((i) => [i.name, i.preis]), [['Exalted Orb', 0.01], ['Alte Rune', 2]]);
  assert.equal(r.kurse.exalted, 100);
  assert.equal(r.stand, kategorien.Runes.geholt); // der älteste Teil zählt
  assert.deepEqual(r.fehler, []);
});

test('Katalog: Fällt der Sammelstand aus, kommen die Preise direkt, ohne Netz bleibt der alte', async (t) => {
  const core = { primary: 'divine', rates: { exalted: 100, chaos: 50 }, items: [] };
  const antwort = (name) => ({ core, items: [{ id: 'x', name }], lines: [{ id: 'x', primaryValue: 1 }] });
  const alt = Date.now() - 61 * 60_000;
  let lage; const abrufe = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const direkt = String(url).startsWith('https://poe.ninja/'); abrufe.push(direkt ? 'direkt' : 'seite');
    if (lage === 'aus' && !direkt) return new Response('', { status: 404 });
    if (lage === 'ohneNetz' && direkt) throw new TypeError('fetch failed');
    if (String(url).endsWith('ligen.json')) return Response.json({ geholt: alt, daten: [{ id: 'Alt', name: 'Alt' }] });
    if (String(url).endsWith('/leagues')) return Response.json([{ id: 'Neu', name: 'Neu' }]);
    const nochFrisch = lage === 'teils' ? { Runes: { geholt: Date.now(), daten: antwort('Frische Rune') } } : {};
    return Response.json(direkt ? antwort('Direkt') : { kategorien: { Currency: { geholt: alt, daten: antwort('Gesammelt') }, ...nochFrisch } });
  });
  const lauf = async (l) => {
    lage = l; abrufe.length = 0;
    const k = new Katalog(await ordner(t), undefined, 'https://wer.github.io/p/preise'); k.namen = { deutsch: () => null, ids: () => [] };
    const [liga] = await k.ligen(); const r = await k.lade(liga.id);
    return { liga: liga.id, name: r.items[0].name, direkt: abrufe.filter((a) => a === 'direkt').length, alt: r.fehler.some((f) => f.alterStand) };
  };
  const alle = KATEGORIEN.length + 1; // alle Kategorien und die Ligen
  assert.deepEqual(await lauf('veraltet'), { liga: 'Neu', name: 'Direkt', direkt: alle, alt: false });
  assert.deepEqual(await lauf('teils'), { liga: 'Neu', name: 'Direkt', direkt: alle - 1, alt: false }, 'nur was fehlt, kommt direkt');
  assert.deepEqual(await lauf('aus'), { liga: 'Neu', name: 'Direkt', direkt: alle, alt: false });
  assert.deepEqual(await lauf('ohneNetz'), { liga: 'Alt', name: 'Gesammelt', direkt: alle, alt: true });
});

test('Katalog: Umwandlung und Klammern', () => {
  assert.equal(saeubere('Has (1-2) [Charm] Slots, [Flask|Flasks]'), 'Has (1-2) Charm Slots, Flasks');
  const b = wandleBoerse({ items: [{ id: 'divine', name: 'Divine Orb', image: 'x' }], lines: [{ id: 'divine', primaryValue: 1 }, { id: 'fehlt', primaryValue: 1 }] }, { id: 'Currency' }, namen);
  assert.equal(b.length, 1);
  assert.equal(b[0].de, 'Göttliche Sphäre');
  const [i] = wandleItems({ lines: [{ id: 7, name: 'Voices', baseType: 'Sapphire', corrupted: true, primaryValue: 437, listingCount: 41 }] }, { id: 'UniqueJewels' }, namen);
  assert.equal(i.zusatz, 'verderbt');
  assert.equal(i.basis, 'Sapphire');
});

test('Format: Suche, Einheiten, Wunschpreis, Handelslink', () => {
  const kurse = { divine: 1, exalted: 340, chaos: 25 };
  const such = suchtext({ name: 'Divine Orb', de: 'Göttliche Sphäre' });
  assert.ok(passt(such, 'sphare gott') && passt(such, 'DIVINE') && !passt(such, 'chaos'));
  assert.equal(umgerechnet(2, 'auto', kurse).einheit, 'divine');
  assert.equal(umgerechnet(0.1, 'auto', kurse).einheit, 'chaos');
  assert.equal(umgerechnet(0.01, 'auto', kurse).einheit, 'exalted');
  assert.deepEqual([7743, 0.002927, 12.34, 0].map(zahl), ['7.743', '0,00293', '12,3', '0']);
  const w = { ziel: 50, richtung: 'unter', waehrung: 'chaos' };
  assert.equal(erreicht(w, { preis: 2 }, kurse), true);
  assert.equal(erreicht(w, { preis: 2.1 }, kurse), false);
  assert.equal(erreicht({ ...w, richtung: 'ueber' }, { preis: 2.1 }, kurse), true);
  assert.equal(erreicht({ ...w, ziel: null }, { preis: 2 }, kurse), null);
  const q = (i) => JSON.parse(new URL(handelslink('Liga A', i)).searchParams.get('q')).query;
  assert.deepEqual(q({ name: 'Voices', basis: 'Sapphire', verderbt: true }), { status: { option: 'securable' }, type: 'Sapphire', name: 'Voices', filters: { misc_filters: { filters: { corrupted: { option: 'true' } } } } });
  assert.equal(q({ name: 'Ritual Tablet', basis: null, zusatz: 'Rare' }).filters.type_filters.filters.rarity.option, 'rare');
});

test('Merkliste: prüft, ersetzt, löscht, bewahrt defekte Datei', async (t) => {
  assert.throws(() => pruefeEintrag({ key: 'a', liga: 'L', name: 'A', ziel: -1, richtung: 'unter', waehrung: 'divine' }));
  assert.throws(() => pruefeEintrag({ key: 'a', liga: 'L', name: 'A', ziel: 1, richtung: 'unter', waehrung: 'euro' }));
  const daten = await ordner(t);
  const m = new Merkliste(daten);
  const e = (key, ziel) => ({ key, liga: 'L', name: key, ziel, richtung: 'unter', waehrung: 'divine' });
  await Promise.all([m.setze(e('a', 1)), m.setze(e('b', 2)), m.setze(e('a', 3))]);
  assert.deepEqual((await m.alle()).map((x) => [x.key, x.ziel]), [['a', 3], ['b', 2]]);
  await m.entferne('L', 'a');
  assert.equal((await new Merkliste(daten).alle()).length, 1);
  await writeFile(path.join(daten, 'merkliste.json'), '{kaputt');
  assert.deepEqual(await m.alle(), []);
  const rest = (await readdir(daten)).find((f) => f.includes('.defekt-'));
  assert.equal(await readFile(path.join(daten, rest), 'utf8'), '{kaputt');
});

const wille = { text: '# zu Wille', en: '# to Spirit', art: 'explicit', ids: ['explicit.stat_1', 'explicit.stat_2'], weitere: ['fractured.stat_1'], min: null, max: null };
const leben = { text: '# zu maximalem Leben', en: '# to maximum Life', art: 'explicit', ids: ['explicit.stat_3'], weitere: [], min: 80, max: null };

test('Stats: deutsche Texte, gleiche Texte zusammengefasst', () => {
  const f = (string, condition = [{}]) => ({ string, condition });
  const t = (id, type, text) => ({ id, type, text });
  const en = [
    { ids: ['s'], English: [f('{0} to [Spirit|Spirit]')], trade_stats: [t('explicit.a', 'explicit', '# to Spirit'), t('fractured.a', 'fractured', '# to Spirit')] },
    { ids: ['l'], English: [f('{0} to [Spirit]')], trade_stats: [t('explicit.b', 'explicit', '# to Spirit')] },
    { ids: ['v'], English: [f('{0}% increased Speed', [{ min: 1 }]), f('{0}% reduced Speed', [{ max: -1 }])], trade_stats: [t('explicit.c', 'explicit', '#% increased Speed')] },
    { ids: ['ohne'], English: [f('x')] },
  ];
  const de = [{ ids: ['s'], German: [f('{0} zu Wille')] }, { ids: ['v'], German: [f('{0}% erhöhtes Tempo', [{ min: 1 }]), f('{0}% verringertes Tempo', [{ max: -1 }])] }];
  assert.deepEqual(baueStats(verbinde(en, de)), [
    { art: 'explicit', de: '# zu Wille', en: '# to Spirit', ids: ['explicit.a', 'explicit.b'], weitere: ['fractured.a'] },
    { art: 'explicit', de: '#% erhöhtes Tempo', en: '#% increased Speed', ids: ['explicit.c'], weitere: [] },
  ]);
});

test('Stats: Mehrzahl, verringerte Werte und der Text der Tafeln gehören zur selben Eigenschaft', () => {
  const f = (string, condition = [{}], index_handlers = [[]]) => ({ string, condition, index_handlers });
  const t = (id, text) => ({ id, type: 'explicit', text });
  const paar = (ids, en, de, trade_stats) => ({ ids, English: en, German: de, trade_stats });
  const eins = [{ min: 1, max: 1 }];
  const l = baueStats([
    paar(['p'], [f('{0}% increased Packs in Map', [{ min: 1 }])], [f('{0}% mehr Gruppen in der Karte', [{ min: 1 }])], [t('explicit.p', '#% increased Packs in Map')]),
    paar(['p'], [f('{0}% increased Packs in Area', [{ min: 1 }])], [f('{0}% mehr Gruppen im Gebiet', [{ min: 1 }])], [t('explicit.p', '#% increased Packs in Area')]),
    paar(['c'], [f('Has {0} [Charm] Slot', eins), f('Has {0} [Charm] Slots', [{ min: 2 }])], [f('Hat {0} Phiolen-Platz', eins), f('Hat {0} Phiolen-Plätze', [{ min: 2 }])], [t('explicit.c', 'Has # Charm Slot')]),
    paar(['b'], [f('Loads an additional bolt', eins), f('Loads {0} additional bolts', [{ min: 2 }])], [f('Lädt einen zusätzlichen Bolzen', eins), f('Lädt {0} zusätzliche Bolzen', [{ min: 2 }])], [t('explicit.b', 'Loads an additional bolt')]),
    paar(['r'], [f('Penetrates {0}% Resistance', [{ min: 1 }]), f('Resistance is {0}% higher', [{ max: -1 }], [['negate']])], null, [t('explicit.r', 'Penetrates #% Resistance')]),
    paar(['j', 'n'], [f('Blood of {1}', [...eins, {}]), f('Deeds of {1}', [{ min: 2, max: 2 }, {}])], null, [t('explicit.j|2', 'Deeds of #')]),
  ]);
  assert.deepEqual(l.map((s) => [s.de ?? s.en, s.ids.join()]), [['#% mehr Gruppen in der Karte', 'explicit.p'], ['Hat # Phiolen-Platz', 'explicit.c'], ['Lädt einen zusätzlichen Bolzen', 'explicit.b'], ['Penetrates #% Resistance', 'explicit.r'], ['Deeds of #', 'explicit.j|2']]);
  const index = baueStatIndex(l);
  const lies = (z) => { const e = findeStat(z, 'explicit', index); return e && [e.stat.ids[0], e.wert]; };
  assert.deepEqual(['7% increased Packs in Map', '7% mehr Gruppen im Gebiet', 'Has 2 Charm Slots', 'Hat 3 Phiolen-Plätze', 'Loads 2 additional bolts', 'Lädt einen zusätzlichen Bolzen', 'Resistance is 9% higher', 'Blood of 5'].map(lies),
    [['explicit.p', 7], ['explicit.p', 7], ['explicit.c', 2], ['explicit.c', 3], ['explicit.b', null], ['explicit.b', null], ['explicit.r', -9], null]);
});

test('Stats: Der genaue Text geht vor, auch wenn die Tafeln dieselbe Kennung anders nennen', () => {
  const paar = (id, en, trade) => ({ ids: [id], English: [{ string: en, condition: [{}], index_handlers: [[]] }], German: null, trade_stats: trade.map((x) => ({ id: `explicit.${x}`, type: 'explicit', text: en.replace('{0}', '#') })) });
  for (const kennungen of [['person', 'karte'], ['karte', 'person']]) {
    const index = baueStatIndex(baueStats([paar('m', '{0}% increased Experience gain in Map', ['karte']), paar('e', '{0}% increased Experience gain', kennungen)]));
    const ids = (z) => findeStat(z, 'explicit', index).stat.ids;
    assert.deepEqual(ids('20% increased Experience gain').toSorted(), ['explicit.karte', 'explicit.person']);
    assert.deepEqual(ids('20% increased Experience gain in Map'), ['explicit.karte']);
  }
});

test('Suche: Anfrage an die Handelsseite, Preis und Handelsart', () => {
  const m = { ...leereMaske(), art: 'armour.chest', seltenheit: 'unique', werte: { bedarf: { min: null, max: 25 } }, preis: { max: 2, waehrung: 'divine' }, stats: [wille, leben] };
  const { query } = anfrage(m);
  assert.deepEqual(query.status, { option: 'securable' });
  assert.deepEqual(query.filters, {
    type_filters: { filters: { category: { option: 'armour.chest' }, rarity: { option: 'unique' } } },
    req_filters: { filters: { lvl: { max: 25 } } }, trade_filters: { filters: { price: { max: 2, option: 'divine' } } },
  });
  assert.deepEqual(anfrage({ ...m, preis: { max: 50, waehrung: '' } }).query.filters.trade_filters.filters.price, { max: 50 }, 'beliebige Währung');
  assert.equal(anfrage({ ...m, handel: 'online' }).query.status.option, 'online');
  assert.equal(anfrage({ ...m, handel: undefined }).query.status.option, 'securable', 'ältere gespeicherte Suchen');
  assert.throws(() => pruefeMaske({ ...m, handel: 'quatsch' }));
  assert.deepEqual(query.stats.map((g) => [g.type, g.value?.min, g.filters.map((f) => f.id)]), [['and', undefined, ['explicit.stat_3']], ['count', 1, ['explicit.stat_1', 'explicit.stat_2']]]);
  assert.deepEqual(query.stats[0].filters[0].value, { min: 80 });
  assert.equal(anfrage({ ...m, alleHerkunft: true }).query.stats[1].filters.length, 3);
  assert.deepEqual(anfrage({ ...m, mindestens: 1 }).query.stats.map((g) => [g.type, g.value.min, g.filters.length]), [['count', 1, 3]]);
  const url = new URL(suchlink('Liga A', { ...leereMaske(), gegenstand: { name: 'Voices', typ: 'Sapphire', text: 'Voices' } }));
  assert.equal(url.pathname, '/trade2/search/poe2/Liga%20A');
  assert.equal(JSON.parse(url.searchParams.get('q')).query.name, 'Voices');
});

test('Suche: prüft Eingaben', () => {
  assert.ok(istLeer(leereMaske()));
  assert.ok(istLeer({ ...leereMaske(), werte: { dps: { min: null, max: null } } }));
  assert.ok(!istLeer({ ...leereMaske(), art: 'jewel' }));
  assert.throws(() => pruefeMaske({ ...leereMaske(), werte: { dps: { min: 5, max: 1 } } }), /größer/);
  assert.throws(() => pruefeMaske({ ...leereMaske(), stats: [{ ...leben, ids: ['"><x'] }] }));
  assert.throws(() => pruefeMaske({ ...leereMaske(), art: 'quatsch' }));
  assert.throws(() => pruefeMaske(null));
});

test('Suche: Werte in Eigenschaften', () => {
  const s = (en, min = null, max = null) => ({ en, min, max });
  assert.ok(statPasst('+(30-40) to Spirit', s('# to Spirit', 40)));
  assert.ok(!statPasst('+(30-40) to Spirit', s('# to Spirit', 41)));
  assert.ok(!statPasst('+(30-40) to Spirit', s('# to Spirit', null, 29)));
  assert.ok(!statPasst('+24 to Spirit while you have at least 200 Strength', s('# to Spirit')));
  assert.ok(statPasst('Adds (1-3) to (7-9) Fire Damage', s('Adds # to # Fire Damage', 6)));
  assert.ok(!statPasst('Adds (1-3) to (7-9) Fire Damage', s('Adds # to # Fire Damage', 7)));
  assert.ok(statPasst('-(20-10)% to Fire Resistance', s('#% to Fire Resistance', -15, 0)));
  assert.ok(statPasst('A\nB', s('A / B')));
});

test('Suche: Level 25, einzigartige Körperrüstung mit Wille', () => {
  const u = (name, klasse, stufe, mod, preis = 1, verderbt = false) => ({ name, basis: 'B', klasse, stufe, preis, verderbt, mods: { implizit: [], explizit: [{ text: mod }] } });
  const l = [u('A', 'Body Armour', 0, '+100 to Spirit', 2), u('B', 'Body Armour', 26, '+50 to Spirit'), u('C', 'Body Armour', 11, '+50 to maximum Life'), u('D', 'Helmet', 5, '+50 to Spirit'), u('E', 'Body Armour', 25, '+50 to Spirit', 1, true)];
  const m = { ...leereMaske(), art: 'armour.chest', seltenheit: 'unique', werte: { bedarf: { min: null, max: 25 } }, stats: [wille] };
  const namenVon = (x) => passendeUniques(l, { ...m, ...x }, { divine: 1, chaos: 25 }).map((i) => i.name);
  assert.deepEqual(namenVon({}).sort(), ['A', 'E']);
  assert.deepEqual(namenVon({ art: 'armour' }).sort(), ['A', 'D', 'E']);
  assert.deepEqual(namenVon({ verderbt: 'false' }), ['A']);
  assert.deepEqual(namenVon({ preis: { max: 25, waehrung: 'chaos' } }), ['E']);
  assert.deepEqual(namenVon({ stats: [wille, leben], mindestens: 1 }).sort(), ['A', 'E']);
  assert.equal(passendeUniques(l, { ...m, seltenheit: 'rare' }, {}), null);
});

test('Suche: DPS und andere Werte sieben auch die Unique-Liste', () => {
  const p = (text, optional = false) => ({ text, optional });
  const hammer = spannen([p('[Physical] Damage: (122-153)-(254-316)'), p('Attacks per Second: 1.2'), p('[Critical|Critical Hit] Chance: 5%')]);
  assert.deepEqual([hammer.dps, hammer.pdps, hammer.edps, hammer.crit], [[225.6, 281.4], [225.6, 281.4], undefined, [5, 5]]);
  // Runen zählen nur beim Höchstwert, und nur das stärkste Element: (20+34)/2 + (18+30)/2 bzw. (2+60)/2
  const agnar = spannen([p('Physical Damage: (15-20)-(25-34)'), p('Cold Damage: (3-18)-(5-30)', true), p('Lightning Damage: (1-2)-(30-60)', true), p('Chaos Damage: 19-29', true), p('Attacks per Second: (1.25-1.5)')]);
  assert.deepEqual([agnar.dps, agnar.pdps, agnar.edps], [[25, 87], [25, 40.5], [0, 46.5]]);
  assert.deepEqual(spannen([p('Armour: (294-401)'), p('Energy Shield: 10', true), p('Runic Ward: 5')]), { ruestung: [294, 401], schild: [0, 10], runenschutz: [5, 5] });
  assert.deepEqual(spannen(undefined), {});
  const u = (name, sp, mod = 'X') => ({ name, basis: 'B', klasse: 'Two Hand Mace', stufe: 1, preis: 1, verderbt: false, spannen: sp, mods: { implizit: [], explizit: [{ text: mod }] } });
  const l = [u('stark', hammer), u('schwach', agnar), u('Stab ohne Angriff', {}), u('Zepter', {}, '+(30-40) to Spirit')];
  const mit = (werte) => passendeUniques(l, { ...leereMaske(), werte }, {}).map((i) => i.name);
  assert.deepEqual(mit({ dps: { min: 200, max: null } }), ['stark']);
  assert.deepEqual(mit({ dps: { min: 80, max: null } }), ['stark', 'schwach'], 'der Wert ist möglich');
  assert.deepEqual(mit({ dps: { min: null, max: 100 } }), ['schwach']);
  assert.deepEqual(mit({ spirit: { min: 35, max: null } }), ['Zepter']);
  assert.equal(mit({ qualitaet: { min: 10, max: null } }).length, 4, 'hängt vom einzelnen Stück ab');
  assert.deepEqual(mit({ gemlevel: { min: 10, max: null } }), []);
  const nah = (werte, rest = {}) => knappDaneben(l, { ...leereMaske(), werte, ...rest }, {}).map((i) => i.name);
  assert.deepEqual(nah({ dps: { min: 400, max: null } }), ['stark', 'schwach'], 'die nächsten zuerst, ohne Schaden gar nicht');
  assert.deepEqual(nah({ dps: { min: 200, max: null } }), ['schwach'], 'was passt, steht schon in der Liste');
  assert.deepEqual([nah({ dps: { min: null, max: 10 } }), nah({}), nah({ dps: { min: 400, max: null } }, { seltenheit: 'rare' })], [[], [], []]);
  assert.deepEqual(nah({ dps: { min: 400, max: null }, crit: { min: 10, max: null } }), ['stark'], 'der schlechteste Wert zählt');
});

test('Gespeicherte Suchen: speichern, ersetzen, löschen', async (t) => {
  const s = new Suchen(await ordner(t));
  await assert.rejects(s.setze({ name: ' ', maske: leereMaske() }));
  await s.setze({ name: 'Rüstung', maske: { ...leereMaske(), art: 'armour' } });
  await s.setze({ name: 'Rüstung', maske: { ...leereMaske(), art: 'armour.chest' } });
  assert.deepEqual((await s.alle()).map((x) => x.maske.art), ['armour.chest']);
  assert.deepEqual(await s.entferne('Rüstung'), []);
});

test('Texte: Eigenschaften übersetzen', () => {
  const f = (string, condition = [{}]) => ({ string, condition });
  const en = [
    { ids: ['a'], English: [f('{0} to [Spirit|Spirit]')] }, { ids: ['b'], English: [f('{0}% increased Attack Speed per 10 [Dexterity]')] },
    { ids: ['c'], English: [f('Adds {0} to {1} Damage')] }, { ids: ['d'], English: [f('{0}% increased X', [{ min: 1 }]), f('{0}% reduced X', [{ max: -1 }])] },
  ];
  const de = [
    { ids: ['a'], German: [f('{0} zu Wille')] }, { ids: ['b'], German: [f('{0}% erhöhte Angriffsgeschwindigkeit pro 10 Geschick')] },
    { ids: ['c'], German: [f('Schaden: {1} statt {0}')] }, { ids: ['d'], German: [f('{0}% erhöhtes X', [{ min: 1 }]), f('{0}% verringertes X', [{ max: -1 }])] },
  ];
  const b = baueWoerterbuch(verbinde(en, de));
  assert.equal(uebersetze('+(30-40) to [Spirit|Spirit]', b), '+(30-40) zu Wille');
  assert.equal(uebersetze('1.5% increased Attack Speed per 10 Dexterity', b), '1,5% erhöhte Angriffsgeschwindigkeit pro 10 Geschick');
  assert.equal(uebersetze('Adds (1-2) to 9 Damage', b), 'Schaden: 9 statt (1-2)');
  assert.equal(uebersetze('5% reduced X', b), '5% verringertes X');
  assert.equal(uebersetze('Something else', b), null);
});

test('Texte: Namen in Sätzen kommen aus der Liste des Spiels', () => {
  const namen = namenslisten({ gemme: { type: 'relational', values: { 1: 'Archmage', 2: '[Ball|Fire Ball]', 3: 'Twice', 4: 'Twice' } }, minute: { type: 'int', divisor: 60 } }, { gemme: { values: { 1: 'Erzmagier', 2: '[Ball|Feuerball]', 3: 'Einmal', 4: 'Zweimal' } } });
  const satz = (string, index_handlers) => [{ string, condition: [{}, {}], index_handlers }];
  const b = baueWoerterbuch([
    { ids: ['s', 't'], English: satz('+{0} to Level of all {1} Skills', [[], ['gemme']]), German: satz('+{0} zur Stufe aller {1} Fertigkeiten', [[], ['gemme']]) },
    { ids: ['m'], English: satz('{0} to maximum Mana', [[]]), German: satz('{0} zu maximalem Mana', [[]]) },
  ], namen);
  const u = (t) => uebersetze(t, b);
  assert.equal(u('+(1-2) to Level of all Archmage Skills'), '+(1-2) zur Stufe aller Erzmagier Fertigkeiten');
  assert.equal(u('+1 to Level of all [Ball|Fire Ball] Skills'), '+1 zur Stufe aller Feuerball Fertigkeiten');
  assert.equal(u('+1 to Level of all Twice Skills'), null, 'mehrdeutige Namen nicht raten');
  assert.equal(u('+1 to Level of all Unheard Of Skills'), null, 'unbekannte Namen nicht raten');
  assert.equal(u('Small Passive Skills in Radius also grant +8 to maximum Mana'), 'Kleine Passive im Radius gewähren auch: +8 zu maximalem Mana');
  assert.equal(u('Notable Passive Skills in Radius also grant something else'), null);
});

test('Texte: feste Zahlen müssen genau stimmen', () => {
  const paar = (en, de) => ({ ids: [en], English: [{ string: en, condition: [{}] }], German: [{ string: de, condition: [{}] }] });
  const b = baueWoerterbuch([
    paar('25% chance to Bleed', '25% Chance auf Bluten'), paar('{0}% chance to Bleed', '{0}% Chance auf Bluten'),
    paar('{0}% Speed per 20 [Dexterity]', '{0}% Tempo pro 20 Geschick'), paar('{0}% Speed per 10 [Dexterity]', '{0}% Tempo pro 10 Geschick'),
    paar('Spread within 1.5 metres for 0.5 seconds', 'Verbreitet 1 Sekunde innerhalb von 0.5 Metern'), paar('{0}% Damage per 5 Dexterity', '{0}% Schaden pro 10 Geschick'),
  ]);
  const u = (t) => uebersetze(t, b);
  assert.deepEqual(['25% chance to Bleed', '50% chance to Bleed', '(15-25)% chance to Bleed'].map(u), ['25% Chance auf Bluten', '50% Chance auf Bluten', '(15-25)% Chance auf Bluten']);
  assert.deepEqual(['1% Speed per 10 Dexterity', '2% Speed per 20 Dexterity', '3% Speed per 30 Dexterity'].map(u), ['1% Tempo pro 10 Geschick', '2% Tempo pro 20 Geschick', null]);
  assert.deepEqual(['Spread within 1.5 metres for 0.5 seconds', '4% Damage per 5 Dexterity'].map(u), [null, null], 'veraltete deutsche Sätze mit anderen Zahlen');
});

test('Texte: Stat-Werte ausschreiben', () => {
  const liste = [
    { ids: ['r'], German: [{ string: '{0} pro Sekunde', condition: [{}], format: ['#'], index_handlers: [['minute']] }] },
    { ids: ['m'], German: [{ string: '{0}% mehr', condition: [{ min: 1 }], format: ['+#'], index_handlers: [[]] }, { string: '{0}% weniger', condition: [{ max: -1 }], format: ['#'], index_handlers: [['negate']] }] },
    { ids: ['x'], German: [{ string: '{0}', condition: [{}], format: ['#'], index_handlers: [['unbekannt']] }] },
  ];
  const s = new Satzbau([liste], 'German', { minute: { type: 'int', divisor: 60, precision: 1 }, negate: { type: 'int', multiplier: -1 }, unbekannt: { type: 'relational' } });
  assert.deepEqual(s.schreibe({ r: 90, m: -15, x: 1, fehlt: 2 }), { texte: ['1,5 pro Sekunde', '15% weniger'], fehlen: ['x', 'fehlt'] });
  assert.deepEqual(s.schreibe({ m: 5 }).texte, ['+5% mehr']);
});

test('Klassen: Fertigkeiten, Level und Aufstiegsklassen', () => {
  const g = (name, extra = {}) => ({ base_item: { display_name: name, release_state: 'released' }, gem_type: 'active', crafting_level: 9, crafting_types: ['Primal'], grants_skills: [name], tags: ['grants_active_skill', 'fire'], recommended_supports: ['S', 'L'], icon_dds_file: 'Art/2DArt/SkillIcons/4k/A B.dds', ...extra });
  const gemmen = { A: g('Oil Barrage'), B: g('Kommt noch', { crafting_types: ['Axe'] }), S: g('Stütze', { gem_type: 'support', crafting_level: 2 }), L: g('Lineage', { gem_type: 'support', is_lineage: true }) };
  const d = baueKlassen({
    charaktere: [{ name: 'Druid' }], charaktereDe: [{ name: 'Druide' }], gemmen, gemmenDe: { ...gemmen, A: g('Öl-Sperrfeuer') }, fertigkeitenText: { 'Öl-Sperrfeuer': { active_skill: { description: 'Speit [Oil|Öl].' } } },
    aufstieg: { Druid1: { name: 'Oracle' }, Druid2: { name: '[DNT] X' }, Druid3: { name: 'Y', disabled: true } }, aufstiegDe: { Druid1: { name: 'Orakel', flavour_text: 'Hm' } },
    baumText: { passives: { p: { ascendancy: 'Druid1', is_notable: true, name: 'Talent', stats: {} }, q: { ascendancy: 'Druid1', is_notable: false, name: 'klein', stats: {} } } }, satzbau: { schreibe: () => ({ texte: ['Text'] }) },
  });
  assert.deepEqual(d.klassen.map((k) => [k.de, k.aufstieg.map((a) => [a.de, a.talente.length])]), [['Druide', [['Orakel', 1]]]]);
  assert.deepEqual(d.fertigkeiten.map((f) => [f.de, f.level, f.text, f.tags, f.helfer]), [['Öl-Sperrfeuer', 31, 'Speit Öl.', ['fire'], ['S']]]);
  assert.equal(d.fertigkeiten[0].bild, 'https://repoe-fork.github.io/poe2/Art/2DArt/SkillIcons/4k/A%20B.webp');
  assert.equal(passendeFertigkeiten(d.fertigkeiten, d.klassen[0]).length, 1);
});

test('Passende Uniques: Klasse, Level, Schlagwörter', () => {
  const u = (name, klasse, stufe, mod, extra = {}) => ({ name, klasse, stufe, preis: 1, verderbt: false, attribute: [], mods: { implizit: [], explizit: [{ text: mod }] }, ...extra });
  const druide = { waffen: ['weapon.talisman'], zubehoer: [], attribute: ['str', 'int'] };
  const l = [u('T', 'Talisman', 20, '10% increased Fire Damage'), u('T', 'Talisman', 10, 'x'), u('Bogen', 'Bow', 1, 'Fire Damage'), u('Helm', 'Helmet', 5, '+30% to Fire Resistance', { attribute: ['str'] }),
    u('Dex', 'Boots', 5, 'x', { attribute: ['dex'] }), u('Ring', 'Ring', 26, 'x'), u('Weg', 'Ring', 1, 'x', { verderbt: true })];
  const namenVon = (level, tags) => uniquesFuerKlasse(l, druide, level, tags).map((g) => [g.name, g.treffer.map((x) => x.item.stufe)]);
  assert.deepEqual(namenVon(25), [['Waffen', [20]], ['Rüstung', [5]]]);
  assert.deepEqual(namenVon(null, ['fire']), [['Waffen', [20]]], 'Widerstand zählt nicht als Feuerschaden');
  for (const schutz of ['50% reduced effect of Ignite on you', 'You cannot be Ignited for 6 seconds after being Ignited', 'Cannot be Ignited']) assert.deepEqual(bewerte(u('S', 'Ring', 1, schutz), ['fire']).gruende, [], schutz);
  assert.deepEqual(bewerte(u('P', 'Ring', 1, 'Damage Penetrates 10% Fire Resistance'), ['fire', 'cold']).gruende, ['fire']);
  // Mehrere Fertigkeiten: vorn steht, was zu den meisten passt, auch wenn ein anderes Item in einer mehr Punkte hat.
  const zwei = [u('Beide', 'Ring', 1, '10% increased Fire and Cold Damage'), u('Eine', 'Ring', 9, '10% increased Fire Damage')];
  // Mit "alleRuestung" fehlt nichts mehr: "Wanst der Bestie" braucht Geschick und passt zu keinem Schlagwort, steht aber mit Hinweis da.
  const r = (name, attribute, stufe) => ({ name, klasse: 'Body Armour', attribute, stufe, preis: 1, verderbt: false, mods: { implizit: [], explizit: [] } });
  const ruestung = [r('Fremd', ['dex'], 35), r('Eigen', ['str'], 33), r('Wanst', ['str', 'dex'], 33), r('Zu hoch', ['str'], 60)];
  assert.deepEqual(uniquesFuerKlasse(ruestung, druide, 35, ['fire'], [['fire']], { alleRuestung: true })[0].treffer.map((x) => [x.item.name, x.fremd]), [['Eigen', []], ['Wanst', ['dex']], ['Fremd', ['dex']]]);
  assert.deepEqual(uniquesFuerKlasse(ruestung, druide, 35)[0].treffer.map((x) => x.item.name), ['Eigen']);
  assert.deepEqual(uniquesFuerKlasse(zwei, druide, 25, ['fire', 'cold'], [['fire'], ['cold'], ['fire']])[0].treffer.map((x) => [x.item.name, x.passtZu]), [['Beide', [0, 1, 2]], ['Eine', [0, 2]]]);
});

const STATS = [
  { en: '# to maximum Life', de: '# zu maximalem Leben', art: 'explicit', ids: ['explicit.a'], weitere: [] },
  { en: '#% to Cold Resistance', de: '#% zu Kältewiderstand', art: 'explicit', ids: ['explicit.b'], weitere: ['fractured.b'] },
  { en: '#% increased Attribute Requirements', de: '#% erhöhte Attributsanforderungen', art: 'explicit', ids: ['explicit.c'], weitere: [] },
  { en: '# to Life per 10 Dexterity', de: '# Leben pro 10 Geschick', art: 'explicit', ids: ['explicit.d'], weitere: [] },
];
const LESER = { basen: [{ name: 'Ruby Ring', de: 'Rubinring', klasse: 'Ring', satz: 0 }, { name: 'Shortbow', de: 'Kurzbogen', klasse: 'Bow', satz: null }], klassen: { Ring: ['Rings', 'Ringe'], Bow: ['Bows', 'Bogen'] }, index: baueStatIndex(STATS) };

test('Item-Leser: Deutsch, Englisch, Werte und Unbekanntes', () => {
  assert.deepEqual(['1,043', '1.043', '5.00', '5,5', '12'].map(liesWert), [1043, 1043, 5, 5.5, 12]);
  const de = liesItem('Gegenstandsklasse: Ringe\r\nSeltenheit: Selten\r\nRunenschlaufe\r\nRubinring\r\n--------\r\nErfordert: Stufe 45\r\n--------\r\nGegenstandsstufe: 79\r\n--------\r\n+90 zu maximalem Leben\r\n+33% zu Kältewiderstand\r\n+7 zu Quatsch', LESER);
  assert.deepEqual([de.name, de.basis.name, de.seltenheit, de.level, de.werte.stufe], ['Runenschlaufe', 'Ruby Ring', 'rare', 45, 79]);
  assert.deepEqual(de.eigenschaften.map((e) => [e.stat.en, e.wert]), [['# to maximum Life', 90], ['#% to Cold Resistance', 33]]);
  assert.deepEqual(de.unbekannt, ['+7 zu Quatsch']);
  const en = liesItem('Item Class: Bows\nRarity: Magic\nHeavy Shortbow of Ice\n--------\nPhysical Damage: 10-20\nAttacks per Second: 2.00\n--------\nItem Level: 5\n--------\n20% reduced Attribute Requirements', LESER);
  assert.deepEqual([en.basis.name, en.werte.dps, en.eigenschaften[0].wert], ['Shortbow', 30, -20]);
  assert.equal(liesItem('Gegenstandsklasse: Ringe\nSeltenheit: Selten\nX\nPrismatischer Ring\n--------\nGegenstandsstufe: 5', LESER).basis, null, 'unbekannte Grundgegenstände nicht raten');
  assert.throws(() => liesItem('hallo', LESER), /kopierten Gegenstand/);
  const offen = liesItem('Gegenstandsklasse: Ringe\nSeltenheit: Selten\nX\nRubinring\n--------\nRunenschutz: 57 (augmented)\n--------\nGegenstandsstufe: 80\n--------\n+90 zu maximalem Leben\nEntweihtes Präfix\nEntweihtes Suffix\nVermächtnis von Gold(...) — Nicht skalierbarer Wert', LESER);
  assert.deepEqual([offen.werte.runenschutz, offen.verdeckt, offen.unbekannt], [57, 2, ['Vermächtnis von Gold']], 'nicht enthüllte Eigenschaften sind kein unbekannter Text');
  assert.equal(findeStat('+5 to Life per 20 Dexterity', 'explicit', LESER.index), null, 'feste Zahlen müssen stimmen');
});

test('Item-Leser: Währung, Runen und Gemmen finden ihren Preis', () => {
  const waren = [{ name: 'Divine Orb', de: 'Göttliche Sphäre' }, { name: 'Uncut Skill Gem (Level 19)', de: 'Ungeschnittene Fertigkeitengemme (Stufe 19)' }, { name: 'Ohne deutschen Namen' }];
  const lies = (text) => { const w = liesWare(text, waren); return w && [w.ware.name, w.anzahl]; };
  assert.deepEqual(lies('Gegenstandsklasse: Stapelbare Währung\r\nSeltenheit: Währung\r\nGöttliche Sphäre\r\n--------\r\nStapelgröße: 1.234/20\r\n--------'), ['Divine Orb', 1234]);
  assert.deepEqual(lies('Item Class: Uncut Skill Gems\nRarity: Currency\nUncut Skill Gem (Level 19)\n--------\nCreates a Skill Gem or Level an existing gem to level 19'), ['Uncut Skill Gem (Level 19)', 1]);
  assert.equal(lies('Item Class: Rings\nRarity: Rare\nDoom Loop\nRuby Ring'), null);
  assert.equal(lies('Göttliche Sphäre'), null, 'nur aus dem Spiel kopierte Texte');
  assert.throws(() => liesItem('Item Class: Stackable Currency\nRarity: Currency\nNeues Ding', LESER), /kein Preis/);
});

test('Item-Prüfer: möglicher Bereich, Note, Suche, Planvergleich', () => {
  const gruppen = [{ art: 'prefix', stufen: [[1, '+(10-19) to maximum Life'], [30, '+(20-40) to maximum Life'], [80, '+(41-60) to maximum Life']] }];
  const b = moeglich(STATS[0], [0], gruppen, 50);
  assert.deepEqual([b.art, b.von, b.bis, b.hoechstens], ['prefix', 10, 40, 60]);
  assert.equal(moeglich(STATS[1], [0], gruppen), null);
  assert.deepEqual([guete(25, 10, 40), guete(99, 10, 40), guete(3, 10, 40)], [50, 100, 0]);
  const item = liesItem('Item Class: Rings\nRarity: Rare\nA\nRuby Ring\n--------\nItem Level: 50\n--------\n+30 to maximum Life\n+20% to Cold Resistance', LESER);
  const m = maskeZuItem(item, { gewaehlt: [0], anteil: 0.9 });
  assert.deepEqual([m.art, m.seltenheit, m.stats.map((s) => [s.en, s.min])], ['accessory.ring', 'rare', [['# to maximum Life', 27]]]);
  assert.equal(maskeZuItem(item, { gewaehlt: [], gleicheBasis: true }).gegenstand.typ, 'Ruby Ring');
  const wunsch = (en, min) => ({ text: en, en, min, max: null });
  assert.deepEqual(gegenPlan(item, { stats: [wunsch('# to maximum Life', 30), wunsch('#% to Cold Resistance', 25), wunsch('fehlt', null)] }).map((x) => [x.ist, x.gut]), [[30, true], [20, false], [undefined, false]]);
});

test('Planer: speichern, Kosten, Hinweise, Vorschläge', async (t) => {
  const u = (name, klasse, stufe, preis, mod = 'x', extra = {}) => ({ name, basis: `${name}-B`, klasse, stufe, preis, angebote: 50, verderbt: false, attribute: [], mods: { implizit: [], explizit: [{ text: mod }] }, ...extra });
  const l = [u('Kappe', 'Helmet', 5, 2, '10% increased Fire Damage'), u('Teuer', 'Helmet', 5, 90, '10% increased Fire Damage'), u('Hoch', 'Helmet', 60, 1, '10% increased Fire Damage'), u('R', 'Ring', 1, 1, '10% increased Fire Damage'), u('Egal', 'Belt', 1, 1), u('Dex', 'Gloves', 1, 1, '10% increased Fire Damage', { attribute: ['dex'] })];
  const c = { ...leererCharakter(), id: 'a', level: 25, plaetze: { ring1: { maske: maskeFuerUnique(l[3]), da: false }, helm: { maske: maskeFuerUnique(l[2]), da: true }, brust: { maske: { ...leereMaske(), art: 'armour.chest' }, da: false } } };
  assert.deepEqual(kosten(c, l), { summe: 1, ohnePreis: 1, offen: 2, da: 1 });
  const druide = { waffen: ['weapon.talisman'], zubehoer: [], attribute: ['str', 'int'] };
  assert.match(hinweise(c, druide, l, [])[0], /Helm.*ab Level 60/);
  assert.deepEqual([platzFuer('Ring', {}), platzFuer('Ring', c.plaetze), platzFuer('Bow', {}), platzFuer('Quiver', {}), platzFuer('Map', {})], ['ring1', 'ring2', 'waffe', 'nebenhand', null]);
  const leer = { ...leererCharakter(), level: 25 };
  const v = vorschlag(leer, druide, l, ['fire'], 30);
  assert.deepEqual(Object.entries(v).map(([p, x]) => [p, x.item.name]), [['helm', 'Kappe'], ['ring1', 'R']], 'nur tragbar, passend, bezahlbar und nichts doppelt');

  const o = await ordner(t);
  const speicher = new Charaktere(o);
  await speicher.setze(c);
  const liste = await speicher.setze({ ...c, name: 'Neu', plaetze: {} });
  assert.deepEqual(liste.map((x) => x.name), ['Neu']);
  assert.deepEqual((await new Charaktere(o).alle()).length, 1);
  assert.deepEqual(await speicher.entferne('a'), []);
  assert.throws(() => pruefeCharakter({ ...c, level: 101 }), /Level/);
  assert.throws(() => pruefeCharakter({ ...c, name: ' ' }), /Namen/);
  assert.throws(() => pruefeCharakter({ ...c, id: '../x' }), /Ungültig/);
});

test('Levelplan und beste Grundgegenstände', () => {
  const b = (name, klasse, level, bedarf = {}, werte = {}) => ({ name, klasse, level, bedarf, werte });
  const basen = [b('T1', 'Talisman', 5), b('T2', 'Talisman', 20), b('Runeforged T', 'Talisman', 24), b('T3', 'Talisman', 27), b('H1', 'Helmet', 10, { str: 5 }, { ruestung: 5 }), b('H2', 'Helmet', 12, { int: 5 }, { schild: 5 }), b('H3', 'Helmet', 12, { dex: 5 }, { ausweichen: 5 })];
  const druide = { waffen: ['weapon.talisman'], zubehoer: [], attribute: ['str', 'int'] };
  assert.deepEqual(besteBasen(basen, druide, 25, klassenZu).map((x) => x.name), ['T2', 'H1', 'H2']);
  const u = { name: 'R', klasse: 'Ring', stufe: 26, preis: 1, verderbt: false, attribute: [], mods: { implizit: [], explizit: [] } };
  const p = levelplan(25, 5, [{ level: 26 }, { level: 40 }], [u], druide, basen, klassenZu);
  assert.deepEqual(p.map((s) => [s.level, s.fertigkeiten.length, s.uniques.length, s.basen.length]), [[26, 1, 1, 0], [27, 0, 0, 1]]);
});

test('Handelslink: deutsche Seite mit deutschen Namen', (t) => {
  t.after(() => setzeHandelsnamen(null));
  const frage = (name, type) => ({ query: { status: { option: 'securable' }, type, ...(name ? { name } : {}) }, sort: { price: 'asc' } });
  const lies = (a) => { const u = new URL(a); return [u.host, JSON.parse(u.searchParams.get('q')).query]; };
  assert.equal(lies(handelsadresse('L', frage('Voices', 'Sapphire')))[0], 'www.pathofexile.com', 'ohne deutsche Namen englische Seite');
  setzeHandelsnamen({ basen: { Sapphire: 'Saphir' }, uniques: { Voices: 'Stimmen' } });
  const eingabe = frage('Voices', 'Sapphire');
  assert.deepEqual(lies(handelsadresse('L', eingabe)), ['de.pathofexile.com', { status: { option: 'securable' }, type: 'Saphir', name: 'Stimmen' }]);
  assert.equal(eingabe.query.name, 'Voices', 'Vorlage bleibt unverändert');
  const [, ohne] = lies(handelsadresse('L', frage('Neu', 'Sapphire')));
  assert.deepEqual([ohne.name, ohne.type, ohne.filters.type_filters.filters.rarity.option], [undefined, 'Saphir', 'unique']);
});

const lootpreis = (name, preis, mehr = {}) => ({ name, preis, art: 'boerse', kategorie: 'Currency', ...mehr });
const LOOT = [lootpreis('Divine Orb', 1), lootpreis('Chaos Orb', 0.04), lootpreis('Exalted Orb', 0.0027), lootpreis('Scroll of Wisdom', 0.00004), lootpreis('Uncut Skill Gem (Level 19)', 0.05, { kategorie: 'UncutGems' }), lootpreis('Uncut Skill Gem (Level 18)', 0.0004, { kategorie: 'UncutGems' }), lootpreis('Uncut Skill Gem (Level 17)', 0.0005, { kategorie: 'UncutGems' }),
  lootpreis('Mageblood', 400, { art: 'item', basis: 'Utility Belt' }), lootpreis('Temporalis', 2699, { art: 'item', basis: 'Silk Robe' }), lootpreis('Cloak of Flame', 0.04, { art: 'item', basis: 'Silk Robe' }), lootpreis('Blackgleam', 0.0007, { art: 'item', basis: 'Broadhead Quiver' })];
const lootEinstellung = (strenge, mehr = {}) => ({ ...leereEinstellungen(), strenge, ...mehr });
const GRUNDLAGE = JSON.parse(await readFile(new URL('../lib/neversink.json', import.meta.url), 'utf8'));
const LOOTBASEN = [['Azure Amulet', 'Amulet', {}], ['Bone Raiment', 'Body Armour', { schild: 40 }], ['Broadhead Quiver', 'Quiver', {}], ['Archon Crown', 'Helmet', { ruestung: 90, schild: 40 }], ['Adorned Coat', 'Body Armour', { ausweichen: 200 }]].map(([name, klasse, werte]) => ({ name, klasse, werte }));
const lootRegeln = (mehr) => baueRegeln({ items: LOOT, grundlage: GRUNDLAGE, basen: LOOTBASEN, ...mehr });
const lootStil = (e, ding, mehr = {}) => werte(lootRegeln({ einstellungen: e, ...mehr }), ding)?.stil ?? 'ohne Regel';

test('Lootfilter: Preise heben hervor, verstecken aber nichts', () => {
  const geld = (name, strenge = 'entspannt', gebiet = 70, mehr = {}) => lootStil(lootEinstellung(strenge, mehr), { klasse: 'Stackable Currency', name, gebiet });
  assert.deepEqual(['Divine Orb', 'Neues Ding'].map((n) => geld(n)), ['jackpot', 'gut'], 'Unbekanntes bleibt sichtbar');
  assert.equal(geld('Scroll of Wisdom', 'streng'), 'weg'); assert.notEqual(geld('Scroll of Wisdom', 'entspannt', 30), 'weg');
  assert.equal(lootStil(lootEinstellung('streng'), { klasse: 'Stackable Currency', name: 'Scroll of Wisdom', gebiet: 70 }, { items: [lootpreis('Scroll of Wisdom', 0.02)] }), 'gut', 'was etwas einbringt, bleibt trotz Strenge sichtbar');
  const unique = (name, strenge = 'streng') => lootStil(lootEinstellung(strenge), { klasse: 'Belts', name, seltenheit: 'Unique', gebiet: 70 });
  assert.deepEqual(['Utility Belt', 'Silk Robe', 'Broadhead Quiver', 'Iron Ring'].map((n) => unique(n)), ['jackpot', 'wertvoll', 'gut', 'normal'], 'auch Günstiges verschwindet nicht');
  const gemme = (stufe, gebiet) => lootStil(lootEinstellung('streng'), { klasse: 'Skill Gems', name: 'Uncut Skill Gem', gemme: stufe, gebiet }, { items: [lootpreis('Uncut Skill Gem (Level 19)', 5, { kategorie: 'UncutGems' })] });
  assert.equal(gemme(19, 70), 'jackpot'); assert.notEqual(gemme(5, 20), 'weg');
  assert.deepEqual(gemmenbereiche(LOOT, 'Skill'), [[17, 18, 'klein'], [19, 19, 'gut']]);
});

test('Lootfilter: Klasse färbt grün und räumt Fremdes weg', () => {
  const druide = { klasse: 'Druid', haende: ['Talismans', 'Staves'], schutz: ['str', 'int'] };
  const teil = (strenge, klasse, seltenheit, gebiet, mehr = {}, wer = druide) => lootStil(lootEinstellung(strenge, wer), { klasse, name: 'X', seltenheit, gebiet, ...mehr });
  const jeStrenge = (...a) => STRENGEN.map(([s]) => teil(s, ...a));
  assert.deepEqual(jeStrenge('Talismans', 'Rare', 40), ['fuerdich', 'fuerdich', 'fuerdich', 'fuerdich']);
  assert.deepEqual(jeStrenge('Bows', 'Rare', 40), ['normal', 'normal', 'klein', 'klein']);
  assert.deepEqual(jeStrenge('Bows', 'Magic', 40), ['normal', 'klein', 'weg', 'weg']);
  assert.deepEqual(jeStrenge('Bows', 'Rare', 70, { stufe: 80 }).slice(2), ['weg', 'weg']);
  assert.notEqual(teil('aufgeraeumt', 'Talismans', 'Rare', 70, { stufe: 80 }), 'weg', 'Passendes verschwindet erst bei Streng');
  assert.equal(teil('aufgeraeumt', 'Helmets', 'Rare', 40, { ruestung: 20 }), 'fuerdich');
  assert.equal(teil('aufgeraeumt', 'Helmets', 'Rare', 40, { ausweichen: 20 }), 'klein', 'Ausweichen ist nichts für den Druiden');
  assert.equal(teil('entspannt', 'Helmets', 'Rare', 70, { name: 'Archon Crown', stufe: 82 }), 'fuerdich', 'auch in Regeln mit Namenslisten');
  assert.notEqual(teil('entspannt', 'Body Armours', 'Rare', 70, { name: 'Adorned Coat', ausweichen: 200, stufe: 82 }), 'fuerdich');
  assert.equal(teil('streng', 'Bows', 'Rare', 70, { fund: 5 }), 'gut', 'hohe Stufe lohnt sich immer'); assert.equal(teil('streng', 'Bows', 'Normal', 70, { fassungen: 3 }), 'gut');
  assert.equal(teil('streng', 'Quest Items', undefined, 70), 'gut');
  for (const wer of [{}, { klasse: 'alle' }]) for (const s of ['alles', 'entspannt', 'aufgeraeumt']) assert.equal(teil(s, 'Bows', 'Rare', 40, {}, wer), 'normal', 'ohne Klasse ist nichts fremd und nichts grün');
});

test('Lootfilter: Nach Akt 1 nur noch Seltenes, mit Sockel bleibt alles sichtbar', () => {
  const stil = (strenge, ding, mehr = {}) => lootStil(lootEinstellung(strenge, mehr), { klasse: 'Bows', name: 'X', seltenheit: 'Normal', ...ding });
  const jeStrenge = (ding) => STRENGEN.map(([s]) => stil(s, ding));
  assert.deepEqual(jeStrenge({ gebiet: 2 }), ['normal', 'normal', 'normal', 'normal'], 'in den ersten Gebieten hilft alles');
  for (const seltenheit of ['Normal', 'Magic']) {
    assert.equal(stil('aufgeraeumt', { gebiet: 16, seltenheit }), 'normal', 'im ersten Akt hilft es noch');
    for (const mehr of [{}, { klasse: 'Rings' }, { qualitaet: 12 }]) for (const gebiet of [17, 30, 64]) assert.deepEqual(jeStrenge({ gebiet, seltenheit, ...mehr }), ['normal', 'normal', 'weg', 'weg']);
  }
  assert.notEqual(stil('streng', { klasse: 'Life Flasks', name: 'Ultimate Life Flask', seltenheit: 'Magic', gebiet: 62 }), 'weg', 'Fläschchen sind keine Ausrüstung');
  assert.notEqual(stil('streng', { gebiet: 30, seltenheit: 'Rare' }), 'weg');
  const wer = [{}, { haende: ['Wands'], schutz: ['int'] }];
  const wahl = [{}, { einfach: 'nichts', magisch: 'nichts', selten: 'passend' }];
  for (const [s] of STRENGEN) for (const w of wer) for (const arten of wahl) for (const seltenheit of ['Normal', 'Magic', 'Rare']) for (const klasse of ['Bows', 'Wands', 'Helmets']) for (const gebiet of [2, 30, 64, 65, 80]) {
    assert.notEqual(stil(s, { klasse, seltenheit, gebiet, stufe: 80, fassungen: 1, ausweichen: klasse === 'Helmets' ? 50 : 0 }, { ...w, arten }), 'weg', [s, klasse, seltenheit, gebiet, JSON.stringify([w, arten])].join(' '));
  }
  assert.equal(stil('aufgeraeumt', { gebiet: 30, fassungen: 1 }), 'normal');
});

test('Lootfilter: eigene Regeln, Einkaufszettel und Prüfung', () => {
  const e = lootEinstellung('streng', { eigene: { ':Scroll of Wisdom': 'wertvoll', 'Rare:Bone Raiment': 'weg', ':Waystone (Tier 2)': 'jackpot', ':Uncut Skill Gem (Level 3)': 'klein' } });
  assert.equal(lootStil(e, { klasse: 'Stackable Currency', name: 'Scroll of Wisdom', gebiet: 80 }), 'wertvoll');
  assert.equal(lootStil(e, { klasse: 'Body Armours', name: 'Bone Raiment', seltenheit: 'Rare', gebiet: 30 }), 'weg');
  assert.equal(lootStil(e, { klasse: 'Body Armours', name: 'Bone Raiment', seltenheit: 'Unique', gebiet: 30 }), 'normal', 'nur die gewählte Seltenheit');
  assert.equal(lootStil(e, { klasse: 'Waystones', name: 'Waystone (Tier 2)', wegstein: 2, gebiet: 80 }), 'jackpot');
  assert.equal(lootStil(e, { klasse: 'Skill Gems', name: 'Uncut Skill Gem (Level 3)', gemme: 3, gebiet: 10 }), 'klein');
  const c = { plaetze: { brust: { da: false, maske: { gegenstand: { name: 'Necromantle', typ: 'Runemastered Bone Raiment' } } }, helm: { da: true, maske: { gegenstand: { name: 'Y', typ: 'Z' } } } } };
  const wuensche = wunschliste([c], [{ key: 'k', liga: 'L' }, { key: 'k', liga: 'andere' }], 'L', [{ ...LOOT[0], key: 'k' }]);
  assert.deepEqual(wuensche, [{ name: 'Bone Raiment', unique: true }, { name: 'Divine Orb', unique: false }]);
  assert.equal(lootStil(lootEinstellung('streng'), { klasse: 'Body Armours', name: 'Bone Raiment', seltenheit: 'Unique', gebiet: 30 }, { wuensche }), 'liste');
  assert.deepEqual(pruefeEinstellungen(e), e);
  assert.deepEqual([leereEinstellungen().klasse, leereEinstellungen().haende, leereEinstellungen().schutz], [null, [], []], 'beim ersten Öffnen ist keine Klasse voreingestellt');
  assert.equal(pruefeEinstellungen({ ...e, klasse: 'alle' }).klasse, 'alle');
  for (const falsch of [null, { ...e, strenge: 'x' }, { ...e, haende: ['Shields'] }, { ...e, ton: 1 }, { ...e, eigene: { ':A"\nHide': 'weg' } }, { ...e, eigene: { ':A': 'liste' } }]) assert.throws(() => pruefeEinstellungen(falsch), /Lootfilter/);
});

test('Lootfilter: Jede Art lässt sich einzeln umstellen', () => {
  const stil = (arten, ding, strenge = 'streng', mehr = {}) => lootStil(lootEinstellung(strenge, { arten, ...mehr }), { gebiet: 70, ...ding });
  const probe = (art, wahl, ding, strenge) => [stil({}, ding, strenge), stil({ [art]: wahl }, ding, strenge)].map((s) => (s === 'weg' ? 'weg' : 'da'));
  const geld = (name) => ({ klasse: 'Stackable Currency', name });
  assert.deepEqual(probe('waehrung', 'alles', geld('Scroll of Wisdom')), ['weg', 'da']); assert.deepEqual(probe('waehrung', 'gutes', geld('Scroll of Wisdom'), 'entspannt'), ['da', 'weg']);
  assert.deepEqual(['Divine Orb', 'Chaos Orb'].map((n) => stil({ waehrung: 'gutes' }, geld(n), 'alles') !== 'weg'), [true, true]);
  const gemme = (g, gebiet) => ({ klasse: 'Skill Gems', name: 'Uncut Skill Gem', gemme: g, gebiet });
  assert.deepEqual([...probe('gemme', 'gutes', gemme(9, 70)), ...probe('gemme', 'gutes', gemme(5, 20))], ['da', 'weg', 'da', 'da'], 'in der Kampagne bleiben Gemmen immer sichtbar');
  const koecher = { klasse: 'Quivers', name: 'Broadhead Quiver', seltenheit: 'Unique' };
  assert.deepEqual([...probe('unique', 'gutes', koecher, 'alles'), ...probe('unique', 'alles', koecher)], ['da', 'weg', 'da', 'da']);
  assert.deepEqual(probe('juwel', 'gutes', { klasse: 'Jewels', name: 'Ruby', seltenheit: 'Magic' }, 'entspannt'), ['da', 'weg']);
  assert.deepEqual(probe('phiole', 'nichts', { klasse: 'Life Flasks', name: 'Ultimate Life Flask', seltenheit: 'Magic', gebiet: 62 }), ['da', 'weg']);
  assert.deepEqual(probe('phiole', 'alles', { klasse: 'Life Flasks', name: 'Medium Life Flask', seltenheit: 'Magic', gebiet: 40 }), ['weg', 'da']);
  const bogen = { klasse: 'Bows', name: 'X', seltenheit: 'Rare', fund: 5 };
  assert.deepEqual([stil({ selten: 'passend' }, bogen, 'alles', { haende: ['Wands'] }), stil({ selten: 'passend' }, bogen, 'streng', { haende: ['Bows'] })], ['weg', 'gut']);
  for (const gebiet of [40, 70]) for (const [art, seltenheit] of [['selten', 'Rare'], ['magisch', 'Magic'], ['einfach', 'Normal']]) assert.equal(stil({ [art]: 'alles' }, { klasse: 'Bows', name: 'X', seltenheit, gebiet, stufe: 80 }), 'normal', `${art} ${gebiet}`);
  for (const gebiet of [40, 70]) assert.equal(stil({ einfach: 'nichts' }, { klasse: 'Bows', name: 'X', seltenheit: 'Normal', gebiet }, 'alles'), 'weg');
  assert.equal(stil({ einfach: 'nichts' }, { ...bogen, seltenheit: 'Normal', fassungen: 3 }), 'gut', 'Außergewöhnliches bleibt');
  assert.equal(stil({ waehrung: 'gutes' }, geld('Scroll of Wisdom'), 'streng', { eigene: { ':Scroll of Wisdom': 'klein' } }), 'klein', 'die eigene Regel geht vor');
  assert.deepEqual(['frueh', 'normal', 'spaet'].map((ab) => stil({}, geld('Chaos Orb'), 'entspannt', { ab })), ['wertvoll', 'gut', 'gut']);
  for (const [id, , moeglich] of ARTEN) for (const w of moeglich) assert.deepEqual(pruefeEinstellungen(lootEinstellung('streng', { arten: { [id]: w } })).arten, { [id]: w });
  for (const falsch of [{ arten: { gemme: 'nichts' } }, { arten: { x: 'alles' } }, { ab: 'x' }, { groesse: 1 }, { karte: 'ja' }]) assert.throws(() => pruefeEinstellungen({ ...leereEinstellungen(), ...falsch }), /Lootfilter/);
  const { arten, ab, groesse, strahlen, karte, ...alt } = leereEinstellungen();
  assert.deepEqual(pruefeEinstellungen(alt), leereEinstellungen(), 'Einstellungen aus älteren Fassungen gelten weiter');
  const text = (mehr) => alsText(lootRegeln({ einstellungen: lootEinstellung('streng', mehr) }), lootEinstellung('streng', mehr));
  assert.match(text({}), /PlayEffect[^]*MinimapIcon/); assert.doesNotMatch(text({ strahlen: false }), /PlayEffect/); assert.doesNotMatch(text({ karte: false }), /MinimapIcon/);
  const groessen = (g) => new Set([...text({ groesse: g }).matchAll(/SetFontSize (\d+)/g)].map(([, n]) => Number(n)));
  assert.ok(Math.max(...groessen('gross')) <= 45 && Math.min(...groessen('klein')) >= 18); assert.notDeepEqual(groessen('gross'), groessen('normal'));
});

test('Lootfilter: Text versteht das Spiel, unbekannte Namen fehlen', () => {
  const e = lootEinstellung('streng', { eigene: { ':Gibt es nicht': 'gut' } });
  const regeln = lootRegeln({ einstellungen: e, items: [...LOOT, lootpreis('Alter "Name"', 3)], wuensche: [{ name: 'Weg damit', unique: true }], kennt: (n) => !['Chaos Orb', 'Gibt es nicht', 'Weg damit'].includes(n) });
  const text = alsText(regeln, { ton: 'leise', kopf: ['Test'] });
  assert.ok(text.startsWith(MARKE));
  assert.doesNotMatch(text, /Gibt es nicht|Weg damit|Alter /);
  assert.match(text, /Show\r\n\tBaseType == "Divine Orb"\r\n\tSetFontSize 45\r\n\tSetTextColor 140 15 0 255\r\n(\t.*\r\n)*\tPlayAlertSound 6 80\r\n\tPlayEffect Red\r\n\tMinimapIcon 0 Red Star\r\n/);
  // Alles, was laut https://www.pathofexile.com/item-filter/about erlaubt ist und bei uns vorkommt
  const erlaubt = /^(#.*|(Show|Hide)( # .*)?|\t(Continue|DisableDropSound True|(Class|BaseType)( ==)?( "[^"]+")+|Rarity( [<>]=?)?( (Normal|Magic|Rare|Unique))+|(Corrupted|Mirrored|Identified|TwiceCorrupted|AnyEnchantment|AlwaysShow|HasVaalUniqueMod|IsVaalUnique) (True|False)|HasExplicitMod .+|(AreaLevel|ItemLevel|DropLevel|StackSize|GemLevel|WaystoneTier|Sockets|Quality|UnidentifiedItemTier|BaseArmour|BaseEvasion|BaseEnergyShield|Width|Height)( [<>]=?)? \d+|SetFontSize \d+|Set(Text|Border|Background)Color( \d+){3,4}|PlayAlertSound \d+ \d+|PlayEffect [A-Z][a-z]+( Temp)?|MinimapIcon [012] [A-Z][a-z]+ [A-Z][A-Za-z]+)|)$/;
  for (const z of text.split('\r\n')) assert.match(z, erlaubt);
  assert.doesNotMatch(alsText(regeln, { ton: 'aus' }), /PlayAlertSound/);
});

test('Lootfilter: speichert nur die eigene Datei im Spielordner', async (t) => {
  const daten = await ordner(t); const spiel = await ordner(t);
  let da = null;
  const l = new Lootfilter(daten, async () => da);
  const e = lootEinstellung('streng');
  assert.deepEqual(await l.lies(), { einstellungen: leereEinstellungen(), neu: true, stand: null, ordner: null });
  await assert.rejects(l.schreibe(MARKE, e, { liga: 'L' }), /Spielordner fehlt/);
  da = spiel;
  assert.equal((await l.merke(e)).einstellungen.strenge, 'streng');
  const nach = await l.schreibe(`${MARKE}\r\nShow`, e, { liga: 'L' });
  assert.deepEqual([nach.stand.liga, nach.neu, nach.stand.einstellungen], ['L', false, e]);
  assert.equal(await readFile(path.join(spiel, DATEINAME), 'utf8'), `${MARKE}\r\nShow`);
  await l.schreibe(`${MARKE}\r\nHide`, e, { liga: 'L' });
  await writeFile(path.join(spiel, DATEINAME), 'Show # von jemand anderem');
  await assert.rejects(l.schreibe(MARKE, e, { liga: 'L' }), /anderer Filter/);
  assert.equal(await readFile(path.join(spiel, DATEINAME), 'utf8'), 'Show # von jemand anderem');
  await rm(path.join(spiel, DATEINAME));
  assert.equal((await l.lies()).stand, null, 'ohne Datei kein Stand');
  // Der Ordner: Dokumente laut Programmfenster, sonst die üblichen Orte
  await mkdir(path.join(spiel, 'OneDrive', 'Dokumente', 'My Games', 'Path of Exile 2'), { recursive: true });
  assert.equal(await spielordner({ USERPROFILE: spiel }), path.join(spiel, 'OneDrive', 'Dokumente', 'My Games', 'Path of Exile 2'));
  assert.equal(await spielordner({ USERPROFILE: daten, POE2_MARKT_DOKUMENTE: path.join(spiel, 'OneDrive', 'Dokumente') }), path.join(spiel, 'OneDrive', 'Dokumente', 'My Games', 'Path of Exile 2'));
  assert.equal(await spielordner({ USERPROFILE: daten }), null);
});

/** Die Muster aller T`…` im Code, Einsetzungen als {0}, {1} …; auch verschachtelte. */
function vorlagen(code) {
  const muster = [];
  for (const { index } of code.matchAll(/\bT`/g)) {
    let text = '';
    let nr = 0;
    let i = index + 2;
    for (; code[i] !== '`'; i++) {
      if (!code.startsWith('${', i)) { text += code[i]; continue; }
      let tiefe = 1;
      for (i += 2; tiefe; i++) { if (code[i] === '{') tiefe++; else if (code[i] === '}') tiefe--; }
      text += `{${nr++}}`;
      i--;
    }
    muster.push(text);
  }
  return muster;
}

test('Sprache: Jeder Text der Oberfläche hat eine englische Fassung mit denselben Platzhaltern', async () => {
  const platzhalter = (x) => [...x.matchAll(/\{\d+\}/g)].map(([p]) => p).sort().join();
  for (const [de, en] of Object.entries(EN)) assert.equal(platzhalter(en), platzhalter(de), de);
  const ordnerPublic = new URL('../public/', import.meta.url);
  let anzahl = 0;
  for (const datei of (await readdir(ordnerPublic)).filter((d) => d.endsWith('.js') && d !== 'sprache.js')) {
    const code = await readFile(new URL(datei, ordnerPublic), 'utf8');
    for (const text of [...[...code.matchAll(/\bT\('((?:[^'\\]|\\.)*)'\)/g)].map((m) => m[1]), ...vorlagen(code)]) { anzahl++; assert.notEqual(uebersetzt(text.replace(/\\n/g, '\n')), null, `${datei}: ${text}`); }
  }
  assert.ok(anzahl > 550);
  assert.deepEqual(vorlagen('x(T`a ${b({ c: 1 })} d${e ? T` f ${g}` : \'\'}`)'), ['a {0} d{1}', ' f {0}']);
  assert.equal(T`ab Level ${5}`, 'ab Level 5');
  assert.equal(uebersetzt(' ab Level {0}'), ' from level {0}');
  assert.equal(komma(1.5), '1,5');
  assert.equal(statText({ text: '# zu Wille', en: '# to Spirit' }), '# zu Wille');
});

test('Item-Prüfer: Kommawerte und Bedarf ohne Level', () => {
  const lies = (bedarf) => liesItem(`Item Class: Bows\nRarity: Rare\nA\nShortbow\n--------\nPhysical Damage: 100-111\nCritical Hit Chance: 7.85%\nAttacks per Second: 1.85\n--------\n${bedarf}\n--------\nItem Level: 5`, LESER);
  const m = maskeZuItem(lies('Requires: Level 26, 43 (augmented) Int'), { gewaehlt: [], anteil: 1, werte: ['aps', 'crit', 'dps'] });
  assert.deepEqual([m.werte.aps.min, m.werte.crit.min, m.werte.dps.min], [1.85, 7.85, 195]);
  assert.match(decodeURIComponent(suchlink('Standard', m)), /"aps":\{"min":1\.85/);
  assert.deepEqual(['Requires: Level 26, 43 (augmented) Int', 'Erfordert: Stufe 45', 'Requires: 113 Intelligence', 'Erfordert: 78 (nicht erfüllt) Intelligenz'].map((b) => lies(b).level), [26, 45, null, null]);
});

test('Planer: neben eine Zweihandwaffe kommt kein Vorschlag, ungültiges Level wird abgelehnt', () => {
  const u = (name, klasse, preis) => ({ name, basis: `${name}-B`, klasse, stufe: 1, preis, angebote: 50, verderbt: false, attribute: [], mods: { implizit: [], explizit: [{ text: 'x' }] } });
  const l = [u('Stab', 'Staff', 5), u('Zauberstab', 'Wand', 1), u('Fokus', 'Focus', 1), u('Bogen', 'Bow', 5), u('Köcher', 'Quiver', 1)];
  const schlage = (waffen, zubehoer, plaetze = {}) => Object.values(vorschlag({ ...leererCharakter(), level: 50, plaetze }, { waffen, zubehoer, attribute: ['int', 'dex'] }, l, [], 1000)).map((x) => x.item.name);
  const geplant = (n) => ({ maske: maskeFuerUnique(l[n]), da: false });
  assert.deepEqual(schlage(['weapon.staff'], ['armour.focus']), ['Stab']);
  assert.deepEqual(schlage(['weapon.wand'], ['armour.focus']), ['Zauberstab', 'Fokus']);
  assert.deepEqual(schlage(['weapon.bow'], ['armour.quiver']), ['Bogen', 'Köcher']);
  assert.deepEqual(schlage(['weapon.staff'], ['armour.focus'], { waffe: geplant(0) }), [], 'Stab schon geplant');
  assert.deepEqual(schlage(['weapon.staff', 'weapon.wand'], ['armour.focus'], { nebenhand: geplant(2) }), ['Zauberstab'], 'Fokus schon geplant');
  assert.throws(() => pruefeCharakter({ ...leererCharakter(), id: 'a', level: NaN }), /Level von 1 bis 100/);
});

test('Speichern: gleichzeitig auf dieselbe Datei, ohne Reste und ohne frische Daten zu verlieren', async (t) => {
  const o = await ordner(t);
  await Promise.all(Array.from({ length: 40 }, (_, n) => schreibeAtomar(path.join(o, 'x.json'), JSON.stringify({ n, voll: 'x'.repeat(20000) }))));
  assert.equal(typeof JSON.parse(await readFile(path.join(o, 'x.json'), 'utf8')).n, 'number');
  assert.deepEqual(await readdir(o), ['x.json']);
  const s = http.createServer((_, a) => a.end('{"frisch":true}')).listen(0, '127.0.0.1');
  t.after(() => s.close());
  await new Promise((r) => { s.once('listening', r); });
  const r = await holeJson(`http://127.0.0.1:${s.address().port}/`, { datei: path.join(o, 'x.json', 'geht-nicht.json'), maxAlterMs: 0 });
  assert.deepEqual([r.daten, r.veraltet], [{ frisch: true }, false]);
});

test('Oberfläche: Neuzeichnen wartet einen laufenden Klick ab', async (t) => {
  const hoerer = {};
  globalThis.addEventListener = (n, f) => { (hoerer[n] ??= []).push(f); };
  t.after(() => { delete globalThis.addEventListener; });
  const { nachKlick } = await import('../public/dom.js');
  const melde = (n, e = {}) => hoerer[n].forEach((f) => f({ button: 0, buttons: 1, target: { closest: () => null }, ...e }));
  const ablauf = [];
  const zeichne = () => ablauf.push('gezeichnet');
  nachKlick(zeichne);
  melde('pointerdown'); nachKlick(zeichne); nachKlick(zeichne);
  melde('pointerup'); melde('click'); ablauf.push('geklickt');
  await new Promise((r) => { setTimeout(r, 20); });
  assert.deepEqual(ablauf, ['gezeichnet', 'geklickt', 'gezeichnet']);
  melde('pointerdown', { target: { closest: () => ({}) } }); nachKlick(zeichne);
  assert.equal(ablauf.length, 4, 'Auswahllisten halten nichts auf');
});

test('Oberfläche: Preise nur bei Benutzung', async (t) => {
  const hoerer = {};
  globalThis.addEventListener = (n, f) => { hoerer[n] = f; };
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  t.after(() => { delete globalThis.addEventListener; });
  const { beiBenutzung } = await import('../public/dom.js');
  let geholt = 0; let fertig;
  beiBenutzung(() => { geholt++; return new Promise((r) => { fertig = r; }); }, 600_000);
  hoerer.pointerdown(); assert.equal(geholt, 0, 'gerade erst geladen');
  t.mock.timers.setTime(1_000_000 + 5 * 86_400_000); assert.equal(geholt, 0, 'fünf Tage offen, nichts geholt');
  const lauf = hoerer.focus(); hoerer.pointerdown(); hoerer.keydown(); assert.equal(geholt, 1, 'nur einmal, solange es läuft');
  fertig(); await lauf;
  hoerer.pointerdown(); assert.equal(geholt, 1, 'gleich danach nicht nochmal');
});

const packe = (xml) => deflateSync(Buffer.from(xml)).toString('base64').replaceAll('+', '-').replaceAll('/', '_');
const RING = (id, zeilen, kopf = 'Rarity: RARE\nDoom Loop\nRuby Ring') => `<Item id="${id}">\n${kopf}\nItem Level: 80\nLevelReq: 60\nImplicits: 1\n{tags:cold}+20% to Cold Resistance\n${zeilen}\n<ModRange id="1" range="0.5"/></Item>`;
const POB = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
<Build level="86" className="Ranger" ascendClassName="Abyssal Eye" mainSocketGroup="2"><PlayerStat stat="CombinedDPS" value="40122.6"/><PlayerStat stat="FullDPS" value="0"/><PlayerStat stat="Life" value="2397"/><PlayerStat stat="Egal" value="1"/><PlayerStat stat="Mana" value="inf"/></Build>
<Import lastCharacterHash="${'a1'.repeat(20)}"/>
<Tree activeSpec="1"><Spec><Sockets><Socket nodeId="5" itemId="9"/></Sockets></Spec></Tree>
<Items activeItemSet="2">
${RING(1, '{range:0.5}+(30-41) to maximum Life\n{crafted}+10 to maximum Life\n+25% to Cold Resistance\nUnbekannte Zeile &amp; mehr')}
${RING(2, '{variant:1}+5 to maximum Life\n{variant:2}+7 to maximum Life\nCorrupted', 'Rarity: UNIQUE\nTeurer Ring\nRuby Ring\nVariant: A\nVariant: B\nSelected Variant: 2')}
${RING(3, '+1 to maximum Life', 'Rarity: MAGIC\nStrong Shortbow of X')}
<ItemSet id="1"><Slot name="Ring 1" itemId="2"/></ItemSet>
<ItemSet id="2" weaponSet="1"><Slot name="Ring 1" itemId="1"/><Slot name="Ring 2" itemId="2"/><Slot name="Weapon 1" itemId="0"/><Slot name="Weapon 1 Swap" itemId="3"/></ItemSet>
</Items>
<Skills activeSkillSet="1"><SkillSet id="1">
<Skill enabled="true"><Gem enabled="true" gemId="F2" nameSpec="Zweiter"/><Gem enabled="true" gemId="S1" nameSpec="Hilfe"/><Gem enabled="false" gemId="S2" nameSpec="Aus"/></Skill>
<Skill enabled="true" mainActiveSkill="1"><Gem enabled="true" nameSpec="Lightning Arrow"/><Gem enabled="true" gemId="S1" nameSpec="Hilfe"/></Skill>
<Skill enabled="true"><Gem enabled="true" gemId="?" nameSpec="Fremd"/></Skill>
<Skill enabled="true" source="Tree:1"><Gem enabled="true" gemId="?" nameSpec="Vom Aufstieg"/></Skill>
<Skill enabled="false"><Gem enabled="true" gemId="F3" nameSpec="Dritter"/></Skill>
</SkillSet></Skills>
</PathOfBuilding2>`;
const POBDATEN = { klassen: [{ id: 'Ranger', aufstieg: [{ id: 'Ranger1', name: 'Deadeye', auch: ['Abyssal Eye'] }], vonSelbst: [] }], fertigkeiten: [{ id: 'F1', name: 'Lightning Arrow' }, { id: 'F2', name: 'Zweiter' }, { id: 'F3', name: 'Dritter' }], helfer: { S1: { name: 'Hilfe' }, S2: { name: 'Aus' } } };

test('Path of Building: Code und Links erkennen, auspacken, falsche ablehnen', async () => {
  const code = packe(POB);
  assert.ok(istBuild(code) && istBuild(` ${code}\n`) && istBuild('https://pobb.in/_PSUOSv20hGV'));
  assert.ok(!istBuild('Item Class: Rings\nRarity: Rare') && !istBuild('eNkurz') && !istBuild('https://example.com/pobb.in/abcdef'));
  assert.deepEqual(['pobb.in/abcd12', 'https://pobb.in/u/wer/ab-cd_1/raw', 'https://pobb.in/abcd12?x=1', 'https://pobb.in/../x', 'https://poe.ninja/poe2/pob/33a25'].map(pobbinKennung), ['abcd12', 'u/wer/ab-cd_1', 'abcd12', null, null]);
  assert.equal(await entpacke(`${code.slice(0, 40)}\n${code.slice(40)}`), POB);
  await assert.rejects(entpacke(code.slice(0, -30)), /kein vollständiger Code/);
  await assert.rejects(entpacke('kein Code!'), /kein vollständiger Code/);
  await assert.rejects(entpacke(packe('<PathOfBuilding><Build/></PathOfBuilding>')), /Path of Exile 1/);
  await assert.rejects(entpacke(packe(`<PathOfBuilding2>${' '.repeat(21_000_000)}`)), /zu groß/);
  assert.deepEqual(liesXml('<a x="1 &lt; 2"><!-- <b/> --><b/>T&apos;xt &#65;</a>').kinder, [{ name: 'a', attr: { x: '1 < 2' }, text: "T'xt A", kinder: [{ name: 'b', attr: {}, text: '', kinder: [] }] }]);
});

test('Path of Building: Klasse, Skills, Ausrüstung und Werte', async () => {
  const b = liesBuild(await entpacke(packe(POB)), POBDATEN, LESER, LESER.index);
  assert.deepEqual([b.klasse, b.aufstieg, b.level, b.kennung], ['Ranger', 'Ranger1', 86, 'a1'.repeat(20)]);
  assert.deepEqual(b.fertigkeiten, [{ id: 'F1', helfer: ['S1'] }, { id: 'F2', helfer: ['S1'] }], 'Hauptskill zuerst, Ausgeschaltetes bleibt weg');
  assert.deepEqual(b.werte, { dps: 40122.6, anteile: [{ name: 'Lightning Arrow', dps: 40122.6 }], zahlen: { Life: 2397 } });
  assert.deepEqual(b.fehlt, { skills: 0, fremd: ['Fremd'], juwelen: 0, zweitwaffe: false, unlesbar: [] });
  assert.deepEqual(Object.entries(b.teile).map(([p, t]) => [p, t.name, t.item.basis?.name]), [['waffe', 'Strong Shortbow of X', 'Shortbow'], ['ring1', 'Doom Loop', 'Ruby Ring'], ['ring2', 'Teurer Ring', 'Ruby Ring']]);
  assert.match(alsSpieltext(liesXml(RING(1, '{range:0.5}+(30-41) to maximum Life')).kinder[0].text), /\+20% to Cold Resistance \(implicit\)\n-+\n\+36 to maximum Life$/);
  assert.match(alsSpieltext('Rarity: UNIQUE\nA\nB\nSelected Variant: 2\nImplicits: 0\n{variant:1}+5 to maximum Life\n{variant:2,3}{range:0}+(7.5-9) to maximum Life\nCorrupted'), /-\n\+7\.5 to maximum Life\n-+\nCorrupted$/);
});

test('Path of Building: eintragen, auffrischen und nachbauen', async () => {
  const b = liesBuild(await entpacke(packe(POB)), POBDATEN, LESER, LESER.index);
  const uniques = [{ name: 'Teurer Ring', basis: 'Ruby Ring', de: 'Teurer', klasse: 'Ring', preis: 1 }];
  const rein = (c, eigen) => pruefeCharakter(trageEin(c, b, { eigen, uniques, stand: '2026-12-27T17:00:00.000Z' }));
  const ich = rein({ ...leererCharakter(), id: 'a' }, true);
  assert.deepEqual([ich.klasse, ich.level, ich.werte.dps, ich.werte.eigen], ['Ranger', 86, 40122.6, true]);
  assert.deepEqual([ich.plaetze.ring1.da, ich.plaetze.ring1.maske.stats.map((s) => [s.en, s.min])], [true, [['# to maximum Life', 46], ['#% to Cold Resistance', 25]]], 'doppelte Eigenschaften zählen zusammen');
  assert.deepEqual(ich.plaetze.ring2.maske.gegenstand, { name: 'Teurer Ring', typ: 'Ruby Ring', text: 'Teurer' });
  assert.equal(kosten(ich, uniques).offen, 0);
  const nach = rein({ ...leererCharakter(), id: 'b' }, false);
  assert.deepEqual([nach.plaetze.ring1.da, nach.plaetze.ring1.maske.stats.map((s) => s.min), nach.werte.eigen], [false, [36, 20], false]);
  // Auffrischen: Ein offener Wunsch bleibt stehen, ein erfüllter gilt als vorhanden.
  const wunsch = structuredClone(ich);
  wunsch.plaetze.ring1 = { maske: { ...ich.plaetze.ring1.maske, stats: [{ ...ich.plaetze.ring1.maske.stats[0], min: 90 }] }, da: false };
  wunsch.plaetze.ring2.da = false;
  const neu = rein(wunsch, true);
  assert.deepEqual([neu.id, neu.plaetze.ring1.da, neu.plaetze.ring1.maske.stats[0].min, neu.plaetze.ring2.da], ['a', false, 90, true]);
  assert.equal(bekannterCharakter([nach, ich], b).id, 'a');
  assert.equal(bekannterCharakter([nach], b), null, 'ein Nachbau ist nicht der eigene Charakter');
  assert.equal(bekannterCharakter([{ ...ich, werte: { ...ich.werte, kennung: 'b2'.repeat(20) } }], b), null, 'anderer Charakter derselben Klasse');
  assert.equal(maskeFuerBesseres({ ...leereMaske(), stats: [1, 2, 3, 4, 5].map((n) => ({ text: `${n}`, ids: ['a.b'], min: n, max: null })) }).mindestens, 3);
  assert.equal(pruefeCharakter({ ...ich, werte: { ...ich.werte, dps: 'x', kennung: '<b>', zahlen: { Life: 5, Boese: 1 } } }).werte.zahlen.Boese, undefined);
});

test('Path of Building: Abruf nur von pobb.in', async () => {
  const gefragt = [];
  const abruf = (antwort) => async (url) => { gefragt.push(url); return antwort; };
  assert.deepEqual(await holeBuild('https://pobb.in/abcd12', abruf(new Response('eNabc-_\n'))), { code: 'eNabc-_' });
  assert.equal(await holeBuild('https://maxroll.gg/poe2/pob/abcd12', abruf(null)), null);
  await assert.rejects(holeBuild('https://pobb.in/abcd12', abruf(new Response('', { status: 404 }))), /nicht \(mehr\)/);
  await assert.rejects(holeBuild('https://pobb.in/abcd12', abruf(new Response('<html>'))), /antwortet gerade nicht/);
  assert.deepEqual([...new Set(gefragt)], ['https://pobb.in/abcd12/raw']);
});

test('Path of Building: der zuletzt gespeicherte Build kommt aus der Datei', async () => {
  const ordner = await mkdtemp(path.join(os.tmpdir(), 'poe2-pob-'));
  try {
    const env = { POE2_MARKT_DOKUMENTE: ordner };
    assert.equal(await neuesterBuild(0, env), null, 'ohne Path of Building');
    const builds = path.join(ordner, 'Path of Building (PoE2)', 'Builds');
    const lege = async (name, inhalt, zeit) => { await writeFile(path.join(builds, name), inhalt); await utimes(path.join(builds, name), zeit, zeit); };
    await mkdir(path.join(builds, 'Liga'), { recursive: true });
    await writeFile(path.join(ordner, 'Path of Building (PoE2)', 'Settings.xml'), '<PathOfBuilding2><Accounts token="geheim"/></PathOfBuilding2>');
    assert.equal(await neuesterBuild(0, env), null, 'die Einstellungen sind kein Build');
    await lege('Alt.xml', POB, 1000); await lege(path.join('Liga', 'Mein Druide.xml'), `${POB}\n`, 2000); await lege('~~temp~~.xml', POB, 3000); await lege('Notiz.txt', 'x', 4000);
    assert.deepEqual(await neuesterBuild(null, env), { datei: path.join('Liga', 'Mein Druide.xml'), name: 'Mein Druide', stand: 2_000_000 });
    assert.equal((await neuesterBuild(1_999_999, env)).xml, `${POB}\n`);
    assert.equal('xml' in await neuesterBuild(2_000_000, env), false, 'schon bekannt');
    await lege('Alt.xml', POB.slice(0, -20), 5000);
    assert.equal('xml' in await neuesterBuild(0, env), false, 'halb geschrieben');
  } finally { await rm(ordner, { recursive: true, force: true }); }
});

test('Lootfilter: Gold ist immer zu sehen, egal was eingestellt ist', () => {
  const gold = { klasse: 'Gold', name: 'Gold' };
  for (const [s] of STRENGEN) for (const mehr of [{}, { arten: { gold: 'nichts' } }, { arten: { waehrung: 'gutes' } }, { eigene: { ':Gold': 'weg' } }]) {
    const e = pruefeEinstellungen(lootEinstellung(s, mehr)); const regeln = lootRegeln({ einstellungen: e });
    assert.equal(alsText(regeln, e).split('\r\n\r\n').filter((r) => r.includes('"Gold"')).length, 1, 'nur unsere eigene Regel nennt Gold');
    for (const stapel of [1, 50, 5000]) for (const gebiet of [1, 40, 80]) assert.equal(werte(regeln, { ...gold, stapel, gebiet }).stil, 'normal', `${s} ${JSON.stringify(mehr)} ${stapel}`);
  }
  assert.deepEqual([pruefeEinstellungen(lootEinstellung('alles', { arten: { gold: 'nichts' }, eigene: { ':Gold': 'weg' } }))].map((x) => [x.arten, x.eigene]), [[{}, {}]]);
  assert.ok(!ARTEN.some(([id]) => id === 'gold'));
  assert.match(alsText(lootRegeln({ einstellungen: lootEinstellung('streng'), items: [] })).split('\r\n\r\n')[1], /^# [^\r]*\r\nShow\r\n\tBaseType == "Gold"\r\n/, 'steht als erste Regel in der Datei');
});

test('NeverSink: Der mitgelieferte Filter taugt, neue Fassungen werden geprüft', async (t) => {
  const bau = (version, aendere = (z) => z) => STUFEN.map((stufe, nr) => aendere([`# VERSION:  ${version}`, `# TYPE:     ${stufe}`, '', ...GRUNDLAGE.regeln.flatMap((r) => { const raus = r.je[nr] === '-' ? '#' : ''; return [`${raus}${r.je[nr] === 'H' ? 'Hide' : 'Show'} # $type->${r.typ} $tier->${r.rang}`, ...(r.zeilen[r.welche?.[nr] ?? 0] ?? []).map((z) => `${raus}\t${z}`), '']; })].join('\r\n'), nr));
  const nochmal = zerlege(bau(GRUNDLAGE.version));
  assert.deepEqual(nochmal, GRUNDLAGE, 'zerlegen und zusammensetzen ergibt dasselbe');
  for (const [was, falsch] of [['Stufe fehlt', bau('9').slice(1)], ['Anker fehlt', bau('9', (x) => x.replaceAll('$tier->raresendgame', '$tier->anders'))], ['ungleiche Stufen', bau('9', (x, nr) => (nr ? x : x.replace('$tier->anyrare', '$tier->neu')))], ['lädt Dateien nach', bau('9', (x) => x.replace('\tContinue', '\tImport "x.filter"'))], ['kein Filter', STUFEN.map(() => '<html>')]]) assert.throws(() => zerlege(falsch), /NeverSink/, was);
  const daten = await ordner(t); let texte = bau('99.0.0'); const gefragt = [];
  const abruf = async (url) => { gefragt.push(url); const nr = STUFEN.findIndex((s) => url.includes(encodeURIComponent(s))); return { ok: true, text: async () => texte[nr] }; };
  const n = new NeverSink(daten, { abruf });
  assert.equal((await n.stand()).version, GRUNDLAGE.version, 'sofort die mitgelieferte Fassung'); await n.lauf;
  assert.equal((await n.stand()).version, '99.0.0'); assert.equal(gefragt.length, STUFEN.length); await n.lauf; assert.equal(gefragt.length, STUFEN.length, 'höchstens einmal am Tag');
  const spaeter = new NeverSink(daten, { abruf: async () => { throw new Error('kein Netz'); } }); assert.equal((await spaeter.stand()).version, '99.0.0', 'bleibt nach dem Neustart'); await spaeter.lauf;
  texte = bau('100.0.0', (x) => x.replaceAll('$tier->raresendgame', '$tier->anders'));
  const kaputt = new NeverSink(daten, { abruf }); await kaputt.stand(); await kaputt.lauf; assert.equal((await kaputt.stand()).version, '99.0.0', 'Unverständliches wird nicht übernommen');
});
