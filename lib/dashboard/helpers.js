// ── lib/dashboard/helpers.js ─────────────────────────────────────────────────
// Zajednički helperi za dashboard hub (/dashboard) i plan dashboard
// (/plan-ucenja/dashboard). Izdvojeno da se izbjegne drift između dvije stranice.
// ─────────────────────────────────────────────────────────────────────────────

import { isoDan, sljedeciLjetniIspit, POCETAK_LJETNOG_ROKA } from './ispiti'

// Datum sljedećeg ljetnog roka iz službenog kalendara. Uz `subjects` (šifre
// predmeta) vraća prvi ispit među tim predmetima. Kad kalendar za sljedeću godinu
// još nije objavljen, vraća isti dan iduće godine da odbrojavanje ne stane; to je
// procjena, ne službeni datum.
export function getNextMaturaDate(now = new Date(), subjects = null) {
  const danas = isoDan(now)
  const sluzbeni = sljedeciLjetniIspit(danas, subjects)
  if (sluzbeni) return lokalnaPonoc(sluzbeni)
  const [godina, mjesec, dan] = POCETAK_LJETNOG_ROKA.split('-').map(Number)
  const procjena = new Date(Math.max(godina + 1, now.getFullYear()), mjesec - 1, dan)
  if (now > procjena) procjena.setFullYear(procjena.getFullYear() + 1)
  return procjena
}

function lokalnaPonoc(iso) {
  const [godina, mjesec, dan] = iso.split('-').map(Number)
  return new Date(godina, mjesec - 1, dan)
}

// Centralna referenca za odbrojavanje (izračunata pri učitavanju).
export const MATURA_DATE = getNextMaturaDate()

// Pozdrav ovisno o dobu dana.
export function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Dobro jutro'
  if (h < 18) return 'Dobar dan'
  return 'Dobra večer'
}

// Broj dana do zadanog datuma (min 0).
export function daysUntil(date) {
  return Math.max(0, Math.ceil((date - new Date()) / (1000 * 60 * 60 * 24)))
}

// Boja progres-bara prema postotku.
export function progressColor(pct) {
  if (pct >= 80) return 'var(--green)'
  if (pct >= 50) return 'var(--blue)'
  if (pct >= 25) return 'var(--gold)'
  return '#f87171'
}

// Zajednička "staklena" površina kartice.
export const card = {
  background: 'linear-gradient(160deg, rgba(255,255,255,.038), rgba(255,255,255,.012))',
  border: '1px solid rgba(255,255,255,.08)',
  borderRadius: 24,
  boxShadow: '0 16px 48px rgba(0,0,0,.22)',
  backdropFilter: 'blur(20px)',
}
