import type { QuestionFile } from '@jamquest/core'
import { useState } from 'react'
import { Dialog } from './Dialog'
import { errorMessage, supabase, type ReleaseInfo } from './supabase'

interface Props {
  distributionId: string
  latest: ReleaseInfo | null
  content: QuestionFile
  hash: string
  onPublished: (release: ReleaseInfo) => void
  onClose: () => void
}

export function PublishDialog({
  distributionId,
  latest,
  content,
  hash,
  onPublished,
  onClose,
}: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const version = (latest?.version ?? 0) + 1
  const activeCount = content.questions.filter((q) => q.active).length

  async function publish() {
    setBusy(true)
    setError(null)
    const { data, error: insertError } = await supabase
      .from('question_releases')
      .insert({ distribution_id: distributionId, version, content, hash })
      .select('version, hash, published_at')
      .single()
    setBusy(false)
    if (insertError) {
      setError(
        insertError.message.includes('duplicate key')
          ? 'Alguém publicou ao mesmo tempo. Recarregue a página e tente de novo.'
          : errorMessage(insertError),
      )
      return
    }
    onPublished(data as ReleaseInfo)
  }

  return (
    <Dialog title={`Publicar versão ${version}`} onClose={onClose}>
      <div className="form">
        <p>
          {activeCount} perguntas ativas (de {content.questions.length}) vão
          para os tablets. Cada tablet baixa a nova versão quando volta à tela
          inicial com internet, nunca no meio de uma rodada.
        </p>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <span className="spacer" />
          <button className="ghost" disabled={busy} onClick={onClose}>
            Cancelar
          </button>
          <button className="primary" disabled={busy} onClick={publish}>
            {busy ? 'Publicando…' : 'Publicar'}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
