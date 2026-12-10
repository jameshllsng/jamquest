import {
  DIFFICULTIES,
  hashQuestionFile,
  validateQuestionFile,
  type Difficulty,
} from '@jamquest/core'
import { useEffect, useMemo, useState } from 'react'
import { PublishDialog } from './PublishDialog'
import { QuestionDialog } from './QuestionDialog'
import {
  errorMessage,
  supabase,
  type QuestionDraft,
  type QuestionRow,
  type ReleaseInfo,
} from './supabase'

type StatusFilter = 'all' | 'active' | 'inactive'

const COLUMNS =
  'distribution_id, id, category, question, answer, difficulty, active, position, updated_at'

function normalize(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function slug(text: string) {
  return normalize(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function QuestionsPage({ distributionId }: { distributionId: string }) {
  const [questions, setQuestions] = useState<QuestionRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [editing, setEditing] = useState<QuestionRow | 'new' | null>(null)
  // undefined while loading; null when nothing was published yet.
  const [release, setRelease] = useState<ReleaseInfo | null | undefined>(
    undefined,
  )
  const [publishing, setPublishing] = useState(false)

  useEffect(() => {
    supabase
      .from('question_releases')
      .select('version, hash, published_at')
      .eq('distribution_id', distributionId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (queryError) {
          setError(errorMessage(queryError))
          return
        }
        setRelease(data as ReleaseInfo | null)
      })
  }, [distributionId])

  useEffect(() => {
    supabase
      .from('questions')
      .select(COLUMNS)
      .eq('distribution_id', distributionId)
      .order('position')
      .range(0, 9999)
      .then(({ data, error: queryError }) => {
        if (queryError) {
          setError(errorMessage(queryError))
          return
        }
        setQuestions((data ?? []) as QuestionRow[])
      })
  }, [distributionId])

  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const q of questions ?? []) {
      counts.set(q.category, (counts.get(q.category) ?? 0) + 1)
    }
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
  }, [questions])

  // What a publish would send now, in the same shape (and hash) the quiz
  // app uses for its question files.
  const draftRelease = useMemo(() => {
    if (!questions) return null
    const validation = validateQuestionFile({
      version: 1,
      questions: questions.map((q) => ({
        id: q.id,
        category: q.category,
        question: q.question,
        answer: q.answer,
        difficulty: q.difficulty,
        active: q.active,
      })),
    })
    return validation.valid
      ? {
          valid: true as const,
          content: validation.data,
          hash: hashQuestionFile(validation.data),
        }
      : { valid: false as const, errors: validation.errors }
  }, [questions])

  const filtered = useMemo(() => {
    const term = normalize(search.trim())
    return (questions ?? []).filter(
      (q) =>
        (!category || q.category === category) &&
        (!difficulty || q.difficulty === difficulty) &&
        (status === 'all' || q.active === (status === 'active')) &&
        (!term ||
          normalize(`${q.id} ${q.question} ${q.answer}`).includes(term)),
    )
  }, [questions, search, category, difficulty, status])

  async function save(draft: QuestionDraft, original: QuestionRow | null) {
    if (original) {
      const { data, error: saveError } = await supabase
        .from('questions')
        .update(draft)
        .eq('distribution_id', distributionId)
        .eq('id', original.id)
        .select(COLUMNS)
        .single()
      if (saveError) throw saveError
      setQuestions((list) =>
        (list ?? []).map((q) =>
          q.id === original.id ? (data as QuestionRow) : q,
        ),
      )
      return
    }

    const position =
      Math.max(-1, ...(questions ?? []).map((q) => q.position)) + 1
    const id = `${slug(draft.category) || 'pergunta'}-${crypto
      .randomUUID()
      .slice(0, 8)}`
    const { data, error: saveError } = await supabase
      .from('questions')
      .insert({ ...draft, id, position, distribution_id: distributionId })
      .select(COLUMNS)
      .single()
    if (saveError) throw saveError
    setQuestions((list) => [...(list ?? []), data as QuestionRow])
  }

  async function remove(question: QuestionRow) {
    const { error: deleteError } = await supabase
      .from('questions')
      .delete()
      .eq('distribution_id', distributionId)
      .eq('id', question.id)
    if (deleteError) throw deleteError
    setQuestions((list) => (list ?? []).filter((q) => q.id !== question.id))
  }

  async function toggleActive(question: QuestionRow) {
    setError(null)
    try {
      await save({ ...question, active: !question.active }, question)
    } catch (toggleError) {
      setError(errorMessage(toggleError))
    }
  }

  if (error && !questions) {
    return <p className="error">{error}</p>
  }

  if (!questions) {
    return <p className="muted">Carregando perguntas…</p>
  }

  const activeCount = questions.filter((q) => q.active).length
  const pending =
    draftRelease?.valid === true &&
    release !== undefined &&
    release?.hash !== draftRelease.hash
  const publishStatus =
    release === undefined
      ? 'Verificando publicação…'
      : draftRelease && !draftRelease.valid
        ? `Não dá para publicar: ${draftRelease.errors[0]}`
        : [
            release
              ? `Publicada: versão ${release.version}, em ${new Date(
                  release.published_at,
                ).toLocaleString('pt-BR', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}.`
              : 'Nada publicado ainda.',
            pending
              ? 'Há alterações não publicadas.'
              : 'Os tablets já recebem tudo o que está aqui.',
          ].join(' ')

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Perguntas</h1>
          <p className="muted">
            {questions.length} perguntas · {activeCount} ativas ·{' '}
            {categories.length} temas
          </p>
        </div>
        <div className="header-actions">
          <button className="ghost" onClick={() => setEditing('new')}>
            Nova pergunta
          </button>
          <button
            className="primary"
            disabled={!pending}
            onClick={() => setPublishing(true)}
          >
            Publicar
          </button>
        </div>
      </div>

      <p className={`publish-status${pending ? ' pending' : ''}`}>
        {publishStatus}
      </p>

      <div className="filters">
        <input
          type="search"
          placeholder="Buscar por pergunta, resposta ou ID"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          aria-label="Tema"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">Todos os temas</option>
          {categories.map(([name, count]) => (
            <option key={name} value={name}>
              {name} ({count})
            </option>
          ))}
        </select>
        <select
          aria-label="Dificuldade"
          value={difficulty}
          onChange={(event) =>
            setDifficulty(event.target.value as Difficulty | '')
          }
        >
          <option value="">Todas as dificuldades</option>
          {DIFFICULTIES.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          aria-label="Situação"
          value={status}
          onChange={(event) => setStatus(event.target.value as StatusFilter)}
        >
          <option value="all">Ativas e inativas</option>
          <option value="active">Só ativas</option>
          <option value="inactive">Só inativas</option>
        </select>
      </div>

      {error && <p className="error">{error}</p>}

      <p className="muted small">
        Mostrando {filtered.length} de {questions.length}. As mudanças ficam
        salvas aqui, mas só chegam aos tablets depois de publicar.
      </p>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tema</th>
              <th>Pergunta</th>
              <th>Resposta</th>
              <th>Dificuldade</th>
              <th>Ativa</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtered.map((q) => (
              <tr key={q.id} className={q.active ? '' : 'inactive'}>
                <td className="nowrap">{q.category}</td>
                <td>
                  {q.question}
                  <div className="muted small">{q.id}</div>
                </td>
                <td>{q.answer}</td>
                <td>
                  <span className={`badge badge-${slug(q.difficulty)}`}>
                    {q.difficulty}
                  </span>
                </td>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Pergunta ${q.id} ativa`}
                    checked={q.active}
                    onChange={() => toggleActive(q)}
                  />
                </td>
                <td>
                  <button className="ghost" onClick={() => setEditing(q)}>
                    Editar
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="muted centered">
                  Nenhuma pergunta com esses filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <QuestionDialog
          question={editing === 'new' ? null : editing}
          categories={categories.map(([name]) => name)}
          defaultCategory={category}
          onSave={save}
          onDelete={remove}
          onClose={() => setEditing(null)}
        />
      )}

      {publishing && draftRelease?.valid && release !== undefined && (
        <PublishDialog
          distributionId={distributionId}
          latest={release}
          content={draftRelease.content}
          hash={draftRelease.hash}
          onPublished={(next) => {
            setRelease(next)
            setPublishing(false)
          }}
          onClose={() => setPublishing(false)}
        />
      )}
    </section>
  )
}
