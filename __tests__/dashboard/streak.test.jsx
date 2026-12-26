// @vitest-environment happy-dom
import React from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import Dashboard from '@/app/dashboard/page.js?lang.jsx'
import { isoDan } from '@/lib/dashboard/ispiti'

const stanje = vi.hoisted(() => ({ isPaid: false, log: [], ispiti: [] }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/components/dashboard/ProBlur', () => ({ default: () => null }))
vi.mock('@/lib/hooks/useAuth', () => {
  const user = { id: 'u' }
  return { useAuth: () => ({ user, isPaid: stanje.isPaid, isPro: false, planResolved: true, loading: false }) }
})
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: (tablica) => {
      const data = ({ progress_log: stanje.log, sim_progress: stanje.ispiti })[tablica] ?? []
      const upit = {
        select: () => upit, eq: () => upit, neq: () => ({ ...upit, order: () => ({ limit: async () => ({ data: [], error: null }) }) }), order: () => upit, limit: () => upit, gte: () => upit,
        maybeSingle: async () => ({ data: null, error: null }),
        then: (ok, ne) => Promise.resolve({ data, error: null }).then(ok, ne),
      }
      return upit
    },
  }),
}))
afterEach(() => { cleanup(); stanje.log = []; stanje.ispiti = [] })

it.each([['besplatni', false], ['plaćeni', true]])('%s korisnik vidi niz dana učenja', async (_, isPaid) => {
  stanje.isPaid = isPaid
  stanje.log = [{ logged_date: isoDan(new Date()) }]
  await act(async () => { render(<Dashboard />) })
  expect(screen.getByText('Streak').nextSibling.textContent).toContain('1')
})

const prije = (dana) => { const d = new Date(); d.setDate(d.getDate() - dana); return d }
const ispit = (dana) => ({ subject: 'mat', pct: 50, created_at: prije(dana).toISOString() })
const niz = async () => {
  await act(async () => { render(<Dashboard />) })
  return parseInt(screen.getByText('Streak').nextSibling.textContent, 10)
}

it('riješen ispit je dan učenja i bez plana', async () => {
  stanje.ispiti = [ispit(0), ispit(0), ispit(1)]
  expect(await niz()).toBe(2)
})

it('spaja ispite i unose iz plana', async () => {
  stanje.ispiti = [ispit(0), ispit(2)]
  stanje.log = [{ logged_date: isoDan(prije(1)) }]
  expect(await niz()).toBe(3)
})

it('jučerašnji niz vrijedi dok današnji dan traje, a propušten dan ga prekida', async () => {
  stanje.ispiti = [ispit(1), ispit(2), ispit(4)]
  expect(await niz()).toBe(2)
  cleanup()
  stanje.ispiti = [ispit(2)]
  expect(await niz()).toBe(0)
})
