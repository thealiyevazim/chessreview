export type ImportErrorCode =
  | 'invalid-url'
  | 'no-username'
  | 'user-not-found'
  | 'game-not-found'
  | 'rate-limit'
  | 'network'
  | 'bad-response'
  | 'unsupported'

export class ImportError extends Error {
  constructor(
    readonly code: ImportErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'ImportError'
  }
}
