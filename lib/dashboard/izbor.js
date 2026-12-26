// ── lib/dashboard/izbor.js ───────────────────────────────────────────────────
// Predmeti koje učenik polaže. Izbor nastaje pri izradi plana i u checklisti.
// Aktivni plan ima prednost; bez njega vrijedi checklist_config.subjects, gdje uz
// šifre predmeta mogu stajati i oznake razine poput „mat:A“.
// ─────────────────────────────────────────────────────────────────────────────
import { DISCERE_SUBJECTS } from '@/lib/discere/subject-registry'
import { osnovnaSifra } from './ispiti'

const NAZIVI = new Map(DISCERE_SUBJECTS.map(predmet => [predmet.id, predmet.name]))
const niz = value => (Array.isArray(value) ? value.filter(Boolean) : [])

const RAZINA_IZ_SIFRE = { mat: 'A', matb: 'B', eng_a: 'A', eng_b: 'B' }

/** @returns {{id: string, naziv: string, razina: string|null}[]} prazan niz znači da učenik još nije birao */
export function odabraniPredmeti({ plan = null, zapis = null } = {}) {
  const izPlana = new Map()
  for (const predmet of niz(plan?.subjects)) {
    const id = osnovnaSifra(predmet.id)
    if (NAZIVI.has(id)) izPlana.set(id, predmet.razina ?? RAZINA_IZ_SIFRE[predmet.id] ?? null)
  }
  const oznake = niz(zapis)
  const izZapisa = new Map(oznake.filter(o => NAZIVI.has(o)).map(id => [
    id, oznake.find(o => typeof o === 'string' && o.startsWith(`${id}:`))?.slice(id.length + 1) ?? null,
  ]))
  // Sam „hrv“ je zadana vrijednost baze, a ne učenikov izbor.
  const birano = [...izZapisa.keys()].some(id => id !== 'hrv')
  const izbor = izPlana.size ? izPlana : birano ? izZapisa : new Map()
  return [...izbor].map(([id, razina]) => ({ id, naziv: NAZIVI.get(id), razina }))
}

/** Pripada li podatak s ovom šifrom predmeta izboru; bez izbora prolazi sve. */
export function uIzboru(izbor, sifra) {
  return !izbor.length || izbor.some(({ id }) => id === osnovnaSifra(sifra))
}

/** Tjedni plana samo za odabrane predmete; zajednička ponavljanja ostaju. */
export function tjedniIzbora(izbor, tjedni) {
  if (!izbor.length) return tjedni
  return tjedni.filter(({ subject_id, subject_name }) => {
    if (NAZIVI.has(osnovnaSifra(subject_id))) return uIzboru(izbor, subject_id)
    const naziv = String(subject_name ?? '')
    return naziv === 'Svi predmeti' || izbor.some(p => naziv.startsWith(p.naziv))
  })
}
