// @vitest-environment happy-dom
import React from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import Dashboard from '@/app/dashboard/page.js?lang.jsx'
import { isoDan } from '@/lib/dashboard/ispiti'

const stanje = vi.hoisted(() => ({ isPaid: false, log: [] }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/components/dashboard/ProBlur', () => ({ default: () => null }))
vi.mock('@/lib/hooks/useAuth', () => {
  const user = { id: 'u' }
  return { useAuth: () => ({ user, isPaid: stanje.isPaid, isPro: false, planResolved: true, loading: false }) }
})
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: (tablica) => {
      const data = tablica === 'progress_log' ? stanje.log : []
      const upit = {
        select: () => upit, eq: () => upit, order: () => upit, limit: () => upit, gte: () => upit,
        maybeSingle: async () => ({ data: null, error: null }),
        then: (ok, ne) => Promise.resolve({ data, error: null }).then(ok, ne),
      }
      return upit
    },
  }),
}))
afterEach(cleanup)

it.each([['besplatni', false], ['plaćeni', true]])('%s korisnik vidi niz dana učenja', async (_, isPaid) => {
  stanje.isPaid = isPaid
  stanje.log = [{ logged_date: isoDan(new Date()) }]
  await act(async () => { render(<Dashboard />) })
  expect(screen.getByText('Streak').nextSibling.textContent).toContain('1')
})
