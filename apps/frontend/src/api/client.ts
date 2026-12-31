import type {
  ArticlesQuery,
  ArticlesResponse,
  FavoriteArticlesResponse,
  TagsQuery,
  TagsResponse,
} from './types'

const BASE_PATH = '/api'

/** HTTPエラー、通信エラー、不正な応答をまとめた例外 */
export class ApiError extends Error {
  readonly status: number
  /** サーバーが返すコード（`invalid_parameter` など）。通信エラーは `network_error` */
  readonly code: string

  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export interface RequestOptions {
  signal?: AbortSignal
}

type QueryValue = string | number | readonly string[] | undefined

function buildQueryString(query: Record<string, QueryValue>): string {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(query)) {
    if (value === undefined) continue
    if (typeof value === 'object') {
      // 配列は同じキーを繰り返す（カンマ区切りにしない）
      for (const item of value) params.append(name, item)
    } else if (value !== '') {
      params.append(name, String(value))
    }
  }
  const text = params.toString()
  return text ? `?${text}` : ''
}

async function readErrorBody(
  response: Response,
): Promise<{ code: string; message: string }> {
  try {
    const body: unknown = await response.json()
    const error = (body as { error?: { code?: unknown; message?: unknown } })
      ?.error
    if (typeof error?.code === 'string' && typeof error.message === 'string') {
      return { code: error.code, message: error.message }
    }
  } catch {
    // 本文がJSONでない場合は下の既定値を使う
  }
  return {
    code: response.status >= 500 ? 'internal_error' : 'invalid_response',
    message: `リクエストに失敗しました（HTTP ${response.status}）`,
  }
}

async function getJson<T>(
  path: string,
  query: Record<string, QueryValue>,
  { signal }: RequestOptions,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE_PATH}${path}${buildQueryString(query)}`, {
      signal,
      headers: { Accept: 'application/json' },
    })
  } catch (cause) {
    // 中断はそのまま伝え、呼び出し側が失敗と区別できるようにする
    if (signal?.aborted) throw cause
    throw new ApiError('サーバーに接続できませんでした', 0, 'network_error')
  }

  if (!response.ok) {
    const { code, message } = await readErrorBody(response)
    throw new ApiError(message, response.status, code)
  }

  try {
    return (await response.json()) as T
  } catch (cause) {
    if (signal?.aborted) throw cause
    throw new ApiError(
      'サーバーの応答を読み取れませんでした',
      response.status,
      'invalid_response',
    )
  }
}

export function fetchArticles(
  query: ArticlesQuery = {},
  options: RequestOptions = {},
): Promise<ArticlesResponse> {
  // 空白だけのqは指定なしとして扱う
  const hasQuery = Boolean(query.q?.trim())
  return getJson<ArticlesResponse>(
    '/articles',
    {
      period: query.period,
      sort: query.sort,
      // キーワードがあるとAPIがページ指定を受け付けない（400になる）
      page: hasQuery ? undefined : query.page,
      tags: query.tags,
      q: hasQuery ? query.q : undefined,
    },
    options,
  )
}

/** お気に入りの記事を、期間などの条件に関係なくIDで取得する */
export function fetchArticlesByIds(
  ids: readonly string[],
  options: RequestOptions = {},
): Promise<FavoriteArticlesResponse> {
  // idsが空だと通常の一覧を取得してしまうため、リクエストしない
  if (ids.length === 0) return Promise.resolve({ items: [], missingIds: [] })
  return getJson<FavoriteArticlesResponse>('/articles', { ids }, options)
}

export function fetchTags(
  query: TagsQuery = {},
  options: RequestOptions = {},
): Promise<TagsResponse> {
  return getJson<TagsResponse>(
    '/tags',
    {
      period: query.period,
      q: query.q,
      tags: query.tags,
      limit: query.limit,
      tagQuery: query.tagQuery,
    },
    options,
  )
}
