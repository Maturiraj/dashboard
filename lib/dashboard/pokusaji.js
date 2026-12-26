// ── lib/dashboard/pokusaji.js ────────────────────────────────────────────────
// Čita pokušaje iz sim_progress. Tablica uz ispite prima i kvizove iz skripti i
// igru, pa se ispiti filtriraju po source: kviz ne smije postati „zadnji ispit“.
// ─────────────────────────────────────────────────────────────────────────────
const OSNOVNO = 'subject, pct, correct, total, topic_breakdown, created_at'
const ZAPISA = 60

/**
 * @returns {Promise<{ispiti: object[], ostalo: object[], error: object|null}>}
 *   ostalo: pokušaji iz skripti, igre i prijemnih, za niz dana i ponavljanje
 */
export async function ucitajPokusaje(supabase, userId) {
  const upit = stupci => supabase.from('sim_progress').select(stupci).eq('user_id', userId)
  const zadnji = q => q.order('created_at', { ascending: false }).limit(ZAPISA)

  const [ispiti, ostalo] = await Promise.all([
    zadnji(upit(`${OSNOVNO}, exam_key, exam_label, question_results`).eq('source', 'ispit')),
    zadnji(upit('subject, exam_key, exam_label, question_results, created_at').neq('source', 'ispit')),
  ])
  // Baza bez migracije 20261226115000 nema te stupce; tada su svi redci ispiti.
  if (ispiti.error?.code === '42703') {
    const { data, error } = await zadnji(upit(OSNOVNO))
    return { ispiti: data ?? [], ostalo: [], error }
  }
  return { ispiti: ispiti.data ?? [], ostalo: ostalo.data ?? [], error: ispiti.error ?? ostalo.error ?? null }
}
