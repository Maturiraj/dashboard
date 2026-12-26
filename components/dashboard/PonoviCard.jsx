import Link from 'next/link'
import { card } from '@/lib/dashboard/helpers'
import { brojZadataka } from '@/lib/dashboard/ponovi'

function opis({ naziv, zadaci, jos }) {
  if (!zadaci.length) return `${naziv}: ${brojZadataka(jos)}`
  return `${naziv}: ${zadaci.length === 1 && !jos ? 'zadatak' : 'zadaci'} ${zadaci.join('; ')}${jos ? ` i još ${jos}` : ''}`
}

export default function PonoviCard({ predmeti }) {
  if (!predmeti.length) return null
  return (
    <section aria-labelledby="ponovi-naslov" style={{ ...card, padding: '20px 18px', marginTop: 14 }}>
      <h2 id="ponovi-naslov" style={{ fontFamily: 'var(--fh)', fontSize: 22, fontWeight: 900, margin: '0 0 6px', color: 'var(--text)' }}>Danas ponovi</h2>
      <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6, margin: '0 0 12px' }}>Zadaci na koje je tvoj zadnji odgovor bio netočan.</p>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {predmeti.map(p => (
          <li key={p.predmet}>
            <Link href={p.href} style={{
              display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px 16px', padding: '14px 16px', borderRadius: 16,
              textDecoration: 'none', color: 'var(--text)', background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.08)',
            }}>
              <span style={{ flex: '1 1 220px', minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>{p.naziv}: {brojZadataka(p.broj)}</span>
                {p.ispiti.map((ispit, i) => (
                  <span key={i} style={{ display: 'block', fontSize: 13, color: 'var(--muted)', lineHeight: 1.5, marginTop: 4 }}>{opis(ispit)}</span>
                ))}
              </span>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--blue)', whiteSpace: 'nowrap' }}>Ponovi →</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
