const NAME = 'chessreview'
const VERSION = 1

export type StoreName = 'games' | 'analyses' | 'settings' | 'archives'

const KEY_PATHS: Record<StoreName, string> = { games: 'id', analyses: 'gameId', settings: 'key', archives: 'url' }

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export class Database {
  private connection: Promise<IDBDatabase> | null = null

  constructor(private readonly factory: () => IDBFactory = () => indexedDB, private readonly name = NAME) {}

  private open(): Promise<IDBDatabase> {
    this.connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = this.factory().open(this.name, VERSION)
      request.onupgradeneeded = () => {
        for (const [store, keyPath] of Object.entries(KEY_PATHS)) {
          if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store, { keyPath })
        }
      }
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close()
          this.connection = null
        }
        resolve(request.result)
      }
      request.onerror = () => reject(request.error)
    }).catch((error: unknown) => {
      this.connection = null
      throw error
    })
    return this.connection
  }

  /** Runs requests in one transaction and resolves once it has been committed. */
  private async run<T>(stores: StoreName[], mode: IDBTransactionMode, work: (transaction: IDBTransaction) => IDBRequest<T>): Promise<T> {
    const transaction = (await this.open()).transaction(stores, mode)
    const committed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error ?? new Error('The transaction was aborted.'))
    })
    const [result] = await Promise.all([done(work(transaction)), committed])
    return result
  }

  get<T>(store: StoreName, key: string): Promise<T | undefined> {
    return this.run(stores(store), 'readonly', (t) => t.objectStore(store).get(key) as IDBRequest<T | undefined>)
  }

  all<T>(store: StoreName): Promise<T[]> {
    return this.run(stores(store), 'readonly', (t) => t.objectStore(store).getAll() as IDBRequest<T[]>)
  }

  async put<T>(store: StoreName, value: T): Promise<void> {
    await this.run(stores(store), 'readwrite', (t) => t.objectStore(store).put(value))
  }

  /** Removes the same key from several stores at once. */
  async remove(names: StoreName[], key: string): Promise<void> {
    await this.run(names, 'readwrite', (t) => {
      const requests = names.map((name) => t.objectStore(name).delete(key))
      return requests[requests.length - 1] as IDBRequest<undefined>
    })
  }
}

const stores = (store: StoreName): StoreName[] => [store]
