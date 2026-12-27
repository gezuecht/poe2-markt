// Builds aus Path of Building: Einlesen, Vorschau und die dort berechneten Werte.
import { holeKlassen, holeStatIndex, holeWissen } from './daten.js';
import { api, h, mitTipp, toast } from './dom.js';
import { namen, zahl } from './format.js';
import { bild, eigenschaft } from './karten.js';
import { platzName } from './plan.js';
import { entpacke, istLeererBuild, liesBuild, pobbinKennung } from './pob.js';
import { GEBIET, T } from './sprache.js';

const TEILWERTE = { 'Best Ignite DPS': T('Entzünden'), 'Best Bleed DPS': T('Bluten'), 'Best Poison DPS': T('Vergiftung') };
const PUNKTE = [['Life', T('Leben')], ['EnergyShield', T('Energieschild')], ['Ward', T('Runenschutz')], ['Mana', 'Mana'], ['Spirit', T('Wille')], ['Armour', T('Rüstung')], ['Evasion', T('Ausweichwert')], ['TotalEHP', T('Hält aus')]];
const WIDERSTAND = [['FireResist', T('Feuer'), 'feuer'], ['ColdResist', T('Kälte'), 'kaelte'], ['LightningResist', T('Blitz'), 'blitz'], ['ChaosResist', T('Chaos'), 'chaos']];
/** Große Zahlen kurz: 1,17 Mio. */
const gross = (z) => (z >= 1e6 ? z.toLocaleString(GEBIET, { notation: 'compact', maximumSignificantDigits: 3 }) : zahl(Math.round(z)));

/** Schaden, Leben und Widerstände, wie Path of Building sie berechnet hat. "skills" sind alle Skills der App. */
export function wertetafel(w, skills, lage) {
  const skill = (name) => { const [, mal = '', kern = name] = /^(\d+x )?(.*)$/.exec(name) ?? []; const f = skills.find((x) => x.name === kern); return { f, text: mal + (f ? namen(f, lage.sprache)[0] : TEILWERTE[kern] ?? kern) }; };
  const anteile = w.anteile.map((a) => ({ ...a, ...skill(a.name) }));
  const erster = anteile.find((a) => a.f);
  return h('div', { class: 'werte' },
    h('div', { class: 'schadenstafel' }, erster ? bild(erster.f.bild, erster.text, 'gemmenbild') : null,
      h('div', {}, h('span', { class: 'leise klein' }, T('Schaden pro Sekunde')), h('strong', { class: 'dps' }, w.dps ? gross(w.dps) : '–'),
        w.dps ? h('span', { class: 'klein' }, anteile.length > 1 ? anteile.slice(0, 3).map((a) => `${a.text} ${gross(a.dps)}`).join(' · ') : anteile[0]?.text)
          : h('span', { class: 'leise klein' }, T('Im Code steht kein Schaden. Wähl in Path of Building links oben deinen Hauptskill aus und kopier den Code neu.')))),
    h('div', { class: 'kennzahlen' }, PUNKTE.filter(([id]) => w.zahlen[id] > 0).map(([id, name]) => {
      const e = h('div', { class: 'kennzahl', tabindex: id === 'TotalEHP' ? '0' : null }, h('span', { class: 'leise klein' }, name), h('strong', {}, gross(w.zahlen[id])));
      return id === 'TotalEHP' ? mitTipp(e, () => [h('p', {}, T('So viel Schaden hältst du ungefähr aus, bis du umfällst. Rüstung, Ausweichen und Widerstände sind eingerechnet.'))]) : e;
    })),
    h('div', { class: 'widerstaende' }, WIDERSTAND.filter(([id]) => id in w.zahlen).map(([id, name, farbe]) => {
      const z = Math.round(w.zahlen[id]);
      return h('div', { class: 'widerstand' }, h('span', { class: 'klein' }, name), h('span', { class: 'wertbalken' }, h('i', { class: farbe, style: `width:${Math.max(0, Math.min(100, (z / 75) * 100))}%` })), h('strong', { class: 'klein' }, `${z} %`), h('span', { class: 'leise klein' }, z >= 75 ? '✔' : T`noch ${75 - z}`));
    })));
}

/** Liest einen eingefügten Code oder Link. Gibt den Build zurück oder wirft einen Fehler mit verständlichem Text. */
export async function liesEingabe(text) {
  const t = text.trim();
  if (!t) throw new Error(T('Die Zwischenablage ist leer.'));
  const link = pobbinKennung(t);
  if (!link && /^(?:https?:\/\/|www\.|[\w-]+\.(?:gg|ninja|tw|com|codes|co)\/)/i.test(t)) throw new Error(T('Links gehen nur von pobb.in, andere Seiten erlauben das Laden nicht. Öffne den Build dort in Path of Building und kopier hier den Code hinein.'));
  const { code } = link ? await api(`/api/build?${new URLSearchParams({ link: t })}`) : { code: t };
  const [xml, daten, wissen, index] = await Promise.all([entpacke(code), holeKlassen(), holeWissen(), holeStatIndex()]);
  const build = liesBuild(xml, daten, wissen, index);
  if (istLeererBuild(build)) throw new Error(T('Dieser Build ist noch leer. Lade zuerst deinen Charakter in Path of Building (Schritt 2) und klick danach noch einmal auf „Generate“ und „Copy“.'));
  return build;
}

const zeile = (nr, ...inhalt) => h('li', {}, h('span', { class: 'nummer', 'aria-hidden': 'true' }, nr), h('span', {}, ...inhalt));
const taste = (t) => h('b', { class: 'knopfname' }, t);

/** Was nicht übernommen wird, in ganzen Sätzen. */
function luecken({ skills, fremd, juwelen, zweitwaffe, unlesbar }) {
  return [
    fremd.length ? T`Nicht dabei, weil man dafür keine Gemme schneidet: ${fremd.join(', ')}.` : null,
    skills ? T`${skills} weitere Skills passen nicht mehr in den Plan, 15 gehen.` : null,
    juwelen ? T`Von den Juwelen kommen nur die ersten zwei mit, ${juwelen} bleiben draußen.` : null,
    zweitwaffe ? T('Das zweite Waffenset bleibt draußen, der Planer hat nur eins.') : null,
    unlesbar.length ? T`Nicht lesbar: ${unlesbar.map(platzName).join(', ')}.` : null,
  ].filter(Boolean);
}

function vorschau(build, { daten, basen, lage, bekannter, nimm }) {
  const klasse = daten.klassen.find((k) => k.id === build.klasse);
  const aufstieg = klasse?.aufstieg.find((a) => a.id === build.aufstieg);
  const skills = [...daten.fertigkeiten, ...daten.klassen.flatMap((k) => k.vonSelbst)];
  const fehlt = luecken(build.fehlt);
  const teil = ([platz, { item, name }]) => {
    const u = item.seltenheit === 'unique' ? lage.uniques.find((x) => x.name === name) : null;
    const basis = item.basis ?? basen.find((b) => b.name === u?.basis);
    const text = u ? namen(u, lage.sprache)[0] : item.seltenheit === 'rare' || !basis ? name : namen(basis, lage.sprache)[0];
    return mitTipp(h('span', { class: `fundstueck belegt-${item.seltenheit}`, tabindex: '0' }, bild(u?.bild ?? basis?.bild, text, 'platzbild')), () => [h('strong', { class: `selten-${item.seltenheit}` }, text), h('div', { class: 'leise klein' }, platzName(platz)),
      h('ul', { class: 'mods klein' }, item.eigenschaften.filter((e) => e.art === 'explicit').map((e) => h('li', {}, eigenschaft({ ...e.stat, min: e.wert, max: null }, true))))]);
  };
  return h('div', { class: 'buildfund' },
    h('div', { class: 'fundkopf' }, h('h2', {}, namen(aufstieg ?? klasse ?? { name: T('Klasse unbekannt') }, lage.sprache)[0]), h('span', { class: 'leise' }, [aufstieg && klasse ? namen(klasse, lage.sprache)[0] : null, build.level ? `Level ${build.level}` : null].filter(Boolean).join(' · '))),
    wertetafel(build.werte, skills, lage),
    build.fertigkeiten.length ? h('div', { class: 'fundreihe' }, build.fertigkeiten.map((x) => { const f = skills.find((y) => y.id === x.id); return h('span', { class: 'fundgemme', title: namen(f, lage.sprache)[0] }, bild(f.bild, namen(f, lage.sprache)[0], 'gemmenbild')); })) : null,
    Object.keys(build.teile).length ? h('div', { class: 'fundreihe' }, Object.entries(build.teile).map(teil)) : null,
    fehlt.length ? h('ul', { class: 'leise klein luecken' }, fehlt.map((t) => h('li', {}, t))) : null,
    h('h3', {}, T('Was ist das für ein Charakter?')),
    h('div', { class: 'fundwahl' },
      bekannter ? h('button', { type: 'button', class: 'haupt', onclick: () => nimm('auffrischen') }, h('strong', {}, T`Das ist „${bekannter.name}“`), h('span', { class: 'klein' }, T('Werte und Ausrüstung auffrischen, offene Wünsche bleiben'))) : null,
      h('button', { type: 'button', class: bekannter ? 'drehen' : 'haupt', onclick: () => nimm('eigen') }, h('strong', {}, bekannter ? T('Ein neuer von mir') : T('Das bin ich')), h('span', { class: 'klein' }, T('Die Ausrüstung habe ich schon an'))),
      h('button', { type: 'button', class: 'drehen', onclick: () => nimm('nachbauen') }, h('strong', {}, T('Den will ich nachbauen')), h('span', { class: 'klein' }, T('Die Ausrüstung kommt auf den Einkaufszettel')))));
}

/** Der ganze Bereich „Build holen“. "stand" merkt sich Eingabe, Fehler und den gelesenen Build zwischen zwei Zeichnungen. */
export function importteil(stand, umfeld) {
  const { neu, zu, fruehere } = umfeld;
  const lies = async (text) => {
    if (stand.laedt) return;
    Object.assign(stand, { laedt: true, fehler: '', build: null }); neu();
    try { stand.build = await liesEingabe(text); } catch (e) { stand.fehler = e.message; }
    stand.laedt = false; neu();
  };
  const ausAblage = async () => {
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch { toast(T('Der Browser gibt die Zwischenablage nicht frei. Klick in das Feld und drück Strg+V.')); return; }
    lies(t);
  };
  if (stand.eingang) { const t = stand.eingang; stand.eingang = null; queueMicrotask(() => lies(t)); }
  const feld = h('input', { type: 'text', class: 'codefeld', placeholder: T('Code oder Link von pobb.in hier einfügen'), 'aria-label': T('Code oder Link'), autocomplete: 'off', spellcheck: 'false',
    onpaste: (e) => { e.preventDefault(); e.stopPropagation(); lies(e.clipboardData.getData('text')); }, onchange: (e) => { if (e.target.value.trim()) lies(e.target.value); } });
  return h('section', { class: 'import' },
    h('div', { class: 'importkopf' }, h('h2', {}, T('Charakter aus Path of Building holen')), h('button', { type: 'button', class: 'leiser', onclick: zu }, T('Abbrechen'))),
    stand.build ? vorschau(stand.build, { ...umfeld, bekannter: fruehere(stand.build) }) : [
      h('p', { class: 'leise' }, T('Path of Building ist ein kostenloses Programm, das deinen Charakter mit deiner Anmeldung vom Spiel lädt und den Schaden ausrechnet. Von dort kommt alles mit einem Code hierher.')),
      h('ol', { class: 'importschritte' },
        zeile(1, T('In Path of Building (für PoE 2) auf'), ' ', taste('Import/Export Build'), ' ', T('klicken, bei'), ' ', taste('Authorize with Path of Exile'), ' ', T('anmelden und dann auf'), ' ', taste('Start'), ' ', T('klicken.')),
        zeile(2, T('Deinen Charakter auswählen. Dann erst auf'), ' ', taste('Passive Tree and Jewels'), ' ', T('und danach auf'), ' ', taste('Items and Skills'), ' ', T('klicken.')),
        zeile(3, T('Darunter auf'), ' ', taste('Generate'), ' ', T('und dann auf'), ' ', taste('Copy'), ' ', T('klicken.')),
        zeile(4, T('Hier einfügen. Fertig.'))),
      h('div', { class: 'importfeld' }, h('button', { type: 'button', class: 'haupt', disabled: Boolean(stand.laedt), onclick: ausAblage }, stand.laedt ? T('Wird gelesen …') : T('Aus Zwischenablage einfügen')), feld),
      stand.fehler ? h('p', { class: 'warnung' }, stand.fehler) : null,
      h('p', { class: 'leise klein' }, T('Das geht auch mit Builds aus Guides, wenn dort ein Code für Path of Building oder ein Link von pobb.in steht.'), ' ', h('a', { href: 'https://pathofbuilding.community', target: '_blank', rel: 'noopener noreferrer' }, T('Path of Building herunterladen ↗')))],
    stand.build ? h('button', { type: 'button', class: 'leiser', onclick: () => { stand.build = null; neu(); } }, T('Anderen Code einfügen')) : null);
}
