import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import {
  defaultSort,
  hasSameConditions,
  normalizeQuery,
  normalizeSearchState,
  parseSearchString,
  toSearchString,
  type SearchState,
} from './params'

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // ブラウザーの戻る・進む
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

function getSnapshot(): string {
  return window.location.search
}

function pushSearch(search: string): void {
  const { pathname, hash } = window.location
  window.history.pushState(null, '', `${pathname}${search}${hash}`)
  // pushStateはpopstateを発火しないため、購読者へ自分で通知する
  listeners.forEach((listener) => listener())
}

export type SearchPatch = Partial<SearchState>

export interface UseSearchState {
  /** URLから読み取った検索条件 */
  state: SearchState
  /**
   * 条件・ページを確定する。URLに履歴を1件追加する（URLが変わらないときは追加しない）。
   * `page` を指定せずに `page` 以外の条件が変わった場合は、1ページ目に戻す。
   */
  commit: (patch: SearchPatch) => void
  /** キーワードの入力中の値。確定するまでURLにも履歴にも反映しない */
  keyword: string
  setKeyword: (value: string) => void
  /** 入力中のキーワードを検索条件として確定する */
  commitKeyword: () => void
}

export function useSearchState(): UseSearchState {
  const search = useSyncExternalStore(subscribe, getSnapshot)
  const state = useMemo(() => parseSearchString(search), [search])

  const commit = useCallback((patch: SearchPatch) => {
    const current = parseSearchString(window.location.search)
    const merged = { ...current, ...patch }
    if (patch.sort === undefined && current.sort === defaultSort(current.q)) {
      // 並び順を選んでいない間は、キーワードの有無に応じた初期値に追従する
      merged.sort = defaultSort(normalizeQuery(merged.q))
    }
    let next = normalizeSearchState(merged)
    if (patch.page === undefined && !hasSameConditions(current, next)) {
      next = { ...next, page: 1 }
    }
    const nextSearch = toSearchString(next)
    if (nextSearch !== toSearchString(current)) pushSearch(nextSearch)
  }, [])

  const [keyword, setKeyword] = useState(state.q)
  const [syncedQuery, setSyncedQuery] = useState(state.q)
  if (syncedQuery !== state.q) {
    // 戻る・進むなどでURLのキーワードが変わったら、入力欄も合わせる
    setSyncedQuery(state.q)
    setKeyword(state.q)
  }

  const commitKeyword = useCallback(() => commit({ q: keyword }), [commit, keyword])

  return { state, commit, keyword, setKeyword, commitKeyword }
}
