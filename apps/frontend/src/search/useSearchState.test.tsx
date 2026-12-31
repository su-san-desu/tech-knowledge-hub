import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearchState } from './useSearchState'

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('useSearchState', () => {
  it('URLを開いたときの条件を状態として扱う', () => {
    window.history.replaceState(null, '', '/?q=react&tags=a&period=all&page=2')
    const { result } = renderHook(() => useSearchState())
    expect(result.current.state).toMatchObject({
      q: 'react',
      tags: ['a'],
      period: 'all',
    })
    expect(result.current.keyword).toBe('react')
  })

  it('条件の確定でURLが変わり、履歴が1件追加される', () => {
    const pushState = vi.spyOn(window.history, 'pushState')
    const { result } = renderHook(() => useSearchState())

    act(() => result.current.commit({ period: '24h' }))

    expect(pushState).toHaveBeenCalledTimes(1)
    expect(window.location.search).toBe('?period=24h')
    expect(result.current.state.period).toBe('24h')
  })

  it('URLが変わらない確定では履歴を追加しない', () => {
    const pushState = vi.spyOn(window.history, 'pushState')
    const { result } = renderHook(() => useSearchState())

    act(() => result.current.commit({ period: '7d' }))

    expect(pushState).not.toHaveBeenCalled()
  })

  it('キーワードの入力中は履歴を追加せず、確定したときに1件追加する', () => {
    const pushState = vi.spyOn(window.history, 'pushState')
    const { result } = renderHook(() => useSearchState())

    for (const value of ['r', 're', 'rea', 'reac', 'react']) {
      act(() => result.current.setKeyword(value))
    }
    expect(pushState).not.toHaveBeenCalled()
    expect(window.location.search).toBe('')

    act(() => result.current.commitKeyword())

    expect(pushState).toHaveBeenCalledTimes(1)
    expect(window.location.search).toBe('?q=react')
  })

  it('条件を変更するとページを1ページ目に戻す', () => {
    window.history.replaceState(null, '', '/?page=4')
    const { result } = renderHook(() => useSearchState())
    expect(result.current.state.page).toBe(4)

    act(() => result.current.commit({ tags: ['a'] }))

    expect(result.current.state.page).toBe(1)
    expect(window.location.search).toBe('?tags=a')
  })

  it('ページの移動ではページを維持し、ページ指定を優先する', () => {
    const { result } = renderHook(() => useSearchState())

    act(() => result.current.commit({ page: 3 }))
    expect(result.current.state.page).toBe(3)

    act(() => result.current.commit({ period: 'all', page: 2 }))
    expect(result.current.state.page).toBe(2)
  })

  it('並び順を選んでいない間は、キーワードの有無に応じた初期値に追従する', () => {
    const { result } = renderHook(() => useSearchState())

    act(() => result.current.commit({ q: 'react' }))
    expect(result.current.state.sort).toBe('relevance')
    expect(window.location.search).toBe('?q=react')

    act(() => result.current.commit({ sort: 'likes' }))
    act(() => result.current.commit({ q: '' }))
    expect(result.current.state.sort).toBe('likes')
    expect(window.location.search).toBe('?sort=likes')
  })

  it('戻る・進むで前後の条件が復元され、入力欄も合わせる', async () => {
    const { result } = renderHook(() => useSearchState())
    act(() => result.current.commit({ q: 'react' }))
    act(() => result.current.commit({ period: 'all' }))
    expect(result.current.state).toMatchObject({ q: 'react', period: 'all' })

    act(() => window.history.back())
    await waitFor(() => expect(result.current.state.period).toBe('7d'))
    expect(result.current.state.q).toBe('react')

    act(() => window.history.back())
    await waitFor(() => expect(result.current.state.q).toBe(''))
    expect(result.current.keyword).toBe('')

    act(() => window.history.forward())
    await waitFor(() => expect(result.current.state.q).toBe('react'))
    expect(result.current.keyword).toBe('react')
  })
})
