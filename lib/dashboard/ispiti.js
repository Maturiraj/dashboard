// ── lib/dashboard/ispiti.js ──────────────────────────────────────────────────
// Datumi ispita iz službenog kalendara (content/termini/matura-2027.json).
// Datum se ovdje nikad ne upisuje rukom: kad modul termini doda novi kalendar,
// mijenja se samo uvoz. Dani se računaju kao datumi u vremenskoj zoni kalendara,
// pa ponoć i ljetno računanje vremena ne pomiču „danas“.
// ─────────────────────────────────────────────────────────────────────────────
import kalendar from '@/content/termini/matura-2027.json'

const DAN_MS = 86400000

// Plan i skripte razinu nose u šifri predmeta, a kalendar u zasebnom polju.
// Obje razine istog predmeta pišu se isti dan.
const SIFRE = {
  matb: 'mat', 'mat-a': 'mat', 'mat-b': 'mat',
  eng_a: 'eng', eng_b: 'eng', 'eng-visa': 'eng', 'eng-niza': 'eng',
}

export function osnovnaSifra(id) {
  return SIFRE[id] ?? id ?? null
}

const formatDana = new Intl.DateTimeFormat('sv-SE', {
  timeZone: kalendar.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
})

/** Datum kao 'YYYY-MM-DD' po hrvatskom vremenu. Nevaljan ulaz daje null. */
export function isoDan(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = value instanceof Date ? value : new Date(value ?? NaN)
  return Number.isNaN(date.getTime()) ? null : formatDana.format(date)
}

/** Broj dana od jednog ISO datuma do drugog. */
export function danaIzmedju(od, dok) {
  return Math.round((Date.parse(dok) - Date.parse(od)) / DAN_MS)
}

/** Svi dani ispita predmeta u roku ('prvi' = ljetni, 'drugi' = jesenski), od najranijeg. */
export function dogadajiIspita(id, rok = 'prvi') {
  const sifra = osnovnaSifra(id)
  return [...new Set(
    kalendar.events
      .filter(event => event.session === rok && event.subjectId === sifra)
      .map(event => event.localDate),
  )].sort()
}

/** Prvi dan ispita predmeta u roku, ili null. */
export function danIspita(id, rok = 'prvi') {
  return dogadajiIspita(id, rok)[0] ?? null
}

/**
 * Prvi ispit ljetnog roka koji još nije prošao; uz `predmeti` samo među njima.
 * Null znači da službenog datuma nema, a ne da ispita nema.
 */
export function sljedeciLjetniIspit(danas, predmeti = null) {
  const sifre = predmeti?.length ? new Set(predmeti.map(osnovnaSifra)) : null
  const dani = kalendar.events
    .filter(event => event.session === 'prvi' && event.localDate >= danas)
    .filter(event => !sifre || sifre.has(event.subjectId))
    .map(event => event.localDate)
  return dani.length ? dani.sort()[0] : null
}

export const POCETAK_LJETNOG_ROKA = kalendar.sessions.prvi.exams[0]

/** Najbliži službeni rok ljetne mature koji još nije prošao, ili null. */
export function sljedeciRok(danas) {
  const rok = kalendar.sessions.prvi
  return [
    { naziv: 'Prijava ispita do', datum: rok.registration[1] },
    { naziv: 'Privremeni rezultati:', datum: rok.preliminaryResults },
    { naziv: 'Prigovori do', datum: rok.objectionDeadline },
    { naziv: 'Konačni rezultati:', datum: rok.finalResults },
    { naziv: 'Podjela svjedodžbi:', datum: rok.certificateDistribution },
  ].find(({ datum }) => datum >= danas) ?? null
}
