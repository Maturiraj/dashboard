import { expect, it } from 'vitest'
import { nizDana } from '@/lib/dashboard/niz'

const sada = new Date('2027-03-10T11:00:00Z')
const zapis = (logged_date) => ({ logged_date })
const ispit = (created_at) => ({ created_at })

it('bez plana broji dane predanih ispita', () => {
  expect(nizDana({ sada, ispiti: [ispit('2027-03-10T08:00:00Z'), ispit('2027-03-09T08:00:00Z')] })).toBe(2)
})

it('plan i više ispita isti dan broje se jednom', () => {
  expect(nizDana({
    sada, zapisi: [zapis('2027-03-10'), zapis('2027-03-09')],
    ispiti: [ispit('2027-03-10T07:00:00Z'), ispit('2027-03-10T09:00:00Z')],
  })).toBe(2)
})

it('dan predaje određuje ponoć u Hrvatskoj, zimi i ljeti', () => {
  // 23:30 UTC 9. 3. u Zagrebu je 00:30 10. 3.
  expect(nizDana({ sada, ispiti: [ispit('2027-03-09T23:30:00Z')], zapisi: [zapis('2027-03-09')] })).toBe(2)
  // 22:30 UTC ljeti je već idući dan, a 21:30 još nije.
  const ljeto = new Date('2027-06-10T08:00:00Z')
  expect(nizDana({ sada: ljeto, ispiti: [ispit('2027-06-09T22:30:00Z')] })).toBe(1)
  expect(nizDana({ sada: ljeto, ispiti: [ispit('2027-06-09T21:30:00Z'), ispit('2027-06-09T22:30:00Z')] })).toBe(2)
})

it('proljetni pomak sata ne prekida niz', () => {
  const zapisi = ['2027-03-27', '2027-03-28', '2027-03-29'].map(zapis)
  expect(nizDana({ sada: new Date('2027-03-29T10:00:00Z'), zapisi })).toBe(3)
})

it('jučerašnji niz vrijedi do kraja dana, a propušten dan ga prekida', () => {
  expect(nizDana({ sada, zapisi: [zapis('2027-03-09'), zapis('2027-03-08'), zapis('2027-03-06')] })).toBe(2)
  expect(nizDana({ sada, zapisi: [zapis('2027-03-08')] })).toBe(0)
})

it('podnosi prazne i neispravne podatke', () => {
  expect(nizDana({ sada })).toBe(0)
  expect(nizDana({ sada, zapisi: null, ispiti: [null, ispit(null), ispit('x')] })).toBe(0)
})
