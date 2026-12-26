// ── lib/dashboard/teme.js ────────────────────────────────────────────────────
// Čitanje rezultata po temi iz sim_progress.topic_breakdown.
// Simulatori spremaju kratke šifre i dva oblika zapisa:
//   { correct, total, … }   broj pitanja (matematika, hrvatski, engleski, sociologija)
//   { earned, possible }    bodovi (kanonski predmeti)
// Matematika uz broj pitanja nosi i `earned` u bodovima. Zato se brojnik i nazivnik
// uvijek uzimaju iz istog para.
// ─────────────────────────────────────────────────────────────────────────────
import matematika from '@/content/simulator/mat/topic-canon.json'
import { TOPIC_LABELS as ENGLESKI } from '@/lib/engleski-simulator/constants'

const MATEMATIKA = Object.fromEntries(
  Object.entries(matematika)
    .filter(([kod]) => !kod.startsWith('_') && kod !== 'ostalo')
    .flatMap(([, { label, aliases }]) => aliases.map(alias => [alias, label])),
)

// Hrvatski i sociologija nazive tema drže uz cijele ispite ili u HTML-u simulatora,
// pa ih nije moguće uvesti bez tog sadržaja.
const HRVATSKI = {
  knj_analiza: 'Analiza teksta',
  knj_svjetska: 'Svjetska književnost',
  knj_suvremena: 'Suvremena književnost',
  knj_moderna: 'Moderna',
  knj_avangarda: 'Avangarda i međuratna',
  knj_versif: 'Versifikacija',
  jez_gram: 'Gramatika',
  jez_stil: 'Stilistika',
  jez_pravopis: 'Pravopis',
  jez_leks: 'Leksikologija',
  jez_sint: 'Sintaksa',
  jez_versif: 'Versifikacija',
}

const SOCIOLOGIJA_NAZIVI = {
  'sociološke_teorije': 'Sociološke teorije',
  metodologija: 'Metodologija',
  'kultura_i_društvo': 'Kultura i društvo',
  socijalizacija: 'Socijalizacija',
  stratifikacija: 'Stratifikacija',
  organizacije_i_rad: 'Organizacije i rad',
  devijacija: 'Devijacija',
  obitelj: 'Obitelj i brak',
  religija: 'Religija',
  politika_i_vlast: 'Politika i vlast',
  demografija: 'Demografija',
  urbanizacija: 'Urbanizacija',
  globalizacija: 'Globalizacija',
}
const SOCIOLOGIJA_KRATICE = {
  st: 'sociološke_teorije', sc: 'socijalizacija', or: 'organizacije_i_rad', sr: 'stratifikacija',
  kd: 'kultura_i_društvo', pv: 'politika_i_vlast', re: 'religija', ob: 'obitelj', me: 'metodologija',
  dv: 'devijacija', ur: 'urbanizacija', gl: 'globalizacija', df: 'demografija',
}
const SOCIOLOGIJA = {
  ...SOCIOLOGIJA_NAZIVI,
  ...Object.fromEntries(Object.entries(SOCIOLOGIJA_KRATICE).map(([k, puni]) => [k, SOCIOLOGIJA_NAZIVI[puni]])),
}

const NAZIVI = { mat: MATEMATIKA, hrv: HRVATSKI, eng: ENGLESKI, soc: SOCIOLOGIJA }

/** Čitljiv naziv teme ili null. Nepoznata šifra se ne prikazuje učeniku. */
export function nazivTeme(predmet, kod) {
  const nazivi = NAZIVI[predmet]
  return nazivi && Object.hasOwn(nazivi, kod) ? nazivi[kod] : null
}

function par(zapis) {
  if (!zapis || typeof zapis !== 'object') return null
  for (const [tocno, ukupno, jedinica] of [['correct', 'total', 'pitanja'], ['earned', 'possible', 'bodova']]) {
    const a = zapis[tocno]
    const b = zapis[ukupno]
    if (Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b > 0 && a <= b) return { tocno: a, ukupno: b, jedinica }
  }
  return null
}

const NAJMANJE = 4 // manji uzorak ne govori ništa o temi
const SLABO = 70   // ispod ovog postotka tema ulazi u prijedlog

/**
 * Najslabija tema predmeta iz zadanih redaka sim_progress, ili null.
 * @returns {{naziv: string, tocno: number, ukupno: number, jedinica: string, postotak: number}|null}
 */
export function najslabijaTema(predmet, redci) {
  const zbroj = new Map()
  for (const redak of redci) {
    const teme = redak?.topic_breakdown
    if (!teme || typeof teme !== 'object') continue
    for (const [kod, zapis] of Object.entries(teme)) {
      const naziv = nazivTeme(predmet, kod)
      const rezultat = par(zapis)
      if (!naziv || !rezultat) continue
      const kljuc = `${naziv}|${rezultat.jedinica}`
      const tema = zbroj.get(kljuc) ?? { naziv, tocno: 0, ukupno: 0, jedinica: rezultat.jedinica }
      tema.tocno += rezultat.tocno
      tema.ukupno += rezultat.ukupno
      zbroj.set(kljuc, tema)
    }
  }
  return [...zbroj.values()]
    .filter(tema => tema.ukupno >= NAJMANJE)
    .map(tema => ({ ...tema, postotak: Math.round((tema.tocno / tema.ukupno) * 100) }))
    .filter(tema => tema.postotak < SLABO)
    .sort((a, b) => a.postotak - b.postotak || b.ukupno - a.ukupno)[0] ?? null
}
