// ── lib/dashboard/ponovi.js ──────────────────────────────────────────────────
// „Danas ponovi“: zadaci kojima je zadnji ishod netočan, od dana nakon pokušaja.
// Izvor je sim_progress.question_results, { oznaka: true | false | null }. Null je
// zadatak koji ocjenjuje čovjek i ne mijenja raniji ishod.
// ─────────────────────────────────────────────────────────────────────────────
import { DISCERE_SUBJECTS } from '@/lib/discere/subject-registry'
import { uIzboru } from './izbor'
import { isoDan, osnovnaSifra } from './ispiti'

const NAJVISE_PREDMETA = 3
const NAJVISE_ISPITA = 2
const NAJVISE_ZADATAKA = 6
const PREDMETI = new Map(DISCERE_SUBJECTS.filter(p => p.status === 'active').map(p => [p.id, p]))

/** 'q12' → '12'; oznaka koja učeniku ništa ne znači daje null. */
function brojZadatka(oznaka) {
  return /^q?(\d{1,3}(?:[.,]\d{1,2})?)$/.exec(oznaka)?.[1] ?? null
}

/**
 * @param {{pokusaji?: object[], izbor?: {id: string}[], sada?: Date|string}} ulaz
 * @returns {{predmet: string, naziv: string, href: string, broj: number,
 *   ispiti: {naziv: string, zadaci: string[], jos: number}[]}[]}
 */
export function sastaviPonovi({ pokusaji, izbor = [], sada = new Date() } = {}) {
  const danas = isoDan(sada)
  const redci = (Array.isArray(pokusaji) ? pokusaji : [])
    .filter(p => p?.question_results && typeof p.question_results === 'object' && isoDan(p.created_at)
      && PREDMETI.has(osnovnaSifra(p.subject)) && uIzboru(izbor, p.subject))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))

  const predmeti = new Map()
  for (const redak of redci) {
    const id = osnovnaSifra(redak.subject)
    if (!predmeti.has(id)) predmeti.set(id, new Map())
    const ispiti = predmeti.get(id)
    const ispit = ispiti.get(redak.exam_key) ?? { greske: new Map() }
    ispit.naziv = redak.exam_label || ispit.naziv || 'Vježba'
    ispit.vrijeme = Date.parse(redak.created_at)
    ispiti.set(redak.exam_key, ispit)
    for (const [oznaka, tocno] of Object.entries(redak.question_results)) {
      if (tocno === true) ispit.greske.delete(oznaka)
      else if (tocno === false) ispit.greske.set(oznaka, isoDan(redak.created_at))
    }
  }

  return [...predmeti].map(([id, ispiti]) => {
    const zaDanas = [...ispiti.values()]
      .map(ispit => ({ ...ispit, oznake: [...ispit.greske].filter(([, dan]) => dan < danas).map(([oznaka]) => oznaka) }))
      .filter(ispit => ispit.oznake.length)
      .sort((a, b) => b.vrijeme - a.vrijeme)
    return {
      predmet: id, naziv: PREDMETI.get(id).name, href: PREDMETI.get(id).route,
      broj: zaDanas.reduce((zbroj, ispit) => zbroj + ispit.oznake.length, 0),
      ispiti: zaDanas.slice(0, NAJVISE_ISPITA).map(({ naziv, oznake }) => {
        const zadaci = oznake.map(brojZadatka).filter(Boolean)
          .sort((a, b) => parseFloat(a.replace(',', '.')) - parseFloat(b.replace(',', '.'))).slice(0, NAJVISE_ZADATAKA)
        return { naziv, zadaci, jos: oznake.length - zadaci.length }
      }),
    }
  }).filter(p => p.broj).sort((a, b) => b.broj - a.broj).slice(0, NAJVISE_PREDMETA)
}

/** „1 zadatak“, „3 zadatka“, „12 zadataka“ */
export function brojZadataka(n) {
  const jedinice = n % 10
  const teen = n % 100 >= 11 && n % 100 <= 14
  return `${n} ${jedinice === 1 && !teen ? 'zadatak' : jedinice >= 2 && jedinice <= 4 && !teen ? 'zadatka' : 'zadataka'}`
}
