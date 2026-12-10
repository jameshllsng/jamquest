import type { Difficulty } from '@jamquest/core'
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

if (!url || !key) {
  throw new Error(
    'Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY em apps/panel/.env',
  )
}

export const supabase = createClient(url, key)

export type MemberRole = 'owner' | 'editor'

export interface Membership {
  role: MemberRole
  distribution: { id: string; name: string }
}

/** Row of public.questions. */
export interface QuestionRow {
  distribution_id: string
  id: string
  category: string
  question: string
  answer: string
  difficulty: Difficulty
  active: boolean
  position: number
  updated_at: string
}

/** Latest row of public.question_releases, without its content. */
export interface ReleaseInfo {
  version: number
  hash: string
  published_at: string
}

export type QuestionDraft = Pick<
  QuestionRow,
  'category' | 'question' | 'answer' | 'difficulty' | 'active'
>

/** Turns Supabase/Postgres errors into messages for the panel user. */
export function errorMessage(error: unknown): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error)

  if (message.includes('Invalid login credentials')) {
    return 'E-mail ou senha incorretos.'
  }
  if (message.includes('only owners')) {
    return 'Só o dono da distribuição pode trocar o código de acesso.'
  }
  if (message.includes('at least 12 characters')) {
    return 'O código de acesso precisa ter pelo menos 12 caracteres.'
  }
  if (message.includes('duplicate key')) {
    return 'Já existe uma pergunta com esse ID.'
  }
  if (message.includes('Failed to fetch')) {
    return 'Sem conexão com o servidor. Verifique a internet.'
  }
  return message
}
