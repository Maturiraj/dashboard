// ── lib/dashboard/niz.js ─────────────────────────────────────────────────────
// Niz dana učenja (streak), zajednički za /dashboard i /plan-ucenja/dashboard.
// Dan učenja je dan s unosom u planu (progress_log.logged_date) ili s predanim
// ispitom (sim_progress.created_at, koji baza upisuje pri predaji).
// ─────────────────────────────────────────────────────────────────────────────
import { isoDan } from './ispiti'

const danPrije = iso => new Date(Date.parse(iso) - 86400000).toISOString().slice(0, 10)

/**
 * Broj uzastopnih dana učenja po hrvatskom vremenu; svaki dan broji se jednom.
 * Dok današnji dan traje, a učenja još nema, vrijedi niz do jučer.
 * @param {{zapisi?: {logged_date: string}[], ispiti?: {created_at: string}[], sada?: Date}} ulaz
 */
export function nizDana({ zapisi, ispiti, sada = new Date() } = {}) {
  const dani = new Set([
    ...(zapisi ?? []).map(z => isoDan(z?.logged_date)),
    ...(ispiti ?? []).map(i => isoDan(i?.created_at)),
  ])
  let dan = isoDan(sada)
  if (!dani.has(dan)) dan = danPrije(dan)
  let niz = 0
  while (dani.has(dan)) {
    niz++
    dan = danPrije(dan)
  }
  return niz
}
