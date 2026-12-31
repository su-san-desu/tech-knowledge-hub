// バックエンドのAPI契約（apps/backend/README.md）に対応する型

export const PERIODS = ['24h', '7d', 'all'] as const
export type Period = (typeof PERIODS)[number]

export const SORTS = ['relevance', 'newest', 'likes', 'stocks'] as const
export type Sort = (typeof SORTS)[number]

export interface Article {
  /** Qiitaの記事ID（source_id） */
  id: string
  title: string
  excerpt: string
  url: string
  tags: string[]
  /** UTCのISO 8601。投稿日時が不明な場合はnull */
  publishedAt: string | null
  likesCount: number
  stocksCount: number
}

export interface ArticlesQuery {
  period?: Period
  sort?: Sort
  /** `q` と同時には指定できない */
  page?: number
  tags?: string[]
  q?: string
}

export interface ArticlesResponse {
  items: Article[]
  page: number
  pageSize: number
  totalCount: number
  /** 直近に登録された記事の登録日時。記事がなければnull */
  lastUpdatedAt: string | null
}

export interface FavoriteArticlesResponse {
  items: Article[]
  missingIds: string[]
}

export interface TagsQuery {
  period?: Period
  q?: string
  tags?: string[]
  limit?: number
  tagQuery?: string
}

export interface TagCount {
  name: string
  count: number
}

export interface TagsResponse {
  tags: TagCount[]
  limit: number
}

/** 取得中・成功・失敗を表す。再読み込み中・失敗時も、成功済みのデータは `data` に残す */
export type RemoteData<T> =
  | { status: 'loading'; data: T | undefined }
  | { status: 'success'; data: T }
  | { status: 'error'; data: T | undefined; error: Error }
