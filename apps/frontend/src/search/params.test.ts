import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SEARCH_STATE,
  parseSearchString,
  toSearchString,
  type SearchState,
} from './params'

describe('parseSearchString', () => {
  it('クエリがなければ初期値になる', () => {
    expect(parseSearchString('')).toEqual(DEFAULT_SEARCH_STATE)
  })

  it('すべての条件を読み取る', () => {
    const state = parseSearchString(
      '?q=react%20hooks&tags=React&tags=TypeScript&period=all&sort=likes&unread=1&favorites=1',
    )
    expect(state).toEqual({
      q: 'react hooks',
      tags: ['React', 'TypeScript'],
      period: 'all',
      sort: 'likes',
      page: 1,
      unreadOnly: true,
      favorites: true,
    })
  })

  it('不正な値は、その項目だけ初期値に戻す', () => {
    const state = parseSearchString(
      '?period=foo&sort=oldest&page=0&unread=yes&favorites=true&tags=&tags=%20&tags=ok&tags=ok',
    )
    expect(state).toEqual({ ...DEFAULT_SEARCH_STATE, tags: ['ok'] })
  })

  it.each(['-1', '1.5', 'abc', '', '9007199254740993'])(
    'page=%s は1ページ目に戻す',
    (page) => {
      expect(parseSearchString(`?page=${page}`).page).toBe(1)
    },
  )

  it('キーワードの前後・連続する空白を整える。空白のみは指定なしになる', () => {
    expect(parseSearchString('?q=%20%20a%20%20b%20').q).toBe('a b')
    expect(parseSearchString('?q=%20%20').q).toBe('')
  })

  it('関連度順はキーワードがあるときだけ有効で、キーワードがあるときの初期値になる', () => {
    expect(parseSearchString('?sort=relevance').sort).toBe('newest')
    expect(parseSearchString('?q=a').sort).toBe('relevance')
    expect(parseSearchString('?q=a&sort=likes').sort).toBe('likes')
  })

  it('キーワードがあるときは、APIが受け付けないページ指定を無視する', () => {
    expect(parseSearchString('?q=a&page=3').page).toBe(1)
  })
})

describe('toSearchString', () => {
  it('初期値の項目はURLに出さない', () => {
    expect(toSearchString(DEFAULT_SEARCH_STATE)).toBe('')
    expect(toSearchString({ ...DEFAULT_SEARCH_STATE, q: 'a', sort: 'relevance' })).toBe(
      '?q=a',
    )
  })

  it('タグは同じキーを繰り返す', () => {
    expect(toSearchString({ ...DEFAULT_SEARCH_STATE, tags: ['a', 'b'] })).toBe(
      '?tags=a&tags=b',
    )
  })

  it('条件とURLクエリを往復しても値が変わらない', () => {
    const states: SearchState[] = [
      DEFAULT_SEARCH_STATE,
      { ...DEFAULT_SEARCH_STATE, page: 3, period: '24h', sort: 'stocks' },
      {
        q: '日本語 & C++',
        tags: ['C++', 'a b', 'ネットワーク'],
        period: 'all',
        sort: 'likes',
        page: 1,
        unreadOnly: true,
        favorites: true,
      },
      { ...DEFAULT_SEARCH_STATE, q: 'x', sort: 'newest' },
    ]
    for (const state of states) {
      expect(parseSearchString(toSearchString(state))).toEqual(state)
    }
  })
})
