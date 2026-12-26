// @vitest-environment happy-dom
import React from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Dashboard from '@/app/dashboard/page.js?lang.jsx'
import { ucitajPokusaje } from '@/lib/dashboard/pokusaji'
import { brojZadataka, sastaviPonovi } from '@/lib/dashboard/ponovi'

const SADA = '2027-01-20'
const redak = (created_at, question_results, over = {}) => ({ subject: 'mat', exam_key: '2025_ljeto_A', exam_label: '2025. ljeto A', source: 'ispit', pct: 50, created_at: `${created_at}T10:00:00Z`, question_results, ...over })
const ponovi = (pokusaji, izbor) => sastaviPonovi({ pokusaji, izbor, sada: SADA })

describe('sastaviPonovi', () => {
  it('ostaju zadaci s netočnim zadnjim ishodom, od idućeg dana', () => {
    const pokusaji = [
      redak('2027-01-10', { q1: false, q2: false, 3: true, esej: false }),
      redak('2027-01-12', { q1: true, q2: null, 3: false, '35,1': false }),
    ]
    expect(ponovi(pokusaji.reverse())).toEqual([{
      predmet: 'mat', naziv: 'Matematika', href: '/discere/matematika', broj: 4,
      ispiti: [{ naziv: '2025. ljeto A', zadaci: ['2', '3', '35,1'], jos: 1 }],
    }])
    expect(ponovi([redak(SADA, { q1: false })])).toEqual([])
    expect(ponovi([redak('2027-01-10', { q1: false }), redak(SADA, { q1: true })])).toEqual([])
  })
  it('isti broj zadatka u drugom ispitu je drugi zadatak', () => {
    expect(ponovi([redak('2027-01-10', { 1: false }), redak('2027-01-11', { 1: true }, { exam_key: 'drugi' })])[0].broj).toBe(1)
  })
  it('najviše tri predmeta, dva ispita i šest zadataka po ispitu', () => {
    const greske = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`q${i + 1}`, false]))
    const svi = ['mat', 'hrv', 'eng', 'soc'].map((subject, i) => redak('2027-01-10', greske(9 - i), { subject }))
    const rezultat = ponovi([...svi, ...['b', 'c'].map(k => redak('2027-01-11', greske(1), { exam_key: k, exam_label: k }))])
    expect(rezultat.map(p => [p.predmet, p.broj])).toEqual([['mat', 11], ['hrv', 8], ['eng', 7]])
    expect(rezultat[0].ispiti.map(i => i.naziv)).toEqual(['b', 'c'])
    expect(rezultat[1].ispiti[0]).toMatchObject({ zadaci: ['1', '2', '3', '4', '5', '6'], jos: 2 })
  })
  it('poštuje izbor predmeta i preskače redak bez ishoda ili neobjavljen predmet', () => {
    const pokusaji = [redak('2027-01-10', { 1: false }), redak('2027-01-10', { 1: false }, { subject: 'kem' }), redak('2027-01-10', null, { subject: 'eng' }), redak('nije', { 1: false })]
    expect(ponovi(pokusaji, [{ id: 'hrv' }])).toEqual([])
    expect(ponovi(pokusaji)).toHaveLength(1)
    expect(sastaviPonovi()).toEqual([])
  })
  it('oblik riječi uz broj', () => {
    expect([1, 2, 5, 11, 12, 21, 24].map(brojZadataka)).toEqual(['1 zadatak', '2 zadatka', '5 zadataka', '11 zadataka', '12 zadataka', '21 zadatak', '24 zadatka'])
  })
})

/** Zamjenska baza koja filtrira po source i, bez migracije, odbija nove stupce kao Postgres. */
const baza = vi.hoisted(() => ({ redci: [], migrirana: true }))
const stvori = vi.hoisted(() => () => ({
  from: tablica => {
    let stupci = ''
    let uvjet = () => true
    const upit = {
      select: s => { stupci = s; return upit },
      eq: (k, v) => { if (k === 'source') uvjet = r => r.source === v; return upit },
      neq: (k, v) => { uvjet = r => r[k] !== v; return upit },
      order: () => upit, limit: () => upit, gte: () => upit,
      maybeSingle: async () => ({ data: null, error: null }),
      then: (ok, ne) => Promise.resolve(
        tablica !== 'sim_progress' ? { data: [], error: null }
          : !baza.migrirana && stupci.includes('question_results') ? { data: null, error: { code: '42703' } }
            : { data: baza.redci.filter(uvjet), error: null },
      ).then(ok, ne),
    }
    return upit
  },
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/components/dashboard/ProBlur', () => ({ default: () => null }))
vi.mock('@/lib/hooks/useAuth', () => {
  const user = { id: 'u' }
  return { useAuth: () => ({ user, isPaid: false, isPro: false, planResolved: true, loading: false }) }
})
vi.mock('@/lib/supabase/client', () => ({ createClient: stvori }))

describe('dashboard', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${SADA}T12:00:00Z`)); baza.migrirana = true })
  afterEach(() => { cleanup(); vi.useRealTimers() })
  const otvori = () => act(async () => { render(<Dashboard />) })

  it('kviz iz skripte nije zadnji ispit, ali ulazi u niz dana i ponavljanje', async () => {
    baza.redci = [
      redak('2027-01-20', { 4: false }, { source: 'skripta', exam_key: 'skripta:p07', exam_label: 'Funkcije', pct: 11 }),
      redak('2027-01-19', { 7: false }, { source: 'igra', exam_key: 'igra:x', exam_label: 'Igra', pct: 12 }),
      redak('2027-01-18', { 1: false, 2: true }, { pct: 63 }),
    ]
    await otvori()
    expect(screen.getByText('Matematika · 63%')).toBeTruthy()
    expect(screen.queryByText(/11 ?%|12 ?%/)).toBeNull()
    expect(screen.getByText('Streak').nextSibling.textContent).toContain('3')
    expect(screen.getByRole('heading', { name: 'Danas ponovi' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Matematika: 2 zadatka/ }).textContent).toContain('2025. ljeto A: zadatak 1')
  })
  it('prije migracije ispiti rade kao dosad, a kartice nema', async () => {
    baza.migrirana = false
    baza.redci = [{ subject: 'mat', pct: 40, created_at: '2027-01-18T10:00:00Z' }]
    await otvori()
    expect(screen.getByText('Matematika · 40%')).toBeTruthy()
    expect(screen.queryByText(/nije učitan/)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Danas ponovi' })).toBeNull()
  })
  it('kvar čitanja se vraća pozivatelju', async () => {
    const upit = { select: () => upit, eq: () => upit, neq: () => upit, order: () => upit, limit: async () => ({ data: null, error: { code: '500' } }) }
    expect(await ucitajPokusaje({ from: () => upit }, 'u')).toEqual({ ispiti: [], ostalo: [], error: { code: '500' } })
  })
})
