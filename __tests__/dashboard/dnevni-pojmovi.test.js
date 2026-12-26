import { existsSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

it('dnevni pojmovi su izostavljeni iz aplikacije', () => {
  expect(existsSync(path.resolve(process.cwd(), 'components/widgets/DailyPojmovi.jsx'))).toBe(false)
})
