import { useState } from 'react'
import { Dialog } from './Dialog'
import { errorMessage, supabase } from './supabase'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** 20 random characters without look-alikes (0/O, 1/I), in groups of 5. */
function generateCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(20))
  const chars = [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length])
  return chars.join('').match(/.{5}/g)!.join('-')
}

interface Props {
  distribution: { id: string; name: string }
  onClose: () => void
}

export function AccessCodeDialog({ distribution, onClose }: Props) {
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  async function replaceCode() {
    setBusy(true)
    setError(null)
    const next = generateCode()
    const { error: rpcError } = await supabase.rpc('set_access_code', {
      p_distribution: distribution.id,
      p_access_code: next,
    })
    setBusy(false)
    setConfirming(false)
    if (rpcError) {
      setError(errorMessage(rpcError))
      return
    }
    setCode(next)
  }

  return (
    <Dialog title={`Código de acesso · ${distribution.name}`} onClose={onClose}>
      <div className="form">
        <p>
          Os tablets usam este código para baixar as perguntas publicadas. Ele
          fica guardado de forma irreversível, então não dá para ver o código
          atual — só gerar um novo.
        </p>

        {code ? (
          <>
            <p className="code">{code}</p>
            <p className="warning">
              Anote agora: ele não aparece de novo. Os tablets que usam o código
              antigo vão precisar do novo para baixar as próximas atualizações.
            </p>
          </>
        ) : confirming ? (
          <p className="warning">
            O código atual deixa de funcionar na hora. Continuar?
          </p>
        ) : null}

        {error && <p className="error">{error}</p>}

        <div className="actions">
          <span className="spacer" />
          {code ? (
            <button className="primary" onClick={onClose}>
              Anotei, fechar
            </button>
          ) : confirming ? (
            <>
              <button
                className="ghost"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Cancelar
              </button>
              <button className="danger" disabled={busy} onClick={replaceCode}>
                {busy ? 'Gerando…' : 'Sim, gerar novo código'}
              </button>
            </>
          ) : (
            <>
              <button className="ghost" onClick={onClose}>
                Fechar
              </button>
              <button className="primary" onClick={() => setConfirming(true)}>
                Gerar novo código
              </button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  )
}
