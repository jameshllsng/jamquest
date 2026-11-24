const DATABASE_VERSION = 2
let databaseName: string | null = null

export const STORE_NAMES = {
  questions: 'questions',
  rounds: 'rounds',
  roundQuestions: 'roundQuestions',
  scoreEvents: 'scoreEvents',
  meta: 'meta',
} as const

export function configureDatabase(name: string): void {
  databaseName = name
}

function getDatabaseName(): string {
  if (!databaseName) {
    throw new Error('Local database was not configured.')
  }

  return databaseName
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      reject(
        request.error ?? new Error('Unable to complete the database request.'),
      )
    }
  })
}

export function transactionToPromise(
  transaction: IDBTransaction,
): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error('Unable to complete the database transaction.'),
      )
    }
    transaction.onabort = () => {
      reject(
        transaction.error ?? new Error('The database transaction was aborted.'),
      )
    }
  })
}

function createQuestionStore(database: IDBDatabase): void {
  if (database.objectStoreNames.contains(STORE_NAMES.questions)) {
    return
  }

  const store = database.createObjectStore(STORE_NAMES.questions, {
    keyPath: 'id',
  })
  store.createIndex('by-category', 'category')
  store.createIndex('by-active', 'active')
}

function createRoundStore(database: IDBDatabase): void {
  if (database.objectStoreNames.contains(STORE_NAMES.rounds)) {
    return
  }

  const store = database.createObjectStore(STORE_NAMES.rounds, {
    keyPath: 'id',
  })
  store.createIndex('by-finished-at', 'finishedAt')
}

function createRoundQuestionStore(database: IDBDatabase): void {
  if (database.objectStoreNames.contains(STORE_NAMES.roundQuestions)) {
    return
  }

  const store = database.createObjectStore(STORE_NAMES.roundQuestions, {
    keyPath: 'id',
  })
  store.createIndex('by-round-id', 'roundId')
  store.createIndex('by-round-question', ['roundId', 'questionId'], {
    unique: true,
  })
}

function createScoreEventStore(database: IDBDatabase): void {
  if (database.objectStoreNames.contains(STORE_NAMES.scoreEvents)) {
    return
  }

  const store = database.createObjectStore(STORE_NAMES.scoreEvents, {
    keyPath: 'id',
  })
  store.createIndex('by-round-id', 'roundId')
}

function createMetaStore(database: IDBDatabase): void {
  if (database.objectStoreNames.contains(STORE_NAMES.meta)) {
    return
  }

  database.createObjectStore(STORE_NAMES.meta, { keyPath: 'id' })
}

function createStores(database: IDBDatabase): void {
  createQuestionStore(database)
  createRoundStore(database)
  createRoundQuestionStore(database)
  createScoreEventStore(database)
  createMetaStore(database)
}

export function openDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) {
    return Promise.reject(
      new Error('IndexedDB is not available in this browser.'),
    )
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(getDatabaseName(), DATABASE_VERSION)

    request.onerror = () => {
      reject(request.error ?? new Error('Unable to open the local database.'))
    }

    request.onupgradeneeded = () => {
      createStores(request.result)
    }

    request.onsuccess = () => {
      const database = request.result

      database.onversionchange = () => {
        database.close()
      }

      resolve(database)
    }
  })
}
