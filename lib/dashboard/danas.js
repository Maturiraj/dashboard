// ── lib/dashboard/danas.js ───────────────────────────────────────────────────
// „Što danas učiti i zašto“: čista funkcija, bez mreže i bez modela.
// Svaki razlog navodi samo podatak koji postoji: rezultat, plan ili službeni
// datum ispita. Kad podatka nema, rečenica se izostavlja.
//
// Prednost = slabost (0–100) + hitnost (0–100, raste zadnjih 100 dana pred ispit).
// ─────────────────────────────────────────────────────────────────────────────
import { DISCERE_SUBJECTS } from '@/lib/discere/subject-registry'
import { danIspita, danaIzmedju, dogadajiIspita, isoDan, osnovnaSifra } from './ispiti'
import { odabraniPredmeti, uIzboru } from './izbor'
import { najslabijaTema } from './teme'

const NAJVISE = 3
const ZADNJIH_POKUSAJA = 3
const DOBAR_REZULTAT = 75
const SVJEZE_DANA = 14
const NEPOZNATA_SLABOST = 50

const PREDMETI = new Map(DISCERE_SUBJECTS.map(predmet => [predmet.id, predmet]))

const formatDatuma = new Intl.DateTimeFormat('hr-HR', { timeZone: 'UTC', day: 'numeric', month: 'long' })

/** '2027-06-24' → '24. lipnja' */
export function datumRijecima(iso) {
  return formatDatuma.format(new Date(`${iso}T12:00:00Z`))
}

export function brojDana(n) {
  return `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'dan' : 'dana'}`
}

const niz = value => (Array.isArray(value) ? value.filter(Boolean) : [])
const postotak = value => (Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value) : null)

/**
 * Sljedeći ispit predmeta nakon današnjeg dana.
 * Jesenski rok vrijedi samo za učenika koji je predmet vježbao ili planirao i
 * nakon ljetnog ispita; ostalima je predmet završen.
 * @returns {{prosao: boolean, datum: string|null, dana: number|null}}
 */
function ispitPredmeta(id, danas, zadnjaAktivnost) {
  const nakonDanas = rok => dogadajiIspita(id, rok).find(dan => dan > danas) ?? null
  const nadeno = datum => ({ prosao: false, datum, dana: danaIzmedju(danas, datum) })
  const nepoznato = { prosao: false, datum: null, dana: null }

  const ljeto = dogadajiIspita(id, 'prvi').at(-1)
  if (!ljeto) return nepoznato
  const ljetni = nakonDanas('prvi')
  if (ljetni) return nadeno(ljetni)
  if (!zadnjaAktivnost || zadnjaAktivnost <= ljeto) return { ...nepoznato, prosao: true }
  const jesenski = nakonDanas('drugi')
  if (jesenski) return nadeno(jesenski)
  const jesen = dogadajiIspita(id, 'drugi').at(-1)
  return { ...nepoznato, prosao: Boolean(jesen) && zadnjaAktivnost <= jesen }
}

function recenicaIspita(ispit) {
  if (!ispit?.datum) return ''
  if (ispit.dana === 1) return 'Ispit je sutra.'
  return `Ispit je ${datumRijecima(ispit.datum)}, za ${brojDana(ispit.dana)}.`
}

const razlog = (...recenice) => recenice.filter(Boolean).join(' ')
const hitnost = ispit => (ispit?.dana == null ? 0 : Math.max(0, 100 - ispit.dana))
const skripta = id => (id === 'hrv' ? '/skripte/hrv' : `/skripte?sub=${id}`)

function predmetTjedna(tjedan, planPredmeti) {
  const izravno = osnovnaSifra(tjedan.subject_id)
  if (PREDMETI.has(izravno)) return izravno
  // Stariji PRO planovi u subject_id nose naziv s dodatkom, npr. „Fizika + korekcija“.
  const naziv = String(tjedan.subject_name ?? tjedan.subject_id ?? '')
  const pogodak = planPredmeti.find(predmet => predmet.name && naziv.startsWith(predmet.name))
  return pogodak ? osnovnaSifra(pogodak.id) : null
}

/**
 * @param {object} ulaz
 * @param {Date|string} [ulaz.sada]
 * @param {object|null} [ulaz.plan]        redak study_plans
 * @param {object[]} [ulaz.tjedni]         redci plan_weeks
 * @param {object[]} [ulaz.pokusaji]       redci sim_progress
 * @param {object[]} [ulaz.poglavlja]      redci chapter_progress
 * @param {string[]|null} [ulaz.zapisIzbora] checklist_config.subjects
 * @param {boolean} [ulaz.razradaTema]     smije li učenik vidjeti rezultat po temi
 * @returns {{stanje: 'novi'|'zadaci'|'odradeno'|'ispiti_prosli',
 *   zadaci: {id: string, vrsta: string, predmet: string|null, naslov: string, razlog: string, href: string, akcija: string}[],
 *   temaUzStandard: string|null,
 *   sljedeciIspit: {predmet: string, naziv: string, datum: string, dana: number}|null}}
 */
export function sastaviDanas({ sada = new Date(), plan = null, tjedni, pokusaji, poglavlja, zapisIzbora = null, razradaTema = false } = {}) {
  const danas = isoDan(sada) ?? isoDan(new Date())
  const planPredmeti = niz(plan?.subjects)
  const izbor = odabraniPredmeti({ plan, zapis: zapisIzbora })
  const tjedniPlana = plan
    ? [...niz(tjedni)].sort((a, b) => (a.week_num ?? Infinity) - (b.week_num ?? Infinity))
    : []

  const pokusajiPo = new Map()
  for (const redak of niz(pokusaji)) {
    const id = osnovnaSifra(redak.subject)
    const dan = isoDan(redak.created_at)
    if (!PREDMETI.has(id) || !dan || !uIzboru(izbor, id)) continue
    if (!pokusajiPo.has(id)) pokusajiPo.set(id, [])
    pokusajiPo.get(id).push({ ...redak, dan })
  }
  for (const redci of pokusajiPo.values()) redci.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))

  const uPlanu = new Set(
    [...planPredmeti.map(predmet => osnovnaSifra(predmet.id)), ...tjedniPlana.map(t => predmetTjedna(t, planPredmeti))]
      .filter(id => PREDMETI.has(id)),
  )
  const poglavljaPoznata = niz(poglavlja).filter(p => PREDMETI.has(osnovnaSifra(p.subject)) && uIzboru(izbor, p.subject))
  const poglavljaPo = new Map()
  for (const p of poglavljaPoznata) {
    const id = osnovnaSifra(p.subject)
    const dan = isoDan(p.updated_at)
    if (dan && dan > (poglavljaPo.get(id) ?? '')) poglavljaPo.set(id, dan)
  }

  const svi = izbor.length ? izbor.map(({ id }) => id) : [...new Set([...uPlanu, ...pokusajiPo.keys(), ...poglavljaPoznata.map(p => osnovnaSifra(p.subject))])]
  if (!svi.length && !plan) return novi(danas)

  const planDan = plan ? isoDan(plan.created_at) : null
  const ispiti = new Map(svi.map(id => {
    const aktivnost = [pokusajiPo.get(id)?.[0]?.dan, poglavljaPo.get(id), uPlanu.has(id) ? planDan : null]
      .filter(Boolean).sort().at(-1) ?? null
    return [id, ispitPredmeta(id, danas, aktivnost)]
  }))
  const aktivni = svi.filter(id => !ispiti.get(id).prosao)
  if (svi.length && !aktivni.length) return { stanje: 'ispiti_prosli', zadaci: [], temaUzStandard: null, sljedeciIspit: null }

  const slabostPredmeta = id => {
    const pct = postotak(pokusajiPo.get(id)?.[0]?.pct)
    return pct == null ? NEPOZNATA_SLABOST : 100 - pct
  }

  const slabaTema = id => (PREDMETI.get(id).status === 'active'
    ? najslabijaTema(id, (pokusajiPo.get(id) ?? []).slice(0, ZADNJIH_POKUSAJA)) : null)

  const kandidati = aktivni.map(id => {
    const predmet = PREDMETI.get(id)
    const ispit = ispiti.get(id)
    const redci = pokusajiPo.get(id) ?? []
    const osnova = { predmet: id, boja: predmet.color }

    const tema = razradaTema ? slabaTema(id) : null
    if (tema) return {
      ...osnova, id: `tema-${id}`, vrsta: 'tema', href: predmet.route, akcija: 'Vježbaj',
      naslov: `${predmet.name}: ${tema.naziv}`,
      razlog: razlog(`Najslabija tema u zadnjim ispitima: ${tema.tocno} od ${tema.ukupno} ${tema.jedinica}.`, recenicaIspita(ispit)),
      prednost: 100 - tema.postotak + hitnost(ispit),
    }

    if (predmet.status !== 'active') return {
      ...osnova, id: `skripta-${id}`, vrsta: 'skripta', href: skripta(id), akcija: 'Otvori skriptu',
      naslov: `${predmet.name}: ponovi gradivo`,
      razlog: razlog(ispit.datum ? '' : 'Predmet je u tvojem planu.', recenicaIspita(ispit)),
      prednost: NEPOZNATA_SLABOST + hitnost(ispit),
    }

    const zadnji = redci[0]
    const pct = postotak(zadnji?.pct)
    const starost = zadnji ? danaIzmedju(zadnji.dan, danas) : null
    if (pct != null && pct >= DOBAR_REZULTAT && starost <= SVJEZE_DANA) return null
    return {
      ...osnova, id: `ispit-${id}`, vrsta: 'ispit', href: predmet.route, akcija: 'Riješi ispit',
      naslov: `${predmet.name}: riješi ispit`,
      razlog: razlog(
        pct == null ? 'Iz ovog predmeta još nema rezultata.'
          : `Zadnji rezultat je ${pct} %${starost > SVJEZE_DANA ? `, prije ${brojDana(starost)}` : ''}.`,
        recenicaIspita(ispit),
      ),
      prednost: slabostPredmeta(id) + hitnost(ispit),
    }
  }).filter(Boolean)

  const poglavlje = poglavljaPoznata
    .filter(p => p.progress_pct > 0 && p.progress_pct < 100 && ispiti.get(osnovnaSifra(p.subject))?.prosao === false)
    .sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')))[0]
  if (poglavlje) {
    const id = osnovnaSifra(poglavlje.subject)
    kandidati.push({
      id: `poglavlje-${id}`, vrsta: 'poglavlje', predmet: id, boja: PREDMETI.get(id).color,
      href: skripta(id), akcija: 'Nastavi skriptu', naslov: `${PREDMETI.get(id).name}: nastavi skriptu`,
      razlog: razlog(`Zadnje otvoreno poglavlje je na ${Math.round(poglavlje.progress_pct)} %.`, recenicaIspita(ispiti.get(id))),
      prednost: 30 + hitnost(ispiti.get(id)),
    })
  }

  // Učenikov vlastiti plan uvijek ulazi među tri zadatka; redoslijed određuje prednost.
  const izPlana = zadatakPlana(tjedniPlana, planPredmeti, ispiti, slabostPredmeta)
  const odabrani = izPlana ? [izPlana] : []
  const dana = kandidat => ispiti.get(kandidat.predmet)?.dana ?? Infinity
  const poredak = [...kandidati].sort((a, b) => b.prednost - a.prednost || (dana(a) < dana(b) ? -1 : dana(a) > dana(b) ? 1 : 0))
  const zauzeti = new Set()
  for (const kandidat of poredak) {
    if (odabrani.length >= NAJVISE) break
    if (zauzeti.has(kandidat.predmet)) continue
    // Plan već pokriva gradivo tog predmeta, pa skripta ustupa mjesto drugom predmetu.
    if (kandidat.predmet === izPlana?.predmet && ['skripta', 'poglavlje'].includes(kandidat.vrsta)) continue
    zauzeti.add(kandidat.predmet)
    odabrani.push(kandidat)
  }
  for (const kandidat of poredak) {
    if (odabrani.length >= NAJVISE) break
    if (!odabrani.includes(kandidat)) odabrani.push(kandidat)
  }
  odabrani.sort((a, b) => b.prednost - a.prednost)
  if (!plan && odabrani.length < NAJVISE) odabrani.push(slozPlan())

  const najblizi = aktivni.filter(id => ispiti.get(id).datum)
    .sort((a, b) => ispiti.get(a).dana - ispiti.get(b).dana)[0]
  return {
    stanje: odabrani.length ? 'zadaci' : 'odradeno',
    zadaci: odabrani.map(javno),
    // Naziv predmeta u kojem slaba tema postoji, ali je učenik ne vidi. Sama tema se ne odaje.
    temaUzStandard: razradaTema ? null
      : PREDMETI.get(odabrani.find(z => z.vrsta === 'ispit' && slabaTema(z.predmet))?.predmet)?.name ?? null,
    sljedeciIspit: najblizi
      ? { predmet: najblizi, naziv: PREDMETI.get(najblizi).name, datum: ispiti.get(najblizi).datum, dana: ispiti.get(najblizi).dana }
      : null,
  }
}

// Tjedan plana može nositi više tema odvojenih s „ · “; za danas je dovoljna prva.
function kratkaTema(topic) {
  const [prva, ...ostale] = String(topic ?? '').split(' · ')
  return ostale.length ? `${prva} (i još ${ostale.length})` : prva
}

function zadatakPlana(tjedni, planPredmeti, ispiti, slabostPredmeta) {
  for (const tjedan of tjedni) {
    if (tjedan.completed) continue
    const id = predmetTjedna(tjedan, planPredmeti)
    const ispit = id ? ispiti.get(id) : null
    if (ispit?.prosao) continue
    const naziv = tjedan.subject_name || PREDMETI.get(id)?.name
    if (!naziv && !tjedan.topic) continue
    return {
      id: 'plan', vrsta: 'plan', predmet: id, boja: PREDMETI.get(id)?.color ?? null,
      href: '/plan-ucenja/dashboard', akcija: 'Otvori plan',
      naslov: [naziv, kratkaTema(tjedan.topic)].filter(Boolean).join(': '),
      razlog: razlog(
        tjedan.week_num ? `Prvi neoznačeni tjedan plana (${tjedan.week_num}. od ${tjedni.length}).` : 'Prvi neoznačeni tjedan plana.',
        recenicaIspita(ispit),
      ),
      prednost: (id ? slabostPredmeta(id) : NEPOZNATA_SLABOST) + hitnost(ispit),
    }
  }
  return null
}

function slozPlan() {
  return {
    id: 'slozi-plan', vrsta: 'slozi_plan', predmet: null, boja: null, href: '/plan-ucenja', akcija: 'Složi plan',
    naslov: 'Složi plan učenja', razlog: 'Još nemaš plan. Odaberi predmete i tempo, a raspored ide do ispita.', prednost: 0,
  }
}

function novi(danas) {
  const datum = danIspita('hrv')
  const ispit = datum && datum > danas ? { datum, dana: danaIzmedju(danas, datum) } : null
  const hrvatski = PREDMETI.get('hrv')
  return {
    stanje: 'novi',
    zadaci: [
      {
        id: 'ispit-hrv', vrsta: 'ispit', predmet: 'hrv', boja: hrvatski.color, href: hrvatski.route, akcija: 'Riješi ispit',
        naslov: `${hrvatski.name}: riješi prvi ispit`,
        razlog: razlog('Hrvatski je obvezan, a prvi rezultat pokazuje odakle krenuti.', recenicaIspita(ispit)),
      },
      slozPlan(),
    ].map(javno),
    temaUzStandard: null,
    sljedeciIspit: null,
  }
}

function javno(zadatak) {
  const kopija = { ...zadatak }
  delete kopija.prednost
  return kopija
}
