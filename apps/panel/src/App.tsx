import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { AccessCodeDialog } from './AccessCodeDialog'
import { Login } from './Login'
import { QuestionsPage } from './QuestionsPage'
import { errorMessage, supabase, type Membership } from './supabase'

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) =>
      setSession(next),
    )
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) {
    return <p className="centered muted">Carregando…</p>
  }

  if (!session) {
    return <Login />
  }

  return <Shell email={session.user.email ?? ''} userId={session.user.id} />
}

function Shell({ email, userId }: { email: string; userId: string }) {
  const [memberships, setMemberships] = useState<Membership[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [accessCodeOpen, setAccessCodeOpen] = useState(false)

  useEffect(() => {
    supabase
      .from('distribution_members')
      .select('role, distribution:distributions(id, name)')
      .eq('user_id', userId)
      .then(({ data, error: queryError }) => {
        if (queryError) {
          setError(errorMessage(queryError))
          return
        }
        const rows = (data ?? []) as unknown as Membership[]
        rows.sort((a, b) =>
          a.distribution.name.localeCompare(b.distribution.name, 'pt-BR'),
        )
        setMemberships(rows)
        setSelectedId((current) => current ?? rows[0]?.distribution.id ?? null)
      })
  }, [userId])

  const selected = memberships?.find((m) => m.distribution.id === selectedId)

  return (
    <div className="shell">
      <header className="topbar">
        <strong className="brand">JamQuest</strong>
        {memberships && memberships.length > 1 && (
          <select
            aria-label="Distribuição"
            value={selectedId ?? ''}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {memberships.map((m) => (
              <option key={m.distribution.id} value={m.distribution.id}>
                {m.distribution.name}
              </option>
            ))}
          </select>
        )}
        {memberships && memberships.length === 1 && selected && (
          <span className="distribution-name">
            {selected.distribution.name}
          </span>
        )}
        <span className="spacer" />
        {selected?.role === 'owner' && (
          <button className="ghost" onClick={() => setAccessCodeOpen(true)}>
            Código de acesso
          </button>
        )}
        <span className="muted small">{email}</span>
        <button className="ghost" onClick={() => supabase.auth.signOut()}>
          Sair
        </button>
      </header>

      <main className="content">
        {error && <p className="error">{error}</p>}
        {!error && memberships === null && <p className="muted">Carregando…</p>}
        {memberships?.length === 0 && (
          <div className="empty">
            <h2>Nenhuma distribuição</h2>
            <p className="muted">
              Seu usuário ainda não é membro de nenhuma distribuição. Peça ao
              dono para adicionar você.
            </p>
          </div>
        )}
        {selected && (
          <QuestionsPage
            key={selected.distribution.id}
            distributionId={selected.distribution.id}
          />
        )}
      </main>

      {accessCodeOpen && selected && (
        <AccessCodeDialog
          distribution={selected.distribution}
          onClose={() => setAccessCodeOpen(false)}
        />
      )}
    </div>
  )
}
