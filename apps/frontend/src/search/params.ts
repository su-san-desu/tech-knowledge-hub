import { PERIODS, SORTS, type Period, type Sort } from '../api/types'

/** 一覧画面の検索条件。URLのクエリと相互に変換する。お気に入り・既読の状態は含めない */
export interface SearchState {
  /** 空白区切りのキーワード。空文字は指定なし */
  q: string
  tags: string[]
  period: Period
  sort: Sort
  page: number
  unreadOnly: boolean
  favorites: boolean
}

export const DEFAULT_PERIOD: Period = '7d'

export const DEFAULT_SEARCH_STATE: SearchState = {
  q: '',
  tags: [],
  period: DEFAULT_PERIOD,
  sort: 'newest',
  page: 1,
  unreadOnly: false,
  favorites: false,
}

/** キーワードがあるときの並び順の初期値は関連度順 */
export function defaultSort(q: string): Sort {
  return q === '' ? 'newest' : 'relevance'
}

export function normalizeQuery(value: string): string {
  return value.trim().split(/\s+/).filter(Boolean).join(' ')
}

function normalizeTags(tags: readonly string[]): string[] {
  const result: string[] = []
  for (const tag of tags) {
    const trimmed = tag.trim()
    if (trimmed !== '' && !result.includes(trimmed)) result.push(trimmed)
  }
  return result
}

function isSort(value: unknown, q: string): value is Sort {
  return (
    SORTS.some((sort) => sort === value) && (value !== 'relevance' || q !== '')
  )
}

/**
 * 値を取りうる範囲に正規化する。
 * `relevance` はキーワードがあるときだけ有効で、キーワードがあるとAPIがページ指定を受け付けないため1ページ目に固定する。
 */
export function normalizeSearchState(state: SearchState): SearchState {
  const q = normalizeQuery(state.q)
  return {
    q,
    tags: normalizeTags(state.tags),
    period: PERIODS.includes(state.period) ? state.period : DEFAULT_PERIOD,
    sort: isSort(state.sort, q) ? state.sort : defaultSort(q),
    page:
      q === '' && Number.isSafeInteger(state.page) && state.page >= 1
        ? state.page
        : 1,
    unreadOnly: state.unreadOnly,
    favorites: state.favorites,
  }
}

/** 不正な値は、その項目だけ初期値に戻す */
export function parseSearchParams(params: URLSearchParams): SearchState {
  const q = normalizeQuery(params.get('q') ?? '')

  const rawPeriod = params.get('period')
  const period = PERIODS.find((value) => value === rawPeriod) ?? DEFAULT_PERIOD

  const rawSort = params.get('sort')
  const sort = isSort(rawSort, q) ? rawSort : defaultSort(q)

  const rawPage = params.get('page') ?? ''
  const page = /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : 1

  return normalizeSearchState({
    q,
    tags: params.getAll('tags'),
    period,
    sort,
    page,
    unreadOnly: params.get('unread') === '1',
    favorites: params.get('favorites') === '1',
  })
}

/** 初期値の項目はURLに出さず、短く保つ */
export function toSearchParams(input: SearchState): URLSearchParams {
  const state = normalizeSearchState(input)
  const params = new URLSearchParams()
  if (state.q !== '') params.set('q', state.q)
  for (const tag of state.tags) params.append('tags', tag)
  if (state.period !== DEFAULT_PERIOD) params.set('period', state.period)
  if (state.sort !== defaultSort(state.q)) params.set('sort', state.sort)
  if (state.page !== 1) params.set('page', String(state.page))
  if (state.unreadOnly) params.set('unread', '1')
  if (state.favorites) params.set('favorites', '1')
  return params
}

/** `location.search` と同じ形式（先頭に `?`、条件がなければ空文字） */
export function toSearchString(state: SearchState): string {
  const text = toSearchParams(state).toString()
  return text === '' ? '' : `?${text}`
}

export function parseSearchString(search: string): SearchState {
  return parseSearchParams(new URLSearchParams(search))
}

/** `page` 以外の条件が同じか。条件が変わったときに1ページ目へ戻すかの判定に使う */
export function hasSameConditions(a: SearchState, b: SearchState): boolean {
  return (
    a.q === b.q &&
    a.period === b.period &&
    a.sort === b.sort &&
    a.unreadOnly === b.unreadOnly &&
    a.favorites === b.favorites &&
    a.tags.length === b.tags.length &&
    a.tags.every((tag, index) => tag === b.tags[index])
  )
}
