import { DIFFICULTIES, type Difficulty } from '@jamquest/core'
import { useState, type FormEvent } from 'react'
import { Dialog } from './Dialog'
import { errorMessage, type QuestionDraft, type QuestionRow } from './supabase'

interface Props {
  question: QuestionRow | null
  categories: string[]
  defaultCategory: string
  onSave: (draft: QuestionDraft, original: QuestionRow | null) => Promise<void>
  onDelete: (question: QuestionRow) => Promise<void>
  onClose: () => void
}

export function QuestionDialog({
  question,
  categories,
  defaultCategory,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const [draft, setDraft] = useState<QuestionDraft>(
    question
      ? {
          category: question.category,
          question: question.question,
          answer: question.answer,
          difficulty: question.difficulty,
          active: question.active,
        }
      : {
          category: defaultCategory,
          question: '',
          answer: '',
          difficulty: 'Média',
          active: true,
        },
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  function update<K extends keyof QuestionDraft>(
    key: K,
    value: QuestionDraft[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      onClose()
    } catch (actionError) {
      setError(errorMessage(actionError))
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const clean: QuestionDraft = {
      ...draft,
      category: draft.category.trim(),
      question: draft.question.trim(),
      answer: draft.answer.trim(),
    }
    if (!clean.category || !clean.question || !clean.answer) {
      setError('Preencha tema, pergunta e resposta.')
      return
    }
    void run(() => onSave(clean, question))
  }

  return (
    <Dialog
      title={question ? 'Editar pergunta' : 'Nova pergunta'}
      onClose={busy ? () => undefined : onClose}
    >
      <form className="form" onSubmit={submit}>
        <label>
          Tema
          <input
            list="categories"
            required
            value={draft.category}
            onChange={(event) => update('category', event.target.value)}
          />
          <datalist id="categories">
            {categories.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
        <label>
          Pergunta
          <textarea
            required
            rows={3}
            value={draft.question}
            onChange={(event) => update('question', event.target.value)}
          />
        </label>
        <label>
          Resposta
          <input
            required
            value={draft.answer}
            onChange={(event) => update('answer', event.target.value)}
          />
        </label>
        <div className="row">
          <label>
            Dificuldade
            <select
              value={draft.difficulty}
              onChange={(event) =>
                update('difficulty', event.target.value as Difficulty)
              }
            >
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(event) => update('active', event.target.checked)}
            />
            Ativa (pode ser sorteada)
          </label>
        </div>

        {question && <p className="muted small">ID: {question.id}</p>}
        {error && <p className="error">{error}</p>}

        <div className="actions">
          {question &&
            (confirmDelete ? (
              <span className="confirm">
                Excluir de vez?
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={() => run(() => onDelete(question))}
                >
                  Sim, excluir
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                >
                  Não
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="ghost danger-text"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                Excluir
              </button>
            ))}
          <span className="spacer" />
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
