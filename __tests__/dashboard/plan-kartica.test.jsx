// @vitest-environment happy-dom
import React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import Dashboard from '@/app/dashboard/page.js?lang.jsx'

const stanje = vi.hoisted(() => ({ tjedni: [], greska: null, push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: stanje.push }) }))
vi.mock('@/components/dashboard/ProBlur', () => ({ default: () => null }))
vi.mock('@/lib/hooks/useAuth', () => {
  const user = { id: 'u' }
  return { useAuth: () => ({ user, isPaid: false, isPro: false, planResolved: true, loading: false }) }
})
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: (tablica) => {
      const odgovor = tablica === 'plan_weeks'
        ? { data: stanje.greska ? null : stanje.tjedni, error: stanje.greska }
        : { data: [], error: null }
      const upit = {
        select: () => upit, eq: () => upit, order: () => upit, limit: () => upit, gte: () => upit,
        maybeSingle: async () => ({ data: { id: 'p', subjects: [] }, error: null }),
        then: (ok, ne) => Promise.resolve(odgovor).then(ok, ne),
      }
      return upit
    },
  }),
}))
afterEach(() => { cleanup(); stanje.tjedni = []; stanje.greska = null; stanje.push.mockReset() })

const otvori = async () => { await act(async () => { render(<Dashboard />) }) }
const karticaPlana = () => fireEvent.click(screen.getByText('Plan učenja'))

it('plan bez ijednog tjedna nudi izradu plana, ne čestitku', async () => {
  await otvori()
  expect(screen.queryByText('Bravo', { exact: false })).toBeNull()
  expect(screen.getByText('Kreiraj plan →')).toBeTruthy()
  karticaPlana()
  expect(stanje.push).toHaveBeenCalledWith('/plan-ucenja')
})

it('čestitka ostaje kad su svi postojeći tjedni dovršeni', async () => {
  stanje.tjedni = [{ id: 'w1', week_num: 1, completed: true }]
  await otvori()
  expect(screen.getByText('✓ Sve tjedne odradio. Bravo!')).toBeTruthy()
  karticaPlana()
  expect(stanje.push).toHaveBeenCalledWith('/plan-ucenja/dashboard')
})

it('neučitani tjedni nisu plan bez tjedana', async () => {
  stanje.greska = { message: 'x' }
  await otvori()
  expect(screen.queryByText('Kreiraj plan →')).toBeNull()
  expect(screen.queryByText('Bravo', { exact: false })).toBeNull()
  karticaPlana()
  expect(stanje.push).toHaveBeenCalledWith('/plan-ucenja/dashboard')
})
