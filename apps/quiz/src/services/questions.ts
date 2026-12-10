import {
  openDatabase,
  requestToPromise,
  STORE_NAMES,
  transactionToPromise,
} from '../db/database'
import { hashQuestionFile, validateQuestionFile } from '@jamquest/core'
import { distributionConfig } from '../distributions/faceres/config'
import { getActiveRound } from './rounds'
import type {
  Question,
  QuestionFile,
  QuestionSource,
  QuestionSourceKind,
  RoundQuestion,
} from '@jamquest/core'

const QUESTION_SOURCE_ID = 'question-source'
const ACCESS_CODE_ID = 'access-code'

export type BundledSyncResult =
  | { status: 'updated'; count: number }
  | { status: 'unchanged' }
  | { status: 'deferred' }
  | { status: 'invalid'; errors: string[] }

export type PublishedSyncResult =
  | { status: 'updated'; version: number; count: number }
  | { status: 'unchanged' }
  | { status: 'deferred' }
  | { status: 'no-code' }
  | { status: 'invalid'; errors: string[] }

export interface CategoryAvailability {
  category: string
  availableCount: number
}

function getRandomIndex(length: number): number {
  if (length <= 1) {
    return 0
  }

  if ('getRandomValues' in crypto) {
    const randomValue = new Uint32Array(1)
    const limit = Math.floor(0x1_0000_0000 / length) * length

    do {
      crypto.getRandomValues(randomValue)
    } while (randomValue[0] >= limit)

    return randomValue[0] % length
  }

  return Math.floor(Math.random() * length)
}

export async function getActiveQuestionCount(): Promise<number> {
  const database = await openDatabase()
  const transaction = database.transaction(STORE_NAMES.questions, 'readonly')
  const store = transaction.objectStore(STORE_NAMES.questions)
  const questions = await requestToPromise(
    store.getAll() as IDBRequest<Question[]>,
  )

  return questions.filter((question) => question.active).length
}

export async function getQuestionSource(): Promise<QuestionSource | null> {
  const database = await openDatabase()
  const transaction = database.transaction(STORE_NAMES.meta, 'readonly')
  const source = await requestToPromise(
    transaction
      .objectStore(STORE_NAMES.meta)
      .get(QUESTION_SOURCE_ID) as IDBRequest<QuestionSource | undefined>,
  )

  return source ?? null
}

async function writeQuestions(
  data: QuestionFile,
  kind: QuestionSourceKind,
  bundledHash: string | null,
  publishedVersion: number | null = null,
): Promise<void> {
  const database = await openDatabase()
  const transaction = database.transaction(
    [STORE_NAMES.questions, STORE_NAMES.meta],
    'readwrite',
  )
  const questionStore = transaction.objectStore(STORE_NAMES.questions)
  questionStore.clear()

  data.questions.forEach((question) => {
    questionStore.put(question)
  })

  const source: QuestionSource = {
    id: QUESTION_SOURCE_ID,
    kind,
    bundledHash,
    publishedVersion,
    updatedAt: new Date().toISOString(),
  }
  transaction.objectStore(STORE_NAMES.meta).put(source)

  await transactionToPromise(transaction)
}

interface AccessCodeRecord {
  id: typeof ACCESS_CODE_ID
  code: string
}

export async function getAccessCode(): Promise<string | null> {
  const database = await openDatabase()
  const transaction = database.transaction(STORE_NAMES.meta, 'readonly')
  const record = await requestToPromise(
    transaction.objectStore(STORE_NAMES.meta).get(ACCESS_CODE_ID) as IDBRequest<
      AccessCodeRecord | undefined
    >,
  )

  return record?.code ?? null
}

async function saveAccessCode(code: string): Promise<void> {
  const database = await openDatabase()
  const transaction = database.transaction(STORE_NAMES.meta, 'readwrite')
  const record: AccessCodeRecord = { id: ACCESS_CODE_ID, code }
  transaction.objectStore(STORE_NAMES.meta).put(record)
  await transactionToPromise(transaction)
}

export class InvalidAccessCodeError extends Error {
  constructor() {
    super('Código de acesso inválido.')
  }
}

interface PublishedRelease {
  version: number
  content: unknown
}

/** Calls get_published_questions; null when nothing was published yet. */
async function fetchPublishedRelease(
  code: string,
): Promise<PublishedRelease | null> {
  const { supabaseUrl, publishableKey } = distributionConfig.publishedQuestions
  const response = await fetch(
    `${supabaseUrl}/rest/v1/rpc/get_published_questions`,
    {
      method: 'POST',
      cache: 'no-store',
      headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_distribution: distributionConfig.id,
        p_access_code: code,
      }),
    },
  )

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      code?: string
    } | null

    if (body?.code === '28000') {
      throw new InvalidAccessCodeError()
    }

    throw new Error(`Question download failed with HTTP ${response.status}.`)
  }

  const rows = (await response.json()) as PublishedRelease[]

  return rows[0] ?? null
}

/**
 * Downloads the latest release published in the panel and stores it on the
 * device, so rounds keep working offline. Never replaces the questions
 * during a round. Throws InvalidAccessCodeError for a wrong code and a
 * network error when offline.
 */
export async function syncPublishedQuestions(
  code?: string,
): Promise<PublishedSyncResult> {
  const accessCode = code ?? (await getAccessCode())

  if (!accessCode) {
    return { status: 'no-code' }
  }

  const release = await fetchPublishedRelease(accessCode)

  if (code) {
    // Only a code the server accepted is kept.
    await saveAccessCode(code)
  }

  if (!release) {
    return { status: 'unchanged' }
  }

  const validation = validateQuestionFile(release.content)

  if (!validation.valid) {
    return { status: 'invalid', errors: validation.errors }
  }

  const currentSource = await getQuestionSource()

  if (
    currentSource?.kind === 'published' &&
    currentSource.publishedVersion === release.version
  ) {
    return { status: 'unchanged' }
  }

  if (await getActiveRound()) {
    return { status: 'deferred' }
  }

  await writeQuestions(
    validation.data,
    'published',
    currentSource?.bundledHash ?? null,
    release.version,
  )

  return {
    status: 'updated',
    version: release.version,
    count: validation.data.questions.filter((question) => question.active)
      .length,
  }
}

/**
 * Loads the questions shipped with the app when they differ from the last
 * bundled questions applied on this device. Never runs during a round.
 */
export async function syncBundledQuestions(
  bundled: unknown,
): Promise<BundledSyncResult> {
  const validation = validateQuestionFile(bundled)

  if (!validation.valid) {
    return { status: 'invalid', errors: validation.errors }
  }

  const bundledHash = hashQuestionFile(validation.data)
  const currentSource = await getQuestionSource()

  // Questions published in the panel take precedence over the ones shipped
  // with the app.
  if (
    currentSource?.bundledHash === bundledHash ||
    currentSource?.kind === 'published'
  ) {
    return { status: 'unchanged' }
  }

  if (await getActiveRound()) {
    return { status: 'deferred' }
  }

  await writeQuestions(validation.data, 'bundled', bundledHash)

  return {
    status: 'updated',
    count: validation.data.questions.filter((question) => question.active)
      .length,
  }
}

export async function getCategoriesForRound(
  roundId: string,
): Promise<CategoryAvailability[]> {
  const database = await openDatabase()
  const transaction = database.transaction(
    [STORE_NAMES.questions, STORE_NAMES.roundQuestions],
    'readonly',
  )
  const questionStore = transaction.objectStore(STORE_NAMES.questions)
  const roundQuestionStore = transaction.objectStore(STORE_NAMES.roundQuestions)
  const [questions, roundQuestions] = await Promise.all([
    requestToPromise(questionStore.getAll() as IDBRequest<Question[]>),
    requestToPromise(
      roundQuestionStore.getAll() as IDBRequest<RoundQuestion[]>,
    ),
  ])
  const usedQuestionIds = new Set(
    roundQuestions
      .filter((roundQuestion) => roundQuestion.roundId === roundId)
      .map((roundQuestion) => roundQuestion.questionId),
  )
  const categories = new Map<string, number>()

  questions.forEach((question) => {
    if (!question.active) {
      return
    }

    const availableCount = categories.get(question.category) ?? 0
    categories.set(
      question.category,
      availableCount + (usedQuestionIds.has(question.id) ? 0 : 1),
    )
  })

  return Array.from(categories, ([category, availableCount]) => ({
    category,
    availableCount,
  })).sort((first, second) =>
    first.category.localeCompare(second.category, 'pt-BR'),
  )
}

export async function getRoundQuestions(
  roundId: string,
): Promise<RoundQuestion[]> {
  const database = await openDatabase()
  const transaction = database.transaction(
    STORE_NAMES.roundQuestions,
    'readonly',
  )
  const store = transaction.objectStore(STORE_NAMES.roundQuestions)
  const roundQuestions = await requestToPromise(
    store.getAll() as IDBRequest<RoundQuestion[]>,
  )

  return roundQuestions
    .filter((roundQuestion) => roundQuestion.roundId === roundId)
    .sort((first, second) => first.usedAt.localeCompare(second.usedAt))
}

export async function selectQuestionForRound(
  roundId: string,
  category: string,
): Promise<RoundQuestion> {
  const database = await openDatabase()
  const transaction = database.transaction(
    [STORE_NAMES.questions, STORE_NAMES.roundQuestions],
    'readonly',
  )
  const questionStore = transaction.objectStore(STORE_NAMES.questions)
  const roundQuestionStore = transaction.objectStore(STORE_NAMES.roundQuestions)
  const [questions, roundQuestions] = await Promise.all([
    requestToPromise(questionStore.getAll() as IDBRequest<Question[]>),
    requestToPromise(
      roundQuestionStore.getAll() as IDBRequest<RoundQuestion[]>,
    ),
  ])
  const usedQuestionIds = new Set(
    roundQuestions
      .filter((roundQuestion) => roundQuestion.roundId === roundId)
      .map((roundQuestion) => roundQuestion.questionId),
  )
  const availableQuestions = questions.filter(
    (question) =>
      question.active &&
      question.category === category &&
      !usedQuestionIds.has(question.id),
  )

  if (availableQuestions.length === 0) {
    throw new Error('Não há mais perguntas disponíveis neste tema.')
  }

  const usageByQuestionId = new Map<string, number>()

  roundQuestions.forEach((roundQuestion) => {
    usageByQuestionId.set(
      roundQuestion.questionId,
      (usageByQuestionId.get(roundQuestion.questionId) ?? 0) + 1,
    )
  })

  const lowestUsage = Math.min(
    ...availableQuestions.map(
      (question) => usageByQuestionId.get(question.id) ?? 0,
    ),
  )
  const balancedQuestions = availableQuestions.filter(
    (question) => (usageByQuestionId.get(question.id) ?? 0) === lowestUsage,
  )
  const selectedQuestion =
    balancedQuestions[getRandomIndex(balancedQuestions.length)]
  const roundQuestion: RoundQuestion = {
    id: `${roundId}:${selectedQuestion.id}`,
    roundId,
    questionId: selectedQuestion.id,
    question: selectedQuestion.question,
    answer: selectedQuestion.answer,
    category: selectedQuestion.category,
    difficulty: selectedQuestion.difficulty,
    usedAt: new Date().toISOString(),
  }

  const writeDatabase = await openDatabase()
  const writeTransaction = writeDatabase.transaction(
    STORE_NAMES.roundQuestions,
    'readwrite',
  )
  writeTransaction.objectStore(STORE_NAMES.roundQuestions).add(roundQuestion)
  await transactionToPromise(writeTransaction)

  return roundQuestion
}
