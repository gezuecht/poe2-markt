// Nachschlagen: Fertigkeiten, Gemmen, Uniques, Runen, Währung, Begriffe, Grundgegenstände und mögliche Eigenschaften.
import { holeKlassen, holeStatIndex, holeWissen } from './daten.js';
import { $, h, liesZahl, melde, nachKlick } from './dom.js';
import { namen, passt, suchtext, zahl } from './format.js';
import { findeStat } from './item.js';
import { bild, geld, uniqueKarte } from './karten.js';
import { tagName } from './passend.js';
import { ARTEN, artZuKlasse, klassenZu, leereMaske, suchlink } from './suche.js';
import { holeLevel, starteSuche } from './suchmaske.js';
import { T } from './sprache.js';

const ARTEN_LISTE = [['alles', T('Alles')], ['fertigkeit', T('Fertigkeiten')], ['helfer', T('Unterstützung')], ['unique', 'Uniques'], ['rune', T('Runen & Kerne')], ['material', T('Währung & Omen')], ['basis', T('Grundgegenstände')], ['begriff', T('Begriffe')]];
const BEISPIELE = [T('Entzünden'), T('Feuerwiderstand'), T('Chaossphäre'), T('Wille'), T('Flammenatem'), T('Betäubung')];
const s = { reiter: 'suche', text: '', art: 'alles', anzahl: 40, offen: null, klasse: 'Boots', basis: null, stufe: null, gewaehlt: new Set(), gemmenstufe: null };
let lage = null;
let eintraege = null;
let wissen = null;
let index = null;
const zeichneNeu = () => zeichneNachschlagen(lage);
const neuFallsOffen = () => { if (lage.istOffen('nachschlagen')) zeichneNeu(); };
const n = (x) => namen(x, lage.sprache);

/** Öffnet das Nachschlagen mit einem Suchwort. */
export function schlageNach(text, neueLage) { Object.assign(s, { reiter: 'suche', text, art: 'alles', anzahl: 40, offen: null }); neueLage.wechsle('nachschlagen'); }

async function lade() {
  const [w, k, i] = await Promise.all([holeWissen(), holeKlassen(), holeStatIndex()]);
  wissen = w; index = i;
  const klasseZuGemme = (f) => k.klassen.filter((x) => f.gemmen.some((g) => x.gemmen.includes(g))).map((x) => namen(x)[0]);
  const doppelt = new Set();
  const selbst = k.klassen.flatMap((x) => x.vonSelbst).filter((f) => !doppelt.has(f.id) && doppelt.add(f.id));
  const e = (typ, x, zusatz, text) => ({ typ, x, zusatz, text, such: ` ${suchtext(x)} `, voll: suchtext({ name: `${text} ${zusatz}` }) });
  eintraege = [
    ...[...k.fertigkeiten, ...selbst].map((f) => e('fertigkeit', f, [f.level ? T`ab Level ${f.level}` : T('bringt Waffe oder Gestalt mit'), klasseZuGemme(f).join(', ')].filter(Boolean).join(' · '), f.text)),
    ...Object.values(k.helfer).map((f) => e('helfer', f, [T('Unterstützungsgemme'), f.stufe ? T`ab Gemmenstufe ${f.stufe}` : null].filter(Boolean).join(' · '), f.text)),
    ...w.runen.map((r) => e('rune', r, [r.art, r.level ? T`ab Level ${r.level}` : null].filter(Boolean).join(' · '), r.wirkung.map((x) => `${x.ziel}: ${x.texte.join(', ')}`).join('\n'))),
    ...w.material.map((m) => e('material', m, T('Währung & Omen'), m.text)),
    ...w.basen.map((b) => e('basis', b, [w.klassen[b.klasse]?.[1], b.level ? T`ab Level ${b.level}` : null].filter(Boolean).join(' · '), b.eigen.join('\n'))),
    ...w.begriffe.map((b) => e('begriff', b, T('Begriff'), b.text)),
  ];
}

const preisVon = (x) => { const i = lage.items.find((y) => y.art === 'boerse' && y.name === x.name); return i ? geld(i.preis, lage, { stapel: true }) : null; };

function grundwerte(b) {
  const w = b.werte;
  return [w.schaden ? T`Schaden ${w.schaden[0]} bis ${w.schaden[1]}` : null, w.aps ? T`${zahl(w.aps)} Angriffe pro Sekunde` : null, w.crit ? T`${zahl(w.crit)} % kritisch` : null, w.ruestung ? T`Rüstung ${w.ruestung}` : null, w.ausweichen ? T`Ausweichwert ${w.ausweichen}` : null, w.schild ? T`Energieschild ${w.schild}` : null,
    b.bedarf.str ? T`${b.bedarf.str} Stärke` : null, b.bedarf.dex ? T`${b.bedarf.dex} Geschick` : null, b.bedarf.int ? T`${b.bedarf.int} Intelligenz` : null].filter(Boolean).join(' · ');
}

function inhalt(e) {
  const x = e.x;
  const absaetze = (t) => t.split(/\n+/).filter(Boolean).map((a) => h('p', {}, a));
  if (e.typ === 'rune') return [h('ul', { class: 'mods' }, x.wirkung.map((w) => h('li', {}, h('span', { class: 'leise' }, `${w.ziel}: `), w.texte.join(', ')))), x.grenze ? h('p', { class: 'leise klein' }, T`Höchstens: ${x.grenze}`) : null];
  if (e.typ === 'material') return [preisVon(x) ? null : h('p', { class: 'leise klein' }, T('Steht gerade nicht in der Preisliste, kommt in dieser Liga vielleicht gar nicht vor.')), ...absaetze(x.text), x.anwendung ? h('p', { class: 'leise klein' }, x.anwendung) : null];
  if (e.typ === 'basis') return [h('p', { class: 'klein' }, grundwerte(x)), x.eigen.length ? h('ul', { class: 'mods' }, x.eigen.map((t) => h('li', {}, t))) : null,
    h('div', { class: 'reiter unter' }, h('button', { type: 'button', onclick: () => starteSuche({ seltenheit: 'rare', gegenstand: { name: null, typ: x.name, text: x.de ?? x.name } }) }, T('Seltene davon suchen')),
      x.satz !== null ? h('button', { type: 'button', onclick: () => { Object.assign(s, { reiter: 'moeglich', klasse: x.klasse, basis: x.name, gewaehlt: new Set() }); zeichneNeu(); $('inhalt').scrollTop = 0; } }, T('Mögliche Eigenschaften')) : null)];
  if (e.typ === 'fertigkeit') return [h('div', { class: 'marken' }, x.tags.slice(0, 8).map((t) => h('span', { class: `marke tag-${t}` }, tagName(t)))), ...absaetze(x.text), h('button', { type: 'button', class: 'drehen', onclick: () => lage.planeFertigkeit(x) }, T('+ In den Planer'))];
  return absaetze(x.text);
}

function zeile(e) {
  const [haupt, neben] = n(e.x);
  const preis = ['rune', 'material'].includes(e.typ) ? preisVon(e.x) : null;
  const schluessel = `${e.typ}|${e.x.id ?? e.x.name}`;
  const lang = e.typ === 'begriff' && e.text.length > 260 && s.offen !== schluessel;
  return h('article', { class: `eintrag typ-${e.typ}` }, e.typ === 'begriff' ? null : bild(e.x.bild, haupt, 'fertigkeitsbild'),
    h('div', {}, h('div', { class: 'eintragskopf' }, h('h3', {}, haupt, neben ? h('span', { class: 'leise klein' }, ` ${neben}`) : null), preis ? h('strong', { class: 'preis' }, preis) : null), h('div', { class: 'leise klein' }, e.zusatz),
      lang ? [h('p', {}, `${e.text.slice(0, 240).replace(/\s+\S*$/, '')} …`), h('button', { type: 'button', class: 'leiser klein', onclick: () => { s.offen = schluessel; zeichneListe(); } }, T('Ganz lesen'))] : inhalt(e)));
}

function treffer() {
  const text = s.text.trim();
  const alle = s.art === 'alles' ? eintraege : eintraege.filter((e) => e.typ === s.art && (s.art !== 'helfer' || !s.gemmenstufe || e.x.stufe === s.gemmenstufe));
  // Was gerade gehandelt wird, steht vor dem, was in dieser Liga vielleicht gar nicht vorkommt.
  if (!text) return s.art === 'alles' ? [] : s.art === 'helfer' ? [...alle].sort((a, b) => (a.x.stufe ?? 99) - (b.x.stufe ?? 99)) : s.art === 'fertigkeit' ? [...alle].sort((a, b) => (a.x.level ?? 0) - (b.x.level ?? 0)) : s.art === 'material' ? [...alle].sort((a, b) => Number(Boolean(preisVon(b.x))) - Number(Boolean(preisVon(a.x)))) : alle;
  const klein = suchtext({ name: text });
  // Name zuerst: genau gleich, dann Wortanfang, dann irgendwo im Namen, zuletzt nur in der Beschreibung.
  const rang = (e) => (namen(e.x, 'de').some((t) => t && suchtext({ name: t }) === klein) ? 0 : e.such.startsWith(` ${klein}`) ? 1 : e.such.includes(` ${klein}`) ? 2 : passt(e.such, text) ? 3 : 4);
  return alle.map((e) => [passt(`${e.such} ${e.voll}`, text) ? rang(e) : null, e]).filter(([r]) => r !== null).sort((a, b) => a[0] - b[0] || (a[1].x.de ?? a[1].x.name).length - (b[1].x.de ?? b[1].x.name).length).map(([, e]) => e);
}

/** Beim Blättern ohne Suchwort: Unterstützungsgemmen nach Gemmenstufe, Fertigkeiten nach Level. */
function abschnitte(l) {
  const titel = s.text.trim() ? null : { helfer: (x) => (x.stufe ? T`Gemmenstufe ${x.stufe}` : T('Ohne Stufenangabe')), fertigkeit: (x) => (x.level ? T`Ab Level ${x.level}` : T('Bringt Waffe oder Gestalt mit')) }[s.art];
  if (!titel) return l.length ? [h('div', { class: 'eintraege' }, l.map(zeile))] : [];
  return [...Map.groupBy(l, (e) => titel(e.x))].flatMap(([t, teil]) => [h('h3', { class: 'gruppentitel' }, t), h('div', { class: 'eintraege' }, teil.map(zeile))]);
}

function zeichneListe() {
  const ziel = $('nachschlag-liste');
  if (!ziel) return;
  const uniques = ['alles', 'unique'].includes(s.art) && (s.text.trim() || s.art === 'unique') ? lage.uniques.filter((u) => !s.text.trim() || passt(`${u.such} ${suchtext({ name: [...u.mods.implizit, ...u.mods.explizit].map((m) => `${m.text} ${m.de ?? ''}`).join(' ') })}`, s.text))
    .sort((a, b) => Number(passt(b.such, s.text)) - Number(passt(a.such, s.text)) || a.preis - b.preis) : [];
  const l = s.art === 'unique' ? [] : treffer();
  const uMax = s.art === 'unique' ? s.anzahl : 3;
  const link = (u) => suchlink(lage.liga, { ...leereMaske(), seltenheit: 'unique', gegenstand: { name: u.name, typ: u.basis, text: u.name }, verderbt: u.verderbt ? 'true' : '' });
  const uTeil = uniques.length ? [h('h3', { class: 'gruppentitel' }, 'Uniques', h('span', { class: 'leise' }, ` ${uniques.length}`)), h('div', { class: 'karten' }, uniques.slice(0, uMax).map((u) => uniqueKarte(u, { lage, link: link(u) }))),
    s.art === 'alles' && uniques.length > uMax ? h('button', { type: 'button', class: 'mehr', onclick: () => { s.art = 'unique'; zeichneNeu(); } }, T`Alle ${uniques.length} Uniques zeigen`) : null] : [];
  const mehr = Math.max(l.length, s.art === 'unique' ? uniques.length : 0) - s.anzahl;
  ziel.replaceChildren(...[
    !s.text.trim() && s.art === 'alles' ? h('div', { class: 'leerbild' }, h('h2', {}, T('Was willst du wissen?')), h('p', {}, T('Was macht diese Währung? Welche Rune gibt Feuerwiderstand? Was bedeutet Entzünden? Such auf Deutsch oder Englisch.')), h('div', { class: 'schnellwahl mitte' }, BEISPIELE.map((b) => h('button', { type: 'button', onclick: () => { s.text = b; zeichneNeu(); } }, b)))) : null,
    ...abschnitte(l.slice(0, s.anzahl)), ...uTeil,
    !l.length && !uniques.length && (s.text.trim() || s.art !== 'alles') ? h('p', { class: 'leer' }, T('Nichts gefunden. Versuch es mit weniger oder anderen Wörtern.')) : null,
    mehr > 0 ? h('button', { type: 'button', class: 'mehr', onclick: () => { s.anzahl += 60; zeichneListe(); } }, T`Weitere zeigen (${mehr})`) : null,
  ].filter(Boolean));
}

// ---------- Mögliche Eigenschaften ----------
const niedrig = (t) => t.replace(/\(([+-]?[\d.]+)[-–][+-]?[\d.]+\)/g, '$1');

/** Text einer Stufe [ab, englisch, deutsch]. */
const textAus = (stufe) => (lage.sprache === 'de' ? stufe[2] : null) ?? stufe[1];

function moeglichTeil() {
  const arten = ARTEN.filter(([, id]) => ['weapon', 'armour', 'accessory', 'jewel'].includes(id)).flatMap(([name, id, l]) => (l.length ? l.filter(([i]) => klassenZu(i).length === 1).map(([i, t]) => [klassenZu(i)[0], t]) : [[klassenZu(id)[0], name]]))
    .filter(([k]) => wissen.basen.some((b) => b.klasse === k && b.satz !== null));
  const basen = wissen.basen.filter((b) => b.klasse === s.klasse && b.satz !== null && !/^Rune(forged|mastered)/.test(b.name));
  const level = holeLevel();
  const b = basen.find((x) => x.name === s.basis) ?? basen.filter((x) => !level || (x.level ?? 0) <= level).at(-1) ?? basen[0];
  const stufe = s.stufe ?? Infinity;
  const zeilen = wissen.saetze[b.satz].map((nr) => {
    const g = wissen.gruppen[nr];
    const jetzt = g.stufen.filter(([ab]) => ab <= stufe).at(-1);
    const best = g.stufen.at(-1);
    return { nr, art: g.art, ab: g.stufen[0][0], jetzt, best, text: textAus(jetzt ?? g.stufen[0]) };
  }).filter((z) => z.jetzt).sort((a, c) => a.text.replace(/[^a-zäöü]/gi, '').localeCompare(c.text.replace(/[^a-zäöü]/gi, ''), 'de'));
  const liste = (art, titel, erklaerung) => h('div', {}, h('h3', { class: 'gruppentitel' }, titel, h('span', { class: 'leise' }, ` ${zeilen.filter((z) => z.art === art).length}`)), h('p', { class: 'leise klein' }, erklaerung),
    h('ul', { class: 'moeglichliste' }, zeilen.filter((z) => z.art === art).map((z) => h('li', {}, h('label', {}, h('input', { type: 'checkbox', checked: s.gewaehlt.has(z.nr), onchange: (e) => { if (e.target.checked) s.gewaehlt.add(z.nr); else s.gewaehlt.delete(z.nr); zeichneNeu(); } }),
      h('span', {}, h('span', { class: 'modtext' }, textAus(z.jetzt)), h('span', { class: 'leise klein' }, z.best !== z.jetzt ? T`ab Stufe ${z.best[0]} bis: ${textAus(z.best).replace(/\n/g, ', ')}` : T`beste Stufe, ab ${z.jetzt[0]}`)))))));
  const suche = () => {
    const stats = [];
    let fehlt = 0;
    for (const z of zeilen.filter((x) => s.gewaehlt.has(x.nr))) {
      for (const t of niedrig(z.jetzt[1]).split('\n')) {
        const f = findeStat(t, 'explicit', index);
        if (!f) { fehlt++; continue; }
        if (!stats.some((x) => x.en === f.stat.en)) stats.push({ text: f.stat.de ?? f.stat.en, en: f.stat.en, art: f.stat.art, ids: f.stat.ids, weitere: f.stat.weitere, min: f.wert !== null && f.wert > 0 ? f.wert : null, max: f.wert !== null && f.wert < 0 ? f.wert : null });
      }
    }
    starteSuche({ art: artZuKlasse(s.klasse) ?? '', seltenheit: 'rare', stats: stats.slice(0, 20) });
    if (fehlt) melde(T('Eine der Eigenschaften kennt die Handelsseite so nicht, sie fehlt in der Suche.'));
  };
  return [h('p', { class: 'leise' }, T('Was kann auf einem magischen oder seltenen Gegenstand überhaupt draufstehen? Hak an, was du willst, und such danach.')),
    h('div', { class: 'felder' }, h('label', { class: 'feld' }, h('span', {}, T('Art')), h('select', { onchange: (e) => { Object.assign(s, { klasse: e.target.value, basis: null, gewaehlt: new Set() }); zeichneNeu(); } }, arten.map(([k, t]) => h('option', { value: k, selected: k === s.klasse }, t)))),
      h('label', { class: 'feld' }, h('span', {}, T('Grundgegenstand')), h('select', { onchange: (e) => { s.basis = e.target.value; s.gewaehlt = new Set(); zeichneNeu(); } }, basen.map((x) => h('option', { value: x.name, selected: x === b }, `${n(x)[0]}${x.level ? ` (Level ${x.level})` : ''}`)))),
      h('label', { class: 'feld' }, h('span', {}, T('Gegenstandsstufe höchstens')), h('input', { type: 'text', inputmode: 'numeric', value: s.stufe ?? '', placeholder: T('egal'), onchange: (e) => { const w = e.target.value.trim() ? liesZahl(e.target.value) : null; if (w !== null && !(w >= 1 && w <= 100)) { melde(T('Bitte eine Stufe von 1 bis 100 eingeben.')); return; } melde(); s.stufe = w; nachKlick(neuFallsOffen); } }))),
    h('div', { class: 'absenden klebend' }, h('button', { type: 'button', class: 'haupt', disabled: !s.gewaehlt.size, onclick: suche }, s.gewaehlt.size ? T`Mit ${s.gewaehlt.size} ${s.gewaehlt.size === 1 ? T('Eigenschaft') : T('Eigenschaften')} suchen` : T('Erst etwas anhaken'))),
    h('div', { class: 'zweispaltig' }, liste('prefix', T('Präfixe'), s.klasse === 'Jewel' ? '' : T('Seltene Ausrüstung hat höchstens 3 davon.')), liste('suffix', T('Suffixe'), s.klasse === 'Jewel' ? '' : T('Auch davon höchstens 3.')))];
}

export async function zeichneNachschlagen(neueLage) {
  lage = neueLage;
  const ziel = $('inhalt');
  if (!eintraege) {
    ziel.replaceChildren(h('p', { class: 'leer' }, T('Spieldaten werden geladen …')));
    try { await lade(); } catch (e) { ziel.replaceChildren(h('p', { class: 'warnung' }, T`Spieldaten nicht geladen: ${e.message}`), h('button', { class: 'drehen', onclick: zeichneNeu }, T('Nochmal versuchen'))); return; }
    if (!lage.istOffen('nachschlagen')) return;
  }
  const scroll = ziel.scrollTop;
  const reiter = h('div', { class: 'reiter', role: 'group', 'aria-label': T('Ansicht') }, [['suche', T('Nachschlagen')], ['moeglich', T('Mögliche Eigenschaften')]].map(([id, t]) => h('button', { type: 'button', class: s.reiter === id ? 'an' : null, 'aria-pressed': String(s.reiter === id), onclick: () => { s.reiter = id; zeichneNeu(); } }, t)));
  if (s.reiter === 'moeglich') { ziel.replaceChildren(h('section', { class: 'seite' }, reiter, moeglichTeil())); ziel.scrollTop = scroll; return; }
  const feld = h('input', { type: 'search', class: 'grosssuche', value: s.text, placeholder: T('Rune, Währung, Gemme, Begriff, Item …'), 'aria-label': T('Nachschlagen'), oninput: (e) => { s.text = e.target.value; s.anzahl = 40; zeichneListe(); } });
  ziel.replaceChildren(h('section', { class: 'seite' }, reiter, feld,
    h('div', { class: 'reiter unter', role: 'group', 'aria-label': T('Bereich') }, ARTEN_LISTE.map(([id, t]) => h('button', { type: 'button', class: s.art === id ? 'an' : null, 'aria-pressed': String(s.art === id), onclick: () => { s.art = id; s.anzahl = 40; zeichneNeu(); } }, t))),
    s.art === 'helfer' ? h('div', { class: 'filtergruppe' }, h('span', {}, T('Gemmenstufe')), h('div', {}, [null, ...new Set(eintraege.filter((e) => e.typ === 'helfer' && e.x.stufe).map((e) => e.x.stufe))].sort((a, b) => a - b).map((g) => h('button', { type: 'button', class: s.gemmenstufe === g ? 'an' : null, 'aria-pressed': String(s.gemmenstufe === g), onclick: () => { s.gemmenstufe = g; s.anzahl = 40; zeichneNeu(); } }, g ?? T('Alle'))))) : null,
    h('div', { id: 'nachschlag-liste' })));
  zeichneListe();
  ziel.scrollTop = scroll;
  if (!s.text) feld.focus({ preventScroll: true });
}
