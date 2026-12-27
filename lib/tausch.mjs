// Vergleicht den direkten Tausch mit dem Umweg über Divine, Chaos oder Exalted.
import { BASIS } from './boerse.mjs';

export const FENSTER_STUNDEN = 3;
export const MINDESTVORTEIL = 0.03;

/** Fasst Stundenwerte zu einem mengengewichteten Kurs zusammen. */
export function fasseZusammen(punkte) {
  if (!punkte.length) return null;
  const summe = (f) => punkte.reduce((s, p) => s + p[f], 0);
  return {
    kurs: summe('gegen') / summe('menge'),
    tief: Math.min(...punkte.map((p) => p.tief)),
    hoch: Math.max(...punkte.map((p) => p.hoch)),
    gehandeltVon: summe('menge'), gehandeltNach: summe('gegen'),
  };
}

/** In wie vielen Stunden lag der Umweg mindestens 3 % vorn? Nur Stunden mit Handel auf allen Strecken. */
export function bestaendigkeit(direkt, hin, weiter) {
  const nachZeit = (l) => new Map(l.map((p) => [p.t, p.preis]));
  const [h, w] = [nachZeit(hin), nachZeit(weiter)];
  const gemeinsam = direkt.filter((p) => h.has(p.t) && w.has(p.t));
  return { vorn: gemeinsam.filter((p) => (h.get(p.t) * w.get(p.t)) / p.preis - 1 >= MINDESTVORTEIL).length, von: gemeinsam.length };
}

const verlaesslich = (b) => b.von >= 2 && b.vorn === b.von;

export function vergleiche({ menge, direkt, umwege }) {
  const wege = [];
  const baue = (ueber, beine, bestand = null) => {
    let laufend = menge;
    let knapp = false;
    for (const b of beine) {
      if (b.gehandeltVon < laufend) knapp = true; // mehr als im Zeitfenster überhaupt gehandelt wurde
      laufend *= b.kurs;
    }
    wege.push({
      ueber, bestand, ergebnis: laufend, kurs: laufend / menge, knapp,
      tief: menge * beine.reduce((s, b) => s * b.tief, 1),
      hoch: menge * beine.reduce((s, b) => s * b.hoch, 1),
      beine: beine.map((b) => ({ kurs: b.kurs, gehandelt: b.gehandeltVon })),
    });
  };
  if (direkt) baue(null, [direkt]);
  for (const u of umwege) if (u.hin && u.weiter) baue(u.ueber, [u.hin, u.weiter], u.bestand);
  wege.sort((a, b) => b.ergebnis - a.ergebnis);
  const d = wege.find((w) => w.ueber === null) ?? null;
  for (const w of wege) w.vorteil = d ? w.ergebnis / d.ergebnis - 1 : null;

  let urteil = 'keine-daten';
  let bester = null;
  if (wege.length) {
    if (!d) {
      bester = wege.find((w) => !w.knapp) ?? wege[0];
      urteil = 'nur-umweg';
    } else {
      bester = wege.find((w) => w.ueber && !w.knapp && w.vorteil >= MINDESTVORTEIL && verlaesslich(w.bestand));
      urteil = bester ? 'umweg-lohnt' : 'direkt';
      bester ??= d;
    }
  }
  return { wege, urteil, ueber: bester?.ueber ?? null, knapp: bester?.knapp ?? false };
}

export async function rechne(boerse, liga, von, nach, menge) {
  const ab = (boerse.letzteStunde() ?? 0) - (FENSTER_STUNDEN - 1) * 3600;
  const markt = async (a, b) => (await boerse.reihe(liga, a, b)).filter((p) => p.t >= ab);
  const zwischen = Object.entries(BASIS).filter(([, id]) => id !== von && id !== nach);
  const [direkt, ...strecken] = await Promise.all([
    markt(von, nach),
    ...zwischen.map(async ([ueber, id]) => {
      const [hin, weiter] = await Promise.all([markt(von, id), markt(id, nach)]);
      return { ueber, hin, weiter };
    }),
  ]);
  const umwege = strecken.map(({ ueber, hin, weiter }) => ({
    ueber, hin: fasseZusammen(hin), weiter: fasseZusammen(weiter), bestand: bestaendigkeit(direkt, hin, weiter),
  }));
  return { ...vergleiche({ menge, direkt: fasseZusammen(direkt), umwege }), stunden: FENSTER_STUNDEN };
}
