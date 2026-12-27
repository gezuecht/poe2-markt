// Karten, die mehrere Bereiche benutzen.
import { h, mitTipp } from './dom.js';
import { tagName } from './passend.js';
import { EINHEITEN, namen, umgerechnet, zahl, zusatzText } from './format.js';
import { SPRACHE, T, komma, statText } from './sprache.js';
import { spanneVon } from './suche.js';

/** Bild mit Ersatz: Fehlt die Datei, steht dort der erste Buchstabe. */
export function bild(url, name, klasse = 'icon') {
  const ersatz = () => h('span', { class: `${klasse} ersatz`, 'aria-hidden': 'true' }, (name ?? '?').slice(0, 1));
  if (!url) return ersatz();
  return h('img', { src: url, alt: '', class: klasse, loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => e.target.replaceWith(ersatz()) });
}

/**
 * Preis in Worten mit dem Bild der Währung: "10,5 [Bild] Erhabene Sphären". Weniger als eine ganze Sphäre gibt es im Spiel nicht,
 * dann steht dort "unter 1" oder bei stapelbaren Sachen "5 Stück für 1"; den genauen Wert zeigt der Tooltip.
 */
export function geld(divine, lage, { einheit = lage.einheit, stapel = false, ganze = einheit === 'auto' } = {}) {
  const p = umgerechnet(divine, einheit, lage.kurse);
  const billig = p.wert > 0 && p.wert < 1 && (ganze || p.einheit === 'exalted');
  const stueck = billig && stapel ? Math.round(1 / p.wert) : 0;
  const name = waehrungsname(p.einheit, lage, p.wert);
  return h('span', { class: 'geld', title: billig ? T`genau gerechnet ${zahl(p.wert)} ${name}` : null },
    stueck > 1 ? T`${zahl(stueck)} Stück für 1 ` : billig ? T('unter 1 ') : `${zahl(p.wert)} `, waehrungsbild(p.einheit, lage), ` ${billig ? waehrungsname(p.einheit, lage) : name}`);
}

const waehrung = (id, lage) => lage.items.find((i) => i.key === `Currency:${id}`);
/** "Erhabene Sphäre", bei anderer Anzahl als 1 "Erhabene Sphären". */
export function waehrungsname(id, lage, anzahl = 1) {
  const w = waehrung(id, lage);
  const name = w ? namen(w)[0] : EINHEITEN[id];
  return !w || anzahl === 1 ? name : `${name}${SPRACHE === 'en' ? 's' : 'n'}`;
}
export const waehrungsbild = (id, lage) => { const w = waehrung(id, lage); return w?.bild ? h('img', { src: w.bild, alt: '', class: 'muenze', referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() }) : null; };

/** Währungen als Bilder zum Anklicken; '' steht für beliebig. */
export function waehrungswahl(lage, aktiv, nimm, beliebig = false) {
  const alle = ['exalted', 'divine', 'chaos'];
  return h('div', { class: 'waehrungswahl', role: 'group', 'aria-label': T('Währung') }, [...(beliebig ? [''] : []), ...alle].map((w) => h('button', { type: 'button', class: w === aktiv ? 'an' : null, 'aria-pressed': String(w === aktiv), onclick: () => nimm(w) },
    h('span', { class: 'muenzen' }, (w ? [w] : alle).map((x) => waehrungsbild(x, lage))), w ? waehrungsname(w, lage) : T('Beliebig'))));
}

/** Farbe des Leuchtens nach dem Element der Fertigkeit. */
export const glut = (tags) => `glut-${['fire', 'cold', 'lightning', 'chaos', 'physical'].find((t) => tags.includes(t)) ?? 'ohne'}`;

/**
 * Der Build als Kasten mit Fassungen: jede Fertigkeit als große Gemme, darunter ihre fünf Plätze für Unterstützungsgemmen.
 * "eintraege" ist [{ f, helfer: [{ id, name, ... }] }], "leer" die Mindestzahl an gezeigten Fassungen.
 */
export function buildkasten({ eintraege, titel, hinweis, knopf, aktiv = null, leer = 8, lage, ansehen, heraus, helferHeraus, frei }) {
  const fassung = ({ f, helfer }) => {
    const [name] = namen(f, lage.sprache);
    return h('div', { class: `fassung ${glut(f.tags)}${f.id === aktiv ? ' an' : ''}`, 'data-skill': f.id },
      mitTipp(h('button', { type: 'button', class: 'gemme', 'aria-label': T`${name} ansehen`, 'aria-pressed': String(f.id === aktiv), onclick: () => ansehen(f) }, bild(f.bild, name, 'gemmenbild')), () => [h('strong', {}, name), h('div', { class: 'leise klein' }, f.tags.slice(0, 6).map(tagName).join(' · ')), h('p', {}, f.text)]),
      h('span', { class: 'fassungsname' }, name),
      h('div', { class: 'sockel' }, Array.from({ length: 5 }, (_, i) => { const s = helfer[i]; if (!s) return h('span', { class: 'loch' }); const [n] = namen(s, lage.sprache);
        return mitTipp(h('button', { type: 'button', class: 'loch voll', 'data-helfer': s.id, 'aria-label': T`${n} herausnehmen`, onclick: () => helferHeraus(f, s.id) }, bild(s.bild, n, 'lochbild')), () => [h('strong', {}, n), h('p', {}, s.text), h('div', { class: 'leise klein' }, T('Klicken nimmt sie heraus'))]); })),
      h('button', { type: 'button', class: 'heraus', title: T('Herausnehmen'), 'aria-label': T`${name} herausnehmen`, onclick: () => heraus(f) }, '✕'));
  };
  const n = Math.min(15, Math.max(leer, eintraege.length + 1)) - eintraege.length;
  return h('section', { class: 'build', id: 'build', 'aria-label': titel }, h('div', { class: 'buildkopf' }, h('h3', {}, titel), h('span', { class: 'leise klein' }, hinweis), knopf),
    h('div', { class: 'fassungen' }, eintraege.map(fassung), Array.from({ length: Math.max(0, n) }, () => h('div', { class: 'fassung frei' }, h('button', { type: 'button', class: 'gemme', tabindex: '-1', 'aria-label': T('Freie Fassung'), onclick: () => frei?.() })))));
}

/** „155 zu maximalem Leben“, wenn man es hat, sonst „# zu maximalem Leben (ab 124)“. Bei „# bis #“ zählt der Durchschnitt, so wie auf der Handelsseite. */
export function eigenschaft(s, da) {
  const wert = s.min ?? s.max;
  const text = da ? statText(s).replace(/# (?:bis|to) #/, 'Ø #') : statText(s);
  if (wert === null) return text;
  if (da && text.split('#').length === 2) return text.replace(/[+-]?#/, komma(wert));
  return `${text} (${da ? '' : s.min === null ? T('bis ') : T('ab ')}${komma(wert)})`;
}

export const modText = (m, sprache) => (sprache === 'de' && m.de ? m.de : m.text);

/** Karte für ein Unique. "lage" kommt aus app.js; "trifft" hebt passende Eigenschaften hervor. */
const KURZ = { dps: 'DPS', pdps: T('Physische DPS'), edps: T('Elementare DPS'), aps: T('Angriffe pro Sekunde'), crit: T('Kritische Trefferchance'), ruestung: T('Rüstung'), ausweichen: T('Ausweichwert'), schild: T('Energieschild'), block: T('Blockchance'), spirit: T('Wille') };
/** "DPS 155 bis 242": was die gerade angebotenen Exemplare haben. */
function wertMarke(id, [von, bis], gesucht) {
  const z = (x) => `${id === 'aps' || id === 'crit' ? komma(Math.round(x * 100) / 100) : Math.round(x)}${id === 'crit' || id === 'block' ? ' %' : ''}`;
  return h('span', { class: `marke${gesucht ? ' gut' : ''}`, title: T('So viel hat es normalerweise, mit Qualität und Runen. Einzelne verderbte Stücke können mehr haben.') }, KURZ[id], ' ', z(von) === z(bis) ? z(bis) : !von ? T`bis ${z(bis)}` : T`${z(von)} bis ${z(bis)}`);
}

export function uniqueKarte(i, { lage, link, marken = [], achtung = [], werte = [], knapp = false, trifft = () => false, plane = lage.planeUnique }) {
  const [haupt, neben] = namen(i, lage.sprache);
  const basis = lage.sprache === 'de' ? i.basisDe ?? i.basis : i.basis;
  const mods = [...i.mods.implizit.map((m) => ({ ...m, implizit: true })), ...i.mods.explizit];
  const punkt = (m) => h('li', { class: [m.implizit ? 'implizit' : '', trifft(m) ? 'gesucht' : ''].join(' ').trim() || null }, modText(m, lage.sprache), m.optional ? h('span', { class: 'leise' }, T(' (möglich)')) : null);
  const sichtbar = mods.length > 7 ? 6 : mods.length;
  return h('article', { class: 'karte' },
    h('div', { class: 'kartenkopf' }, bild(i.bild, haupt, 'kartenbild'),
      h('div', {}, h('h3', {}, haupt), neben ? h('div', { class: 'leise klein' }, neben) : null, h('div', { class: 'klein' }, [basis, zusatzText(i)].filter(Boolean).join(' · '))),
      lage.stern(i)),
    h('div', { class: 'marken' }, h('span', { class: 'marke' }, i.stufe ? T`ab Level ${i.stufe}` : T('Level nicht angegeben')),
      [...new Set(['dps', ...werte])].map((id) => { const s = spanneVon(i, id); return s && KURZ[id] ? wertMarke(id, s, werte.includes(id) && !knapp) : null; }), achtung.map((t) => h('span', { class: 'marke achtung' }, t)), marken.map((t) => h('span', { class: 'marke gut' }, t))),
    h('ul', { class: 'mods' }, mods.slice(0, sichtbar).map(punkt)),
    mods.length > sichtbar ? h('details', {}, h('summary', {}, T`${mods.length - sichtbar} weitere Eigenschaften`), h('ul', { class: 'mods' }, mods.slice(sichtbar).map(punkt))) : null,
    h('div', { class: 'kartenfuss' },
      h('div', {}, h('span', { class: 'leise klein' }, T('üblicher Preis')), h('strong', { class: 'preis' }, geld(i.preis, lage)),
        i.angebote < 10 ? h('span', { class: 'warnung klein' }, T('wenige Angebote, unsicher')) : null),
      h('div', { class: 'kartenknoepfe' }, h('button', { type: 'button', class: 'drehen', title: T('In den Planer legen'), 'aria-label': T`${haupt} in den Planer legen`, onclick: () => plane(i) }, '+ Plan'), h('a', { class: 'haupt', href: link, target: '_blank', rel: 'noopener noreferrer' }, T('Angebote ↗')))));
}
