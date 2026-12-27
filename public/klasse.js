// Klassen-Bereich: Fertigkeiten, passende Ausrüstung und Aufstiegsklassen.
import { holeKlassen, holeWissen } from './daten.js';
import { $, fliege, h, liesZahl, melde, nachKlick, mitTipp, speicher } from './dom.js';
import { namen, passt, suchtext, weich } from './format.js';
import { bild, buildkasten, geld, glut, uniqueKarte } from './karten.js';
import { besteBasen, bewerte, filterTags, levelplan, passendeFertigkeiten, tagName, uniquesFuerKlasse } from './passend.js';
import { ARTEN, artZuKlasse, klassenZu, leereMaske, suchlink } from './suche.js';
import { istLevel } from './plan.js';
import { holeLevel, setzeLevel, starteSuche } from './suchmaske.js';
import { T } from './sprache.js';

const ATTRIBUT = { str: T('Stärke'), dex: T('Geschick'), int: T('Intelligenz') };
const ART_NAME = { 'weapon.onemace': T('Einhandstreitkolben'), 'weapon.twomace': T('Zweihandstreitkolben'), 'weapon.bow': T('Bogen'), 'weapon.spear': T('Speer'), 'weapon.wand': T('Zauberstab'), 'weapon.sceptre': T('Zepter'), 'weapon.staff': T('Stab'),
  'weapon.crossbow': T('Armbrust'), 'weapon.onesword': T('Einhandschwert'), 'weapon.twosword': T('Zweihandschwert'), 'weapon.warstaff': T('Kampfstab'), 'weapon.dagger': T('Dolch'), 'weapon.trap': T('Falle'), 'weapon.talisman': 'Talisman' };
/** Schlagwörter, die über die Ausrüstung wenig aussagen. */
const NEBENSACHE = ['area', 'trigger', 'persistent'];

let daten = null;
let wissen = null;
let lage = null;
const k = { id: speicher('klasse'), reiter: 'fertigkeiten', tag: null, offen: null, zeige: false, mehr: {}, weite: 10, text: '', wahl: false, ganz: false, ausr: 'uniques', passend: true, gruppe: null, teil: null };

/** Übernimmt die Klasse aus dem Planer. */
export function setzeKlasse(id) { if (id !== k.id) Object.assign(k, { id, tag: null, offen: null, mehr: {}, text: '', gruppe: null, teil: null }); speicher('klasse', id); }

const klasse = () => daten.klassen.find((x) => x.id === k.id);
const zeichneNeu = () => zeichneKlasse(lage);
const neuFallsOffen = () => { if (lage.istOffen('klasse')) zeichneNeu(); };
const plan = () => lage.charakterFuer(k.id);
const alleFertigkeiten = () => [...daten.klassen.flatMap((x) => x.vonSelbst), ...daten.fertigkeiten];
/** Die Fertigkeiten, die man gerade benutzt; sie stehen im Plan der Klasse. */
const meine = () => (plan()?.fertigkeiten ?? []).map((x) => alleFertigkeiten().find((f) => f.id === x.id)).filter(Boolean);
/** Öffnet die Skills, zum Beispiel aus dem Planer; mit id gleich den einen. */
export function zeigeFertigkeiten(id = null) { Object.assign(k, { reiter: 'fertigkeiten', tag: null, text: '', offen: id, zeige: Boolean(id) }); }

function klassenwahl() {
  return h('div', { class: 'klassenwahl', role: 'group', 'aria-label': T('Klasse') }, daten.klassen.map((x) => {
    const [haupt] = namen(x, lage.sprache);
    return h('button', { type: 'button', class: `klassenknopf ${x.attribute.join('-')}${x.id === k.id ? ' an' : ''}`, 'aria-pressed': String(x.id === k.id),
      onclick: () => { setzeKlasse(x.id); k.wahl = false; zeichneNeu(); } },
    h('strong', {}, haupt), h('span', { class: 'klein' }, x.waffen.map((w) => ART_NAME[w]).join(', ')));
  }));
}

function levelfeld() {
  return h('label', { class: 'feld levelfeld' }, h('span', {}, T('Mein Level')), h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: holeLevel() ?? '', placeholder: T('z. B. 25'),
    onchange: (e) => {
      const w = e.target.value.trim() ? liesZahl(e.target.value) : null;
      if (!istLevel(w)) { melde(T('Bitte ein Level von 1 bis 100 eingeben.')); e.target.value = holeLevel() ?? ''; return; }
      melde(); setzeLevel(w); nachKlick(neuFallsOffen);
    } }));
}

// ---------- Fertigkeiten ----------
const FILTERGRUPPEN = [[T('Schaden'), ['fire', 'cold', 'lightning', 'chaos', 'physical']], [T('Gestalt und Helfer'), ['wyvern', 'bear', 'wolf', 'minion', 'totem', 'trap', 'grenade']],
  [T('Angriff oder Zauber'), ['attack', 'melee', 'strike', 'slam', 'projectile', 'spell']], [T('Wirkung'), ['curse', 'mark', 'herald', 'warcry', 'banner', 'persistent']]];
const WICHTIG = FILTERGRUPPEN.flatMap(([, l]) => l);
/** Die aussagekräftigsten Schlagwörter zuerst. */
const wichtigste = (f, n) => WICHTIG.filter((t) => f.tags.includes(t) && !(t === 'attack' && f.tags.includes('melee'))).slice(0, n);
const knopf = (text, an, onclick, extra) => h('button', { type: 'button', class: an ? 'an' : null, 'aria-pressed': String(an), onclick }, text, extra);
const gemmenpreis = (art, stufe) => { const i = lage.items.find((x) => x.name === `Uncut ${art} Gem (Level ${stufe})`); return i ? geld(i.preis, lage, { stapel: true }) : null; };

let listenort = 0; // in schmalen Fenstern wechseln Galerie und Einzelheiten, dann merkt sich das die Stelle
/** Zeigt einen Skill rechts an; "wechseln" öffnet ihn in schmalen Fenstern statt der Galerie. */
function waehle(f, wechseln = true) {
  k.offen = f.id;
  if (wechseln && !k.zeige) { listenort = $('inhalt').scrollTop; k.zeige = true; }
  if (k.reiter !== 'fertigkeiten' || !$('werkstatt')) { k.reiter = 'fertigkeiten'; zeichneNeu(); $('inhalt').scrollTop = 0; return; }
  $('werkstatt').classList.toggle('ausgewaehlt', k.zeige);
  aktualisiere();
  if (k.zeige) $('inhalt').scrollTop = 0;
}
function zurueck() { k.zeige = false; $('werkstatt').classList.remove('ausgewaehlt'); $('inhalt').scrollTop = listenort; }

const guides = () => h('p', { class: 'kasten klein' }, T('Alles hier kommt aus den Spieldaten. Welcher Build gerade am stärksten ist, weiß die App nicht. Dafür gibt es Guides: '),
  h('a', { href: 'https://maxroll.gg/poe2/build-guides', target: '_blank', rel: 'noopener noreferrer' }, 'Maxroll ↗'), T(' und was andere spielen: '), h('a', { href: 'https://poe.ninja/poe2/builds', target: '_blank', rel: 'noopener noreferrer' }, 'poe.ninja ↗'));

/** Der Kasten mit allen Skills, die man spielt. */
function build() {
  const eintraege = (plan()?.fertigkeiten ?? []).map((x) => ({ f: alleFertigkeiten().find((f) => f.id === x.id), helfer: x.helfer.map((id) => ({ id, name: '?', ...daten.helfer[id] })) })).filter((x) => x.f);
  const hier = k.reiter === 'fertigkeiten';
  return buildkasten({ eintraege, titel: T('Dein Build'), lage, aktiv: hier ? k.offen : null, leer: hier ? 9 : 0,
    hinweis: eintraege.length ? (hier ? T('Klick auf einen Skill, dann such dir unten Gemmen für seine Fassungen aus.') : T('Die Ausrüstung richtet sich nach allen Skills zusammen.')) : hier ? T('Klick unten auf die Skills, die du spielst.') : T('Noch leer, deshalb siehst du alles für deine Klasse.'),
    knopf: hier ? h('button', { type: 'button', class: 'haupt', disabled: !eintraege.length, onclick: () => { Object.assign(k, { reiter: 'ausruestung', ausr: 'uniques', passend: true, gruppe: null, teil: null, mehr: {} }); zeichneNeu(); $('inhalt').scrollTop = 0; } }, T('Passende Ausrüstung'))
      : h('button', { type: 'button', class: 'drehen', onclick: () => { zeigeFertigkeiten(); zeichneNeu(); $('inhalt').scrollTop = 0; } }, eintraege.length ? T('Skills ändern') : T('Skills aussuchen')),
    ansehen: (f) => waehle(f), frei: hier ? null : () => { zeigeFertigkeiten(); zeichneNeu(); }, heraus: (f) => lage.schalteFertigkeit(f, klasse()), helferHeraus: (f, s) => lage.schalteHelfer(f, s, klasse()) });
}
const inBuild = (id) => $('build')?.querySelector(`[data-skill="${CSS.escape(id)}"] .gemme`);

/** Bringt Kasten, Galerie und Einzelheiten auf den neuen Stand, ohne die Seite neu aufzubauen. */
function aktualisiere() {
  if (!$('build') || !daten) return;
  $('build').replaceWith(build());
  if (k.reiter !== 'fertigkeiten') return;
  const da = new Set(meine().map((f) => f.id));
  for (const e of document.querySelectorAll('.kachel')) { e.classList.toggle('drin', da.has(e.dataset.id)); e.classList.toggle('an', e.dataset.id === k.offen); }
  const d = $('fdetail');
  if (d && k.offen && d.dataset.id !== k.offen) { d.replaceWith(fertigkeitsdetail(alleFertigkeiten().find((f) => f.id === k.offen), holeLevel())); return; }
  if (!d) return;
  const helfer = plan()?.fertigkeiten.find((x) => x.id === d.dataset.id)?.helfer ?? [];
  for (const e of d.querySelectorAll('[data-gemme]')) { const an = helfer.includes(e.dataset.gemme); e.classList.toggle('da', an); e.setAttribute('aria-pressed', String(an)); }
  d.querySelector('.absenden').replaceWith(ausruestknopf(alleFertigkeiten().find((f) => f.id === d.dataset.id)));
}
document.addEventListener('plan-geaendert', () => {
  if (!lage?.istOffen('klasse')) return;
  if (k.reiter === 'ausruestung') zeichneNeu(); else aktualisiere();
});

/** Klick in der Galerie: Der Skill fliegt in den Build. Ist er schon drin, wird er nur gezeigt. */
async function nimm(f, von) {
  const start = von.getBoundingClientRect();
  const neu = !meine().some((x) => x.id === f.id);
  waehle(f, !neu);
  if (!neu) return;
  await lage.schalteFertigkeit(f, klasse());
  const ziel = inBuild(f.id);
  if (ziel) { ziel.scrollIntoView({ block: 'nearest', inline: 'nearest' }); fliege(start, ziel, f.bild); }
}
async function nimmGemme(f, s, von) {
  const start = von.getBoundingClientRect();
  await lage.schalteHelfer(f, s.id, klasse());
  fliege(start, $('build')?.querySelector(`[data-skill="${CSS.escape(f.id)}"] [data-helfer="${CSS.escape(s.id)}"]`), s.bild);
}
const ausruestknopf = (f) => { const da = meine().some((x) => x.id === f.id); return h('div', { class: 'absenden' }, h('button', { type: 'button', class: da ? 'drehen' : 'haupt', onclick: () => (da ? lage.schalteFertigkeit(f, klasse()) : nimm(f, $('fdetail').querySelector('.fertigkeitsbild'))) }, da ? T('Aus dem Build nehmen') : T('In den Build'))); };

const stufenzeile = (f, level) => (!f.level ? T('von Anfang an dabei') : T`ab Level ${f.level}${level && f.level > level ? T`, dir fehlen noch ${f.level - level}` : ''}`);
function kachel(f, level, drin) {
  const [haupt] = namen(f, lage.sprache);
  const zu = level && f.level > level;
  return mitTipp(h('button', { type: 'button', class: `kachel ${glut(f.tags)}${zu ? ' gesperrt' : ''}${drin ? ' drin' : ''}${f.id === k.offen ? ' an' : ''}`, 'data-id': f.id, onclick: (e) => nimm(f, e.currentTarget.querySelector('.kachelbild')) },
    bild(f.bild, haupt, 'kachelbild'), h('span', {}, weich(haupt)), f.level ? h('span', { class: 'kachellevel' }, f.level) : null),
  () => [h('strong', {}, haupt), h('div', { class: 'leise klein' }, wichtigste(f, 6).map(tagName).join(' · ')), h('div', { class: `klein ${zu ? 'warnung' : 'ok'}` }, stufenzeile(f, level)), h('p', {}, f.text)]);
}

/** Unterstützungsgemmen, nach Gemmenstufe geordnet; ein Klick setzt sie in die Fassungen. */
function helferteil(f) {
  const alle = f.helfer.map((id) => ({ id, ...daten.helfer[id] })).filter((s) => s.name);
  if (!alle.length) return null;
  const drin = plan()?.fertigkeiten.find((x) => x.id === f.id)?.helfer ?? [];
  const stufen = [...new Set(alle.map((s) => s.stufe))].sort((a, b) => (a ?? 99) - (b ?? 99));
  return h('section', { class: 'helferteil' },
    h('div', { class: 'helferkopf' }, h('div', {}, h('h3', {}, T('Gemmen für diesen Skill')), h('p', { class: 'leise klein' }, T('Vom Spiel empfohlen. Klick eine an, und sie springt oben in die Fassung. Bis zu 5 passen rein.'))),
      h('div', { class: 'gruppe', role: 'group', 'aria-label': T('Erklärungen') }, knopf(T('Kurz'), !k.ganz, () => { k.ganz = false; zeichneNeu(); }), knopf(T('Ganze Texte'), k.ganz, () => { k.ganz = true; zeichneNeu(); }))),
    stufen.map((stufe) => {
      const preis = stufe ? gemmenpreis('Support', stufe) : null;
      return h('section', { class: 'stufe' }, h('div', { class: 'stufenkopf' }, h('h4', {}, stufe ? T`Gemmenstufe ${stufe}` : T('Ohne Stufenangabe')), stufe ? h('span', { class: 'leise klein' }, T`ungeschliffene Unterstützungsgemme ab Stufe ${stufe}`, preis ? [': ', preis] : null) : null),
        h('div', { class: `helfer${k.ganz ? ' ganz' : ''}` }, alle.filter((s) => s.stufe === stufe).map((s) => {
          const [name] = namen(s, lage.sprache);
          return h('button', { type: 'button', class: drin.includes(s.id) ? 'da' : null, 'data-gemme': s.id, 'aria-pressed': String(drin.includes(s.id)), title: k.ganz ? null : s.text, onclick: (e) => nimmGemme(f, s, e.currentTarget.querySelector('.helferbild')) },
            bild(s.bild, name, 'helferbild'), h('span', {}, h('strong', {}, name), h('span', { class: 'gemmentext leise klein' }, s.text)));
        })));
    }));
}

function fertigkeitsdetail(f, level) {
  const [haupt, neben] = namen(f, lage.sprache);
  const zu = level && f.level > level;
  const preis = f.stufe ? gemmenpreis(f.dauerhaft ? 'Spirit' : 'Skill', f.stufe) : null;
  return h('article', { class: `fdetail ${glut(f.tags)}`, id: 'fdetail', 'data-id': f.id },
    h('button', { type: 'button', class: 'zurueck', onclick: zurueck }, T('← Alle Skills')),
    h('div', { class: 'fkopf' }, bild(f.bild, haupt, 'fertigkeitsbild'), h('div', {}, h('h2', {}, haupt), neben ? h('div', { class: 'leise klein' }, neben) : null), ausruestknopf(f)),
    h('p', { class: 'ftext' }, f.text),
    h('div', { class: 'marken' }, f.tags.filter((t) => !['sustained', 'repeatable', 'payoff', 'conditional', 'meta'].includes(t)).map((t) => h('span', { class: `marke tag-${t}` }, tagName(t)))),
    h('p', { class: 'klein' }, h('span', { class: zu ? 'warnung' : 'ok' }, f.level ? T`Ab Level ${f.level}${level ? (zu ? T`, dir fehlen noch ${f.level - level}` : T(', kannst du schon')) : ''}` : T('Von Anfang an dabei')),
      h('span', { class: 'leise' }, ' · ', f.vonSelbst ? T('bringt die Waffe, der Schild oder die Gestalt mit') : f.dauerhaft ? T`ungeschliffene Geistgemme ab Stufe ${f.stufe}` : T`ungeschliffene Fertigkeitengemme ab Stufe ${f.stufe}`), ...(preis ? [h('span', { class: 'leise' }, ': '), preis] : [])),
    helferteil(f), guides());
}

function fertigkeitenteil(kl, level) {
  const klassenliste = passendeFertigkeiten(daten.fertigkeiten, kl);
  const alle = [...kl.vonSelbst, ...klassenliste];
  const anzahl = new Map(filterTags(alle));
  if (k.tag && !anzahl.has(k.tag)) k.tag = null;
  const liste = h('div', { class: 'fliste', id: 'fliste' });
  let gezeigt = null;
  const fuelle = () => {
    const benutzt = new Set(meine().map((f) => f.id));
    const sichtbar = alle.filter((f) => (!k.tag || f.tags.includes(k.tag)) && (!k.text.trim() || passt(` ${suchtext(f)} `, k.text)));
    const selbst = sichtbar.filter((f) => f.vonSelbst);
    const rest = sichtbar.filter((f) => !f.vonSelbst);
    const da = level ? rest.filter((f) => f.level <= level).reverse() : [];
    const spaeter = level ? rest.filter((f) => f.level > level) : rest;
    gezeigt ??= alleFertigkeiten().find((f) => f.id === k.offen) ?? da[0] ?? selbst[0] ?? spaeter[0] ?? null;
    const block = (titel, l) => (l.length ? [h('h3', {}, titel, h('span', { class: 'anzahl' }, l.length)), h('div', { class: 'kacheln' }, l.map((f) => kachel(f, level, benutzt.has(f.id))))] : []);
    liste.replaceChildren(...(sichtbar.length ? [...block(T('Von Anfang an dabei'), selbst), ...block(T`Nutzbar mit Level ${level}`, da), ...block(level ? T('Kommt später') : T('Nach Level'), spaeter), h('p', { class: 'leise klein' }, T('Du kannst auch Fertigkeiten anderer Klassen benutzen, wenn du die Attribute und die Waffe dafür hast.'))] : [h('p', { class: 'leer' }, T('Keine Fertigkeit passt dazu.'))]));
  };
  fuelle();
  if (gezeigt) k.offen = gezeigt.id;
  const nimmTag = (t) => { k.tag = t; zeichneNeu(); };
  const gruppen = FILTERGRUPPEN.map(([titel, tags]) => [titel, tags.filter((t) => anzahl.has(t))]).filter(([, tags]) => tags.length);
  const filterfeld = h('select', { class: 'filterfeld', 'aria-label': T('Fertigkeiten filtern'), onchange: (e) => nimmTag(e.target.value || null) }, h('option', { value: '' }, T`Alle Skills (${alle.length})`),
    gruppen.map(([titel, tags]) => h('optgroup', { label: titel }, tags.map((t) => h('option', { value: t, selected: t === k.tag }, `${tagName(t)} (${anzahl.get(t)})`)))));
  return [
    h('div', { class: `werkstatt${k.zeige ? ' ausgewaehlt' : ''}`, id: 'werkstatt' },
      h('div', { class: 'fspalte', id: 'fspalte' }, h('div', { class: 'suchzeile' }, h('input', { type: 'search', value: k.text, placeholder: T('Skill suchen'), 'aria-label': T('Skill suchen'), oninput: (e) => { k.text = e.target.value; fuelle(); } }), filterfeld), liste),
      gezeigt ? fertigkeitsdetail(gezeigt, level) : h('p', { class: 'leer' }, T('Kein Skill gefunden.'))),
  ];
}

// ---------- Ausrüstung ----------
const teilname = (id) => ARTEN.flatMap(([, , l]) => l).find(([art]) => art === artZuKlasse(id))?.[1] ?? id;
const REIHENFOLGE = ['Body Armour', 'Helmet', 'Gloves', 'Boots'];
const teilbilder = (urls) => h('span', { class: 'teilbilder' }, urls.map((u) => bild(u, '', 'teilbild')));
/** Zweite Reihe mit Bildern: Körperrüstung, Helm, Handschuhe … null, wenn es nur eine Sorte gibt. */
function teilwahl(treffer) {
  const sorten = Map.groupBy(treffer, (x) => x.item.klasse);
  if (sorten.size < 2) { k.teil = null; return null; }
  if (!sorten.has(k.teil)) k.teil = null;
  const rang = (id) => (REIHENFOLGE.indexOf(id) + 1) || 99;
  const bilder = Map.groupBy(treffer.filter((x) => x.item.bild), (x) => x.item.klasse);
  const eins = (id, text, anzahl, urls) => h('button', { type: 'button', class: k.teil === id ? 'an' : null, 'aria-pressed': String(k.teil === id), onclick: () => { k.teil = id; zeichneNeu(); } }, teilbilder(urls), h('span', {}, text), h('span', { class: 'anzahl' }, anzahl));
  return h('div', { class: 'teilwahl', role: 'group', 'aria-label': T('Genauer') }, eins(null, T('Alle'), treffer.length, [...bilder.values()].slice(0, 3).map(([x]) => x.item.bild)),
    [...sorten].sort(([a], [c]) => rang(a) - rang(c)).map(([id, l]) => eins(id, teilname(id), l.length, (bilder.get(id) ?? []).slice(0, 1).map((x) => x.item.bild))));
}

function ausruestungsteil(kl, level) {
  const benutzt = k.passend ? meine() : [];
  const jeFertigkeit = benutzt.map((f) => f.tags.filter((t) => !NEBENSACHE.includes(t)));
  const tags = [...new Set(jeFertigkeit.flat())];
  const gruppen = uniquesFuerKlasse(lage.uniques, kl, level, tags, jeFertigkeit, { alleRuestung: true });
  const auswahl = meine().length ? h('div', { class: 'feld' }, h('span', {}, T('Passend zu')), h('div', { class: 'reiter' }, knopf(T('Meinem Build'), k.passend, () => { Object.assign(k, { passend: true, mehr: {} }); zeichneNeu(); }), knopf(T('Alles für die Klasse'), !k.passend, () => { Object.assign(k, { passend: false, mehr: {} }); zeichneNeu(); }))) : null;
  const marken = (x) => (benutzt.length ? [benutzt.length > 1 && x.passtZu.length ? T`passt zu ${x.passtZu.length} von ${benutzt.length}: ${x.passtZu.slice(0, 3).map((nr) => namen(benutzt[nr], lage.sprache)[0]).join(', ')}${x.passtZu.length > 3 ? ' …' : ''}` : null, ...x.gruende.map(tagName)].filter(Boolean) : []);
  /** „braucht 31 Geschick“; ohne Zahl, wenn eine Eigenschaft die Anforderung ändert. */
  const achtung = (x) => {
    const bedarf = [...x.item.mods.implizit, ...x.item.mods.explizit].some((m) => /attribute requirements/i.test(m.text)) ? null : wissen?.basen.find((b) => b.name === x.item.basis)?.bedarf;
    return x.fremd.map((a) => (bedarf?.[a] ? T`braucht ${bedarf[a]} ${ATTRIBUT[a]}` : T`braucht ${ATTRIBUT[a]}`));
  };
  const link = (i) => suchlink(lage.liga, { ...leereMaske(), seltenheit: 'unique', gegenstand: { name: i.name, typ: i.basis, text: i.name }, werte: level ? { bedarf: { min: null, max: level } } : {} });
  const selten = [...kl.waffen.map((w) => [w, ART_NAME[w]]), ['armour.chest', T('Körperrüstung')], ['armour.helmet', T('Helm')], ['armour.gloves', T('Handschuhe')], ['armour.boots', T('Stiefel')], ['accessory.ring', 'Ring'], ['accessory.amulet', T('Amulett')], ['accessory.belt', T('Gürtel')]];
  const wahl = h('div', { class: 'reiter', role: 'group', 'aria-label': T('Seltenheit') }, knopf('Uniques', k.ausr === 'uniques', () => { k.ausr = 'uniques'; zeichneNeu(); }), knopf(T('Seltene Ausrüstung und Grundgegenstände'), k.ausr === 'selten', () => { k.ausr = 'selten'; zeichneNeu(); }));
  if (k.ausr === 'selten') {
    return [wahl, h('div', { class: 'kasten' }, h('h3', {}, T`Seltene Ausrüstung suchen${level ? T` bis Level ${level}` : ''}`), h('p', { class: 'leise klein' }, T('Beim Leveln sind seltene Gegenstände oft die günstigste Wahl. Ein Klick füllt die Suche aus.')),
      h('div', { class: 'teilwahl' }, selten.map(([art, name]) => h('button', { type: 'button', onclick: () => starteSuche({ art, seltenheit: 'rare' }) }, teilbilder(basenbild(art, level)), h('span', {}, name))))),
    basenteil(kl, level) ?? h('p', { class: 'leise' }, T('Trag oben dein Level ein, dann siehst du hier die besten Grundgegenstände dafür.'))];
  }
  if (!gruppen.some((g) => g.name === k.gruppe)) k.gruppe = null;
  const gewaehlt = gruppen.find((g) => g.name === k.gruppe);
  const teile = teilwahl(gewaehlt?.treffer ?? []);
  if (!teile) k.teil = null;
  return [
    wahl, h('div', { class: 'auswahlzeile' }, auswahl, gruppen.length > 1 ? h('div', { class: 'feld' }, h('span', {}, T('Zeigen')), h('div', { class: 'reiter' }, knopf(T('Alles'), !k.gruppe, () => { Object.assign(k, { gruppe: null, teil: null }); zeichneNeu(); }), gruppen.map((g) => knopf(g.name, k.gruppe === g.name, () => { Object.assign(k, { gruppe: g.name, teil: null }); zeichneNeu(); }, h('span', { class: 'anzahl' }, g.treffer.length))))) : null), teile,
    h('p', { class: 'leise' }, benutzt.length ? T('Ganz vorn steht, was zu den meisten deiner Skills passen könnte. Verglichen werden nur die Schlagwörter, der Schaden wird nicht berechnet.') : T`Uniques, die du als ${namen(kl, lage.sprache)[0]}${level ? T` mit Level ${level}` : ''} tragen kannst.`),
    gruppen.some((g) => g.treffer.some((x) => x.fremd.length)) ? h('p', { class: 'leise klein' }, T('Bei Rüstung mit gelbem Hinweis fehlt deiner Klasse ein Attribut. Tragen kannst du sie, wenn du es über Ringe, Amulett oder den Fertigkeitsbaum bekommst.')) : null,
    ...(gruppen.length ? (gewaehlt ? [k.teil ? { name: teilname(k.teil), treffer: gewaehlt.treffer.filter((x) => x.item.klasse === k.teil) } : gewaehlt] : gruppen).flatMap((g) => {
      const n = k.mehr[g.name] ?? (k.gruppe ? 24 : 4);
      return [h('h3', { class: 'gruppentitel' }, g.name, h('span', { class: 'leise' }, ` ${g.treffer.length}`)),
        h('div', { class: 'karten' }, g.treffer.slice(0, n).map((x) => uniqueKarte(x.item, { lage, link: link(x.item), marken: marken(x), achtung: achtung(x), trifft: (m) => bewerte({ mods: { implizit: [], explizit: [m] } }, tags).punkte > 0 }))),
        g.treffer.length > n ? h('button', { type: 'button', class: 'mehr', onclick: () => { k.mehr[g.name] = n + 12; zeichneNeu(); } }, T`Mehr ${g.name} zeigen (${g.treffer.length - n})`) : null];
    }) : [h('p', { class: 'leer' }, T('Dazu gibt es für dein Level keine passenden Uniques. Versuch es mit seltener Ausrüstung.'))]),
  ].filter(Boolean);
}

/** Bild eines Grundgegenstands dieser Art, möglichst passend zum Level. */
function basenbild(art, level) {
  const klassen = klassenZu(art);
  const l = (wissen?.basen ?? []).filter((b) => b.bild && klassen.includes(b.klasse) && (b.level ?? 0) <= (level ?? 100));
  return l.length ? [l.reduce((a, b) => ((b.level ?? 0) > (a.level ?? 0) ? b : a)).bild] : [];
}

/** Die besten Grundgegenstände, die man mit dem Level schon tragen kann. */
function basenteil(kl, level) {
  if (!wissen || !level) return null;
  const l = besteBasen(wissen.basen, kl, level, klassenZu);
  return h('div', { class: 'kasten' }, h('h3', {}, T`Beste Grundgegenstände bis Level ${level}`), h('p', { class: 'leise klein' }, T('Auf diese Namen lohnt es sich zu achten, wenn etwas auf den Boden fällt oder du Seltenes suchst. Sortiert nach Level, nicht nach Stärke.')),
    h('div', { class: 'basen' }, l.map((b) => h('button', { type: 'button', class: 'basis', title: T('Seltene davon suchen'), onclick: () => starteSuche({ seltenheit: 'rare', gegenstand: { name: null, typ: b.name, text: b.de ?? b.name } }) }, bild(b.bild, b.name, 'helferbild'), h('span', {}, namen(b, lage.sprache)[0], h('span', { class: 'leise klein' }, `${wissen.klassen[b.klasse]?.[1] ?? ''} · Level ${b.level}`))))));
}

// ---------- Levelplan ----------
function levelplanteil(kl, level) {
  const ab = level ?? 0;
  const plan = levelplan(ab, k.weite, passendeFertigkeiten(daten.fertigkeiten, kl), lage.uniques, kl, wissen?.basen ?? [], klassenZu);
  return [h('p', { class: 'leise' }, level ? T('Was wird mit den nächsten Leveln neu?') : T('Trag oben dein Level ein, dann beginnt der Plan dort.')),
    h('div', { class: 'reiter unter', role: 'group', 'aria-label': T('Zeitraum') }, [5, 10, 20, 40].map((n) => h('button', { type: 'button', class: k.weite === n ? 'an' : null, 'aria-pressed': String(k.weite === n), onclick: () => { k.weite = n; zeichneNeu(); } }, T`nächste ${n} Level`))),
    plan.length ? h('ol', { class: 'levelplan' }, plan.map((s) => h('li', {}, h('div', { class: 'levelzahl' }, h('span', { class: 'leise klein' }, 'Level'), s.level), h('div', {},
      s.fertigkeiten.length ? h('div', { class: 'planzeile' }, h('span', { class: 'planart' }, T('Fertigkeiten')), s.fertigkeiten.map((f) => h('button', { type: 'button', class: 'basis', title: f.text, onclick: () => { Object.assign(k, { reiter: 'fertigkeiten', tag: null, text: '' }); waehle(f); } }, bild(f.bild, f.name, 'helferbild'), h('span', {}, namen(f, lage.sprache)[0], h('span', { class: 'leise klein' }, f.dauerhaft ? T('dauerhaft') : wichtigste(f, 2).map(tagName).join(' · ')))))) : null,
      s.uniques.length ? h('div', { class: 'planzeile' }, h('span', { class: 'planart' }, 'Uniques'), s.uniques.map((u) => h('button', { type: 'button', class: 'basis', onclick: () => starteSuche({ seltenheit: 'unique', gegenstand: { name: u.name, typ: u.basis, text: u.de ?? u.name } }, null, true) }, bild(u.bild, u.name, 'helferbild'), h('span', { class: 'selten-unique' }, namen(u, lage.sprache)[0], h('span', { class: 'leise klein' }, geld(u.preis, lage))))), s.mehr ? h('span', { class: 'leise klein' }, T`und ${s.mehr} teurere`) : null) : null,
      s.basen.length ? h('div', { class: 'planzeile klein' }, h('span', { class: 'planart' }, T('Neue Waffen')), s.basen.map((b) => namen(b, lage.sprache)[0]).join(', ')) : null)))) : h('p', { class: 'leer' }, T('In diesem Bereich kommt nichts Neues dazu.'))];
}

// ---------- Aufstiegsklassen ----------
const aufstiegsteil = (kl) => [h('div', { class: 'aufstiege' }, kl.aufstieg.map((a) => h('section', { class: 'kasten aufstieg', style: a.farbe ? `--farbe: ${a.farbe}` : null },
  h('h3', {}, namen(a, lage.sprache)[0]), h('div', { class: 'leise klein' }, namen(a, lage.sprache)[1] ?? ''), a.spruch ? h('p', { class: 'spruch' }, a.spruch) : null,
  a.talente.map((t) => h('details', {}, h('summary', {}, t.name), t.texte.length ? h('ul', { class: 'mods' }, t.texte.map((x) => h('li', {}, x))) : h('p', { class: 'leise klein' }, T('Dazu steht kein Text in den Spieldaten.')))))))];

export async function zeichneKlasse(neueLage) {
  lage = neueLage;
  const ziel = $('inhalt');
  if (!daten) {
    ziel.replaceChildren(h('p', { class: 'leer' }, T('Klassen werden geladen …')));
    try { daten = await holeKlassen(); } catch (e) { ziel.replaceChildren(h('p', { class: 'warnung' }, T`Klassen nicht geladen: ${e.message}`), h('button', { class: 'drehen', onclick: zeichneNeu }, T('Nochmal versuchen'))); return; }
    if (!lage.istOffen('klasse')) return; // inzwischen woanders
  }
  if (!wissen) holeWissen().then((w) => { wissen = w; if (lage.istOffen('klasse') && ['ausruestung', 'levelplan'].includes(k.reiter)) zeichneNeu(); }).catch(() => {});
  const scroll = ziel.scrollTop;
  const kl = klasse();
  const level = holeLevel();
  const reiter = [['fertigkeiten', 'Skills'], ['ausruestung', T('Ausrüstung')], ['levelplan', T('Levelplan')], ['aufstieg', T('Aufstiegsklassen')]];
  const listenlage = $('fspalte')?.scrollTop ?? 0;
  const detaillage = $('fdetail')?.scrollTop ?? 0;
  ziel.replaceChildren(h('section', { class: 'seite' },
    ...(!kl || k.wahl ? [h('h2', { class: 'frage' }, T('Welche Klasse spielst du?')), klassenwahl()] : []),
    ...(kl ? [
      h('div', { class: 'klassenkopf' }, h('div', {}, h('div', { class: 'klassenname' }, h('h2', {}, namen(kl, lage.sprache)[0]), h('button', { type: 'button', class: 'leiser klein', 'aria-expanded': String(k.wahl), onclick: () => { k.wahl = !k.wahl; zeichneNeu(); } }, k.wahl ? T('Auswahl schließen') : T('Klasse wechseln'))),
        h('div', { class: 'leise klein' }, `${kl.attribute.map((a) => ATTRIBUT[a]).join(T(' und '))} · ${kl.waffen.map((w) => ART_NAME[w]).join(', ')}`)), levelfeld(),
      h('div', { class: 'reiter klassenreiter', role: 'group', 'aria-label': T('Ansicht') }, reiter.map(([id, text]) => knopf(text, k.reiter === id, () => { k.reiter = id; zeichneNeu(); ziel.scrollTop = 0; })))),
      ['fertigkeiten', 'ausruestung'].includes(k.reiter) ? h('section', { id: 'build' }) : null,
      ...{ fertigkeiten: fertigkeitenteil, ausruestung: ausruestungsteil, levelplan: levelplanteil, aufstieg: aufstiegsteil }[k.reiter](kl, level).filter(Boolean),
      k.reiter === 'fertigkeiten' ? null : guides(),
    ] : [h('p', { class: 'leer' }, T('Danach siehst du passende Fertigkeiten, Ausrüstung, einen Levelplan und die Aufstiegsklassen.'))])));
  ziel.scrollTop = scroll;
  if ($('fspalte')) $('fspalte').scrollTop = listenlage;
  if ($('build')) $('build').replaceWith(build()); // erst jetzt steht fest, welcher Skill gezeigt wird
  for (const e of document.querySelectorAll('.kachel')) e.classList.toggle('an', e.dataset.id === k.offen);
  if ($('fdetail')) $('fdetail').scrollTop = detaillage;
}
