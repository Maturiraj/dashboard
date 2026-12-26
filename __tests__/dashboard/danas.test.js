import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sastaviDanas } from '@/lib/dashboard/danas'
import { odabraniPredmeti, tjedniIzbora } from '@/lib/dashboard/izbor'
import { danIspita, isoDan, sljedeciRok } from '@/lib/dashboard/ispiti'
import { getNextMaturaDate } from '@/lib/dashboard/helpers'
import { najslabijaTema, nazivTeme } from '@/lib/dashboard/teme'
import { DISCERE_SUBJECTS } from '@/lib/discere/subject-registry'
import { SKRIPTE } from '@/app/skripte/data'

const SADA = new Date('2027-05-20T10:00:00Z')
const pokusaj = (subject, pct, created_at = '2027-05-18T10:00:00Z', topic_breakdown = {}) =>
  ({ subject, pct, created_at, topic_breakdown })
const plan = (...subjects) => ({ id: 'p', created_at: '2027-04-01T10:00:00Z', subjects })
const MAT = { id: 'mat', name: 'Matematika A (viša)' }
const KEM = { id: 'kem', name: 'Kemija' }
const tjedan = (week_num, subject, completed = false, topic = 'Tema') =>
  ({ week_num, subject_id: subject.id, subject_name: subject.name, topic, completed })

describe('sastaviDanas', () => {
  it('novi korisnik dobiva prvi ispit i plan, bez izmišljenog rezultata', () => {
    const r = sastaviDanas({ sada: SADA })
    expect(r.stanje).toBe('novi')
    expect(r.zadaci.map(z => z.vrsta)).toEqual(['ispit', 'slozi_plan'])
    expect(r.zadaci[0].razlog).toContain('Ispit je 16. lipnja, za 27 dana.')
    expect(r.zadaci[0].razlog).not.toContain('%')
  })

  it('bez plana radi iz rezultata, slabiji predmet je prvi', () => {
    const r = sastaviDanas({ sada: SADA, pokusaji: [pokusaj('soc', 72), pokusaj('hrv', 41)] })
    expect(r.zadaci.map(z => z.predmet)).toEqual(['hrv', 'soc', null])
    expect(r.zadaci[0].razlog).toBe('Zadnji rezultat je 41 %. Ispit je 16. lipnja, za 27 dana.')
    expect(r.sljedeciIspit).toMatchObject({ predmet: 'soc', datum: danIspita('soc') })
  })

  it('skori ispit ima prednost pred slabijim, ali dalekim', () => {
    const r = sastaviDanas({ sada: new Date('2027-06-02T10:00:00Z'), pokusaji: [pokusaj('mat', 50), pokusaj('soc', 60)] })
    expect(r.zadaci[0].predmet).toBe('soc')
  })

  it('najslabiju temu navodi samo kad je razrada dopuštena', () => {
    const pokusaji = [pokusaj('mat', 55, undefined, {
      geom: { correct: 1, total: 6, points: 8, earned: 2 }, geo: { correct: 1, total: 2, points: 2, earned: 1 },
      al: { correct: 8, total: 10, points: 10, earned: 8 },
    })]
    const [tema] = sastaviDanas({ sada: SADA, pokusaji, razradaTema: true }).zadaci
    expect(tema).toMatchObject({ vrsta: 'tema', naslov: 'Matematika: Geometrija' })
    expect(tema.razlog).toContain('2 od 8 pitanja')
    const besplatno = sastaviDanas({ sada: SADA, pokusaji })
    expect(besplatno.temaUzStandard).toBe('Matematika')
    expect(JSON.stringify(besplatno)).not.toContain('Geometrija')
    expect(sastaviDanas({ sada: SADA, pokusaji: [pokusaj('mat', 55)] }).temaUzStandard).toBeNull()
    const [bez] = besplatno.zadaci
    expect(bez.vrsta).toBe('ispit')
    expect(bez.razlog).not.toContain('pitanja')
  })

  it('prvi neoznačeni tjedan plana uvijek je među zadacima', () => {
    const r = sastaviDanas({
      sada: SADA, plan: plan(MAT, KEM), tjedni: [tjedan(2, KEM, false, 'Kiseline'), tjedan(1, MAT, true)],
      pokusaji: [pokusaj('mat', 20), pokusaj('hrv', 20), pokusaj('soc', 20), pokusaj('eng', 20)],
    })
    expect(r.zadaci).toHaveLength(3)
    expect(r.zadaci.find(z => z.vrsta === 'plan')).toMatchObject({ naslov: 'Kemija: Kiseline', href: '/plan-ucenja/dashboard' })
  })

  it('uz tjedan plana daje drugi predmet umjesto iste skripte', () => {
    const hrv = { id: 'hrv', name: 'Hrvatski jezik' }
    const r = sastaviDanas({ sada: new Date('2026-12-26T10:00:00Z'), plan: plan(KEM, hrv, MAT), tjedni: [tjedan(1, KEM)] })
    expect(r.zadaci.map(z => z.vrsta).sort()).toEqual(['ispit', 'ispit', 'plan'])
  })

  it('sve odrađeno i dobri svježi rezultati ne stvaraju zadatak', () => {
    expect(sastaviDanas({ sada: SADA, plan: plan(MAT), tjedni: [tjedan(1, MAT, true)], pokusaji: [pokusaj('mat', 88)] }))
      .toMatchObject({ stanje: 'odradeno', zadaci: [], sljedeciIspit: { predmet: 'mat' } })
  })

  it('predmet s prošlim ispitom ispada, a nakon svih ispita nema zadataka', () => {
    const ulaz = { plan: plan(MAT, KEM), tjedni: [tjedan(1, KEM), tjedan(2, MAT)] }
    const usred = sastaviDanas({ ...ulaz, sada: new Date('2027-06-10T10:00:00Z') })
    expect(usred.zadaci.length).toBeGreaterThan(0)
    expect(usred.zadaci.every(z => z.predmet === 'mat')).toBe(true)
    expect(sastaviDanas({ ...ulaz, sada: new Date('2027-07-01T10:00:00Z') })).toMatchObject({ stanje: 'ispiti_prosli', zadaci: [] })
  })

  it('jesenski rok vrijedi za učenika koji vježba i nakon ljetnog ispita', () => {
    const r = sastaviDanas({ sada: new Date('2027-07-20T10:00:00Z'), pokusaji: [pokusaj('mat', 30, '2027-07-15T10:00:00Z')] })
    expect(r.sljedeciIspit.datum).toBe(danIspita('mat', 'drugi'))
  })

  it('nakon prvog dana hrvatskog ostaje esej', () => {
    const r = sastaviDanas({ sada: new Date('2027-06-16T15:00:00Z'), pokusaji: [pokusaj('hrv', 50)] })
    expect(r.sljedeciIspit).toMatchObject({ datum: '2027-06-17', dana: 1 })
  })

  it('podnosi nepotpune podatke', () => {
    const r = sastaviDanas({
      sada: SADA, plan: { subjects: null, created_at: null },
      tjedni: [null, {}, { week_num: 1, subject_id: 'Svi predmeti', subject_name: 'Svi predmeti', topic: null }],
      pokusaji: [null, {}, { subject: 'xyz', pct: 10, created_at: 'x' }, pokusaj('mat', null, undefined, null), pokusaj('soc', 50, undefined, { st: 'x', nepoznato: { correct: 0, total: 9 } })],
      poglavlja: [null, { subject: 'mat-a', progress_pct: 40, updated_at: null }], razradaTema: true,
    })
    expect(r.zadaci).toHaveLength(3)
    for (const z of r.zadaci) {
      expect(z.naslov + z.razlog).not.toMatch(/undefined|null|NaN|nepoznato/)
      expect(z.razlog).not.toBe('')
    }
  })

  it('PRO tjedan s nazivom umjesto šifre pripada predmetu iz plana', () => {
    const stari = { week_num: 4, subject_id: 'Kemija + korekcija', subject_name: 'Kemija + korekcija', topic: 'Soli' }
    expect(sastaviDanas({ sada: SADA, plan: plan(KEM), tjedni: [stari] }).zadaci.find(z => z.vrsta === 'plan').predmet).toBe('kem')
  })
})

it('svaka poveznica vodi na postojeću stranicu', () => {
  const pokusaji = DISCERE_SUBJECTS.map(s => pokusaj(s.id, 10))
  const hrefovi = new Set(pokusaji.flatMap(p => sastaviDanas({ sada: SADA, pokusaji: [p], poglavlja: [{ subject: p.subject, progress_pct: 5 }] }).zadaci.map(z => z.href)))
  expect(hrefovi.size).toBeGreaterThan(20)
  for (const href of [...hrefovi, '/plan-ucenja/dashboard', '/checklist', '/termini', '/discere']) {
    const [putanja, upit] = href.split('?')
    expect(['js', 'jsx'].some(ext => existsSync(`app${putanja}/page.${ext}`)), href).toBe(true)
    if (upit) expect(SKRIPTE.some(s => s.id === upit.replace('sub=', '')), href).toBe(true)
  }
})

describe('teme', () => {
  it('ne miješa bodove i broj pitanja', () => {
    expect(najslabijaTema('mat', [{ topic_breakdown: { al: { correct: 2, total: 5, points: 12, earned: 6 } } }]))
      .toMatchObject({ tocno: 2, ukupno: 5, jedinica: 'pitanja', postotak: 40 })
    expect(najslabijaTema('mat', [{ topic_breakdown: { al: { earned: 3, possible: 10 } } }])).toMatchObject({ jedinica: 'bodova', postotak: 30 })
  })

  it('premali uzorak ne proglašava slabom temom', () => {
    expect(najslabijaTema('soc', [{ topic_breakdown: { st: { correct: 0, total: 3 } } }])).toBeNull()
  })

  it('nazivi hrvatskih tema odgovaraju simulatoru', () => {
    const izvor = readFileSync('app/discere/hrvatski/simulator/data/exams/index.js', 'utf8')
    for (const kod of ['knj_analiza', 'knj_avangarda', 'jez_gram', 'jez_stil', 'jez_pravopis', 'jez_leks', 'jez_sint']) {
      expect(izvor).toContain(`${kod}:"${nazivTeme('hrv', kod)}"`)
    }
  })
})

describe('službeni datumi', () => {
  it('matura je prvi dan ljetnog roka, a uz predmete njihov prvi ispit', () => {
    expect(isoDan(getNextMaturaDate(new Date('2026-12-26T10:00:00Z')))).toBe('2027-06-01')
    expect(isoDan(getNextMaturaDate(new Date('2026-12-26T10:00:00Z'), ['matb', 'eng_a']))).toBe(danIspita('eng'))
  })

  it('nakon zadnjeg poznatog roka odbrojavanje prelazi na iduću godinu', () => {
    const sada = new Date('2027-07-01T10:00:00Z')
    expect(getNextMaturaDate(sada).getFullYear()).toBe(2028)
    expect(getNextMaturaDate(new Date('2028-06-02T10:00:00Z')).getFullYear()).toBe(2029)
  })

  it('dan se računa po hrvatskom vremenu', () => {
    expect(isoDan(new Date('2027-06-15T22:30:00Z'))).toBe('2027-06-16')
  })

  it('rok prijave nestaje nakon zadnjeg dana', () => {
    expect(sljedeciRok('2027-02-15').datum).toBe('2027-02-15')
    expect(sljedeciRok('2027-02-16').naziv).toBe('Privremeni rezultati:')
    expect(sljedeciRok('2028-01-01')).toBeNull()
  })
})

describe('samo predmeti koje učenik polaže', () => {
  it('bez plana i rezultata zadaci dolaze iz izbora', () => {
    const r = sastaviDanas({ sada: SADA, zapisIzbora: ['hrv', 'mat', 'mat:B', 'kem'] })
    expect(r.zadaci.map(z => z.predmet).sort()).toEqual(['hrv', 'kem', 'mat'])
    expect(r.sljedeciIspit.predmet).toBe('kem')
  })

  it('rezultat iz predmeta koji učenik ne polaže ne stvara zadatak', () => {
    const r = sastaviDanas({ sada: SADA, zapisIzbora: ['hrv', 'mat'], pokusaji: [pokusaj('soc', 5), pokusaj('mat', 60)] })
    expect(r.zadaci.some(z => z.predmet === 'soc')).toBe(false)
  })

  it('aktivni plan ima prednost pred izborom iz checkliste', () => {
    const r = sastaviDanas({ sada: SADA, plan: plan(MAT), tjedni: [], zapisIzbora: ['hrv', 'kem'] })
    expect([...new Set(r.zadaci.map(z => z.predmet))]).toEqual(['mat'])
  })

  it('zadana vrijednost baze nije izbor', () => {
    expect(odabraniPredmeti({ zapis: ['hrv'] })).toEqual([])
    expect(sastaviDanas({ sada: SADA, zapisIzbora: ['hrv'], pokusaji: [pokusaj('soc', 40)] }).zadaci[0].predmet).toBe('soc')
  })

  it('čita razinu iz plana i iz zapisa', () => {
    expect(odabraniPredmeti({ plan: { subjects: [{ id: 'matb' }, { id: 'nje', razina: 'A' }] } }).map(p => p.id + p.razina)).toEqual(['matB', 'njeA'])
    expect(odabraniPredmeti({ zapis: ['mat', 'mat:A', 'kem', 'xyz', null] }).map(p => p.id + p.razina)).toEqual(['matA', 'kemnull'])
  })

  it('tjedni maknutog predmeta se ne prikazuju, a teme tjedna se skraćuju', () => {
    const izbor = odabraniPredmeti({ plan: plan(KEM) })
    expect(tjedniIzbora(izbor, [tjedan(1, MAT), tjedan(2, KEM), tjedan(3, { id: 'Svi predmeti', name: 'Svi predmeti' })]).map(t => t.week_num)).toEqual([2, 3])
    const r = sastaviDanas({ sada: SADA, plan: plan(KEM), tjedni: [tjedan(1, KEM, false, 'Kiseline · Soli · Baze')] })
    expect(r.zadaci.find(z => z.vrsta === 'plan').naslov).toBe('Kemija: Kiseline (i još 2)')
  })
})
