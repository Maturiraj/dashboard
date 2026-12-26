'use client'
// ── /dashboard — command center hub ──────────────────────────────────────────
// Agregira "što dalje" kroz cijeli proizvod (plan, simulator, skripte, AI).
// Linka u postojeće sekcije — NE duplicira plan kalendar/heatmapu.
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/hooks/useAuth'
import { MATURA_DATE, getGreeting, daysUntil, progressColor, card } from '@/lib/dashboard/helpers'
import { sastaviDanas, datumRijecima, brojDana } from '@/lib/dashboard/danas'
import { isoDan, sljedeciRok } from '@/lib/dashboard/ispiti'
import { odabraniPredmeti, tjedniIzbora, uIzboru } from '@/lib/dashboard/izbor'
import { nizDana } from '@/lib/dashboard/niz'
import { ucitajPokusaje } from '@/lib/dashboard/pokusaji'
import { sastaviPonovi } from '@/lib/dashboard/ponovi'
import PonoviCard from '@/components/dashboard/PonoviCard'
import ProBlur from '@/components/dashboard/ProBlur'
import { isAiEndpointsEnabled, isGameModeEnabled } from '@/lib/config/featureFlags'

const SUBJECT_LABELS = {
  hrv: 'Hrvatski', mat: 'Matematika', 'mat-a': 'Matematika A', 'mat-b': 'Matematika B',
  eng: 'Engleski', 'eng-visa': 'Engleski (viša)', 'eng-niza': 'Engleski (niža)',
  kem: 'Kemija', soc: 'Sociologija', bio: 'Biologija', fiz: 'Fizika',
}
function subjLabel(code) {
  if (!code) return ''
  return SUBJECT_LABELS[code] || code.charAt(0).toUpperCase() + code.slice(1)
}

export default function DashboardHub() {
  const router = useRouter()
  const { user, planType, isPro, isPaid, planResolved, loading: authLoading } = useAuth()
  const supabase = createClient()

  const [plan, setPlan] = useState(null)
  const [weeks, setWeeks] = useState([])
  const [progressLog, setProgressLog] = useState([])
  const [sims, setSims] = useState([])
  const [vjezbe, setVjezbe] = useState([])
  const [chapters, setChapters] = useState([])
  const [zapisIzbora, setZapisIzbora] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [loading, setLoading] = useState(true)

  /* ─── Auth guard (defense-in-depth; proxy.js je primarni) ─── */
  useEffect(() => {
    if (!authLoading && !user) router.push('/prijava?redirect=/dashboard')
  }, [user, authLoading]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ─── Fetch sve izvore paralelno ─── */
  useEffect(() => {
    if (!user) return
    let cancelled = false
    const load = async () => {
      setLoading(true)

      // Aktivni plan
      const { data: planData, error: planError } = await supabase
        .from('study_plans')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      // Tjedni plana
      let weeksData = []
      let weeksError = null
      if (planData) {
        const { data, error } = await supabase
          .from('plan_weeks')
          .select('*')
          .eq('plan_id', planData.id)
          .order('week_num', { ascending: true })
        weeksData = data || []
        weeksError = error
      }

      // Progress log (zadnjih 60 dana — za streak)
      const from = new Date()
      from.setDate(from.getDate() - 60)
      const { data: logData } = await supabase
        .from('progress_log')
        .select('logged_date')
        .eq('user_id', user.id)
        .gte('logged_date', isoDan(from))

      // Završeni ispiti: simulatori pišu jedan red po ispitu u sim_progress, a NE
      // u simulator_sessions. topic_breakdown nosi rezultat po temi.
      const { ispiti: simData, ostalo: vjezbeData, error: simError } = await ucitajPokusaje(supabase, user.id)

      // Napredak skripti (nezavršena poglavlja)
      const { data: chapterData, error: chapterError } = await supabase
        .from('chapter_progress')
        .select('subject, chapter, progress_pct, updated_at')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })

      // Predmeti koje učenik polaže (vrijede kad nema aktivnog plana)
      const { data: configData, error: configError } = await supabase
        .from('checklist_config')
        .select('subjects')
        .eq('user_id', user.id)
        .maybeSingle()

      if (cancelled) return
      setPlan(planData || null)
      setWeeks(tjedniIzbora(odabraniPredmeti({ plan: planData }), weeksData))
      setZapisIzbora(configData?.subjects ?? null)
      setProgressLog(logData || [])
      setSims(simData)
      setVjezbe(vjezbeData)
      setLoadError(Boolean(planError || weeksError || simError || chapterError || configError))
      setChapters(chapterData || [])
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ─── Derivacije ─── */
  const izbor = useMemo(() => odabraniPredmeti({ plan, zapis: zapisIzbora }), [plan, zapisIzbora])
  const nextWeek = useMemo(() => weeks.find(w => !w.completed) || null, [weeks])

  const planPct = useMemo(() => {
    if (!weeks.length) return 0
    return Math.round((weeks.filter(w => w.completed).length / weeks.length) * 100)
  }, [weeks])

  const streak = useMemo(() => nizDana({ zapisi: progressLog, ispiti: [...sims, ...vjezbe] }), [progressLog, sims, vjezbe])

  const resumeChapter = useMemo(() => {
    const inProgress = chapters.filter(c => c.progress_pct > 0 && c.progress_pct < 100 && uIzboru(izbor, c.subject))
    if (!inProgress.length) return null
    return inProgress.reduce((a, b) => (b.progress_pct > a.progress_pct ? b : a))
  }, [chapters, izbor])

  const lastSim = sims.find(s => uIzboru(izbor, s.subject)) ?? null
  const simPct = lastSim ? (lastSim.pct ?? 0) : null

  // Rezultat po temi dio je razrade uz Standard; besplatni korisnik dobiva
  // iste zadatke s rezultatom po predmetu.
  const danas = useMemo(
    () => sastaviDanas({ plan, tjedni: weeks, pokusaji: sims, poglavlja: chapters, zapisIzbora, razradaTema: isPaid }),
    [plan, weeks, sims, chapters, zapisIzbora, isPaid],
  )
  const ponovi = useMemo(
    () => (danas.stanje === 'ispiti_prosli' ? [] : sastaviPonovi({ pokusaji: [...sims, ...vjezbe], izbor })),
    [danas.stanje, sims, vjezbe, izbor],
  )
  const ispit = danas.sljedeciIspit
  const daysLeft = ispit ? ispit.dana : daysUntil(MATURA_DATE)
  const rok = sljedeciRok(isoDan(new Date()))
  const firstName = user?.user_metadata?.full_name?.split(' ')[0] || null
  const goPro = () => router.push('/pro')

  /* ─── Loading ─── */
  if (authLoading || (user && loading)) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontFamily: 'var(--fb)' }}>
        Učitavanje…
      </div>
    )
  }
  if (!user) return null

  /* ─── Tier badge ─── */
  let tierLabel = 'Besplatno', tierColor = '#6a82a8'
  if (isPro) { tierLabel = 'PRO'; tierColor = '#c084fc' }
  else if (planType === 'starter') { tierLabel = 'Standard'; tierColor = '#e9b446' }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', padding: '88px 20px 72px' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>

        {/* ── Hero ── */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--fh)', fontSize: 32, fontWeight: 900, letterSpacing: '-.02em', margin: 0, color: 'var(--text)' }}>
              {getGreeting()}{firstName ? `, ${firstName}` : ''}.
            </h1>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 6 }}>
              {ispit
                ? <>Sljedeći ispit: <strong style={{ color: 'var(--text)' }}>{ispit.naziv}</strong>, {datumRijecima(ispit.datum)}, za {brojDana(ispit.dana)}.</>
                : <>Do mature: <strong style={{ color: 'var(--text)' }}>{brojDana(daysLeft)}</strong>.</>}
            </p>
            <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6, marginTop: 4 }}>
              {izbor.length > 0 && <>Polažeš: {izbor.map(p => (p.razina ? `${p.naziv} ${p.razina}` : p.naziv)).join(', ')}. </>}
              <Link href="/plan-ucenja" style={{ display: 'inline-block', padding: '6px 0', color: 'var(--blue)', fontWeight: 700, textDecoration: 'none' }}>
                {izbor.length > 0 ? 'Promijeni predmete' : 'Odaberi predmete koje polažeš'}
              </Link>
            </p>
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: tierColor, background: `${tierColor}22`, border: `1px solid ${tierColor}44`, borderRadius: 999, padding: '5px 12px' }}>
            {tierLabel}
          </span>
        </div>

        {/* ── Danas ── */}
        <DanasCard danas={danas} loadError={loadError} ponudiStandard={planResolved && !isPaid} />
        <PonoviCard predmeti={ponovi} />

        {/* ── Quick stats ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, margin: '14px 0 22px' }}>
          <Stat label="Napredak plana" value={plan ? `${planPct}%` : '—'} color={plan ? progressColor(planPct) : 'var(--muted)'} />
          <Stat label="Streak" value={`${streak} 🔥`} color="var(--gold)" />
          <Stat label={ispit ? 'Dana do ispita' : 'Dana do mature'} value={daysLeft} color={daysLeft < 30 ? '#f87171' : 'var(--blue)'} />
        </div>

        {/* ── Grid kartica ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>

          {/* Plan učenja */}
          <HubCard
            icon="📅" title="Plan učenja" accent="var(--blue)"
            onClick={() => router.push(plan ? '/plan-ucenja/dashboard' : '/plan-ucenja')}
          >
            {plan ? (
              nextWeek ? (
                <>
                  <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>
                    Tjedan {nextWeek.week_num} · {subjLabel(nextWeek.subject_id) || nextWeek.subject_name}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{nextWeek.topic}</div>
                  <Bar pct={planPct} />
                </>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--green)', fontWeight: 600 }}>✓ Sve tjedne odradio. Bravo!</div>
              )
            ) : (
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>Još nemaš plan — kreiraj ga u par koraka.</div>
            )}
            <CardCta label={plan ? 'Otvori plan →' : 'Kreiraj plan →'} />
          </HubCard>

          {/* Simulator */}
          <HubCard icon="⭐" title="Simulator" accent="var(--gold)" onClick={() => router.push('/discere')}>
            {/* Postotak zadnjeg ispita je besplatan sadržaj (uz ocjenu, bodove i XP),
                pa ga vidi i free korisnik — uz Standard dolazi razrada, ne rezultat. */}
            {lastSim ? (
              <>
                <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>
                  {subjLabel(lastSim.subject)} · {simPct}%
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                  {isPaid ? 'Zadnji pokušaj — nastavi vježbati.' : 'Zadnji pokušaj — razrada rezultata uz Standard.'}
                </div>
                <Bar pct={simPct} />
              </>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                {isPaid
                  ? 'Riješi prvi probni ispit i prati rezultat.'
                  : 'Probni ispiti s timerom su besplatni — razrada rezultata uz Standard.'}
              </div>
            )}
            <CardCta label="Otvori Discere →" />
          </HubCard>

          {isGameModeEnabled() && (
            <HubCard icon="🎮" title="Game Mode · Hrvatski" accent="#ff6b35" onClick={() => router.push('/game')}>
              <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>Brzo ponavljanje iz Discere banke.</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>10 pitanja · post-check · pristupačni način</div>
              <CardCta label="Pokreni rundu →" />
            </HubCard>
          )}

          {/* Skripte */}
          <HubCard icon="📖" title="Skripte" accent="var(--green)" onClick={() => router.push('/skripte')}>
            {resumeChapter ? (
              <>
                <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>
                  {subjLabel(resumeChapter.subject)} · {resumeChapter.progress_pct}%
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Nastavi gdje si stao.</div>
                <Bar pct={resumeChapter.progress_pct} />
              </>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>Otvori skripte i počni s prvim poglavljem.</div>
            )}
            <CardCta label={resumeChapter ? 'Nastavi skriptu →' : 'Otvori skripte →'} />
          </HubCard>

          {/* Checklist */}
          <HubCard icon="✅" title="Checklist" accent="var(--teal)" onClick={() => router.push('/checklist')}>
            <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>
              {rok ? `${rok.naziv} ${datumRijecima(rok.datum)}` : 'Prijave, dokumenti i rokovi'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Sve što treba obaviti uz učenje, na jednom popisu.</div>
            <CardCta label="Otvori checklist →" />
          </HubCard>

          {/* AI Profesor (PRO) — sakriven dok AI_ENDPOINTS_ENABLED nije true */}
          {isAiEndpointsEnabled() && (isPro ? (
            <HubCard icon="🤖" title="AI Profesor" accent="var(--violet)" onClick={() => router.push('/ai-profesor')}>
              <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>Pitaj bilo što, 24/7.</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Objašnjenja, zadaci, savjeti.</div>
              <CardCta label="Otvori AI Profesora →" />
            </HubCard>
          ) : (
            <ProBlur onUpgrade={goPro} label="PRO">
              <HubCard icon="🤖" title="AI Profesor" accent="var(--violet)" onClick={goPro}>
                <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>Pitaj bilo što, 24/7.</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Objašnjenja, zadaci, savjeti.</div>
                <CardCta label="Otključaj uz PRO →" />
              </HubCard>
            </ProBlur>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ─── Podkomponente ─── */
function DanasCard({ danas, loadError, ponudiStandard }) {
  const { stanje, zadaci, temaUzStandard } = danas
  const poruka = loadError
    ? 'Dio podataka nije učitan, pa prijedlog možda nije potpun. Osvježi stranicu.'
    : stanje === 'odradeno'
    ? 'Plan je odrađen, a zadnji rezultati su dobri. Danas nema obveznog zadatka.'
    : stanje === 'ispiti_prosli'
    ? 'Tvoji ispiti su prošli. Rokove rezultata i prigovora pronađi u terminima.'
    : null

  return (
    <section aria-labelledby="danas-naslov" style={{ ...card, padding: '20px 18px', borderColor: 'rgba(75,123,255,.25)' }}>
      <h2 id="danas-naslov" style={{ fontFamily: 'var(--fh)', fontSize: 22, fontWeight: 900, margin: '0 0 12px', color: 'var(--text)' }}>Danas</h2>
      {poruka && (
        <p role="status" style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6, margin: zadaci.length ? '0 0 12px' : 0 }}>{poruka}</p>
      )}
      {!zadaci.length && !loadError && (
        <Link href={stanje === 'ispiti_prosli' ? '/termini' : '/discere'} style={{ display: 'inline-block', marginTop: 12, padding: '12px 0', fontSize: 13, fontWeight: 700, color: 'var(--blue)', textDecoration: 'none' }}>
          {stanje === 'ispiti_prosli' ? 'Otvori termine →' : 'Riješi još jedan ispit →'}
        </Link>
      )}
      {zadaci.length > 0 && (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {zadaci.map((zadatak, i) => (
            <li key={zadatak.id}>
              <Link href={zadatak.href} style={{
                display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px 16px', padding: '14px 16px', borderRadius: 16,
                textDecoration: 'none', color: 'var(--text)', background: i === 0 ? 'rgba(75,123,255,.1)' : 'rgba(255,255,255,.03)',
                border: `1px solid ${i === 0 ? 'rgba(75,123,255,.35)' : 'rgba(255,255,255,.08)'}`,
              }}>
                <span style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>{zadatak.naslov}</span>
                  <span style={{ display: 'block', fontSize: 13, color: 'var(--muted)', lineHeight: 1.5, marginTop: 4 }}>{zadatak.razlog}</span>
                </span>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--blue)', whiteSpace: 'nowrap' }}>{zadatak.akcija} →</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      {ponudiStandard && temaUzStandard && (
        <Link href="/pro?plan=starter&from=discere-results" style={{ display: 'block', marginTop: 12, padding: '12px 0', fontSize: 13, lineHeight: 1.5, color: 'var(--muted)', textDecoration: 'none' }}>
          {temaUzStandard}: tvoji rezultati pokazuju najslabiju temu. <strong style={{ color: 'var(--blue)' }}>Vidi je uz Standard →</strong>
        </Link>
      )}
    </section>
  )
}

function Stat({ label, value, color }) {
  return (
    <div style={{ ...card, padding: '14px 16px', borderRadius: 16 }}>
      <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color, marginTop: 4, fontFamily: 'var(--fh)' }}>{value}</div>
    </div>
  )
}

function HubCard({ icon, title, accent, onClick, children }) {
  return (
    <div onClick={onClick} style={{ ...card, padding: 18, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6, transition: 'transform .15s, border-color .15s' }}
      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.borderColor = `${accent}55` }}
      onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,.08)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
        <span style={{ fontSize: 18 }}>{icon}</span>
        <span style={{ fontFamily: 'var(--fh)', fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>{title}</span>
      </div>
      {children}
    </div>
  )
}

function Bar({ pct }) {
  return (
    <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,.07)', marginTop: 8, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${pct}%`, background: progressColor(pct), borderRadius: 99, transition: 'width .3s' }} />
    </div>
  )
}

function CardCta({ label }) {
  return (
    <div style={{ marginTop: 'auto', paddingTop: 10, fontSize: 12, fontWeight: 700, color: 'var(--blue)' }}>{label}</div>
  )
}
