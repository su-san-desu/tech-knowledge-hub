import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { useCallback } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { useRemoteData } from './useRemoteData'

afterEach(cleanup)

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useRemoteData', () => {
  it('取得中から成功へ遷移する', async () => {
    const request = deferred<string>()
    const load = () => request.promise
    const { result } = renderHook(() => useRemoteData(load))
    expect(result.current).toMatchObject({ status: 'loading', data: undefined })

    await act(async () => request.resolve('A'))

    expect(result.current).toMatchObject({ status: 'success', data: 'A' })
  })

  it('loadが同期的に例外を投げても、error状態になる', async () => {
    const load = () => {
      throw new Error('sync boom')
    }
    const { result } = renderHook(() => useRemoteData<string>(load))

    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current).toMatchObject({ error: new Error('sync boom') })
  })

  it('失敗時は成功済みのデータを残し、再試行できる', async () => {
    let call = 0
    const { result, rerender } = renderHook(
      ({ key }) =>
        useRemoteData(
          useCallback(async () => {
            call += 1
            if (call === 2) throw new Error(`boom ${key}`)
            return `data${call}`
          }, [key]),
        ),
      { initialProps: { key: 1 } },
    )
    await waitFor(() => expect(result.current.status).toBe('success'))

    rerender({ key: 2 })
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.data).toBe('data1')

    act(() => result.current.reload())
    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.data).toBe('data3')
  })

  it('古いリクエストの応答で、新しい条件の表示を上書きしない', async () => {
    const first = deferred<string>()
    const second = deferred<string>()
    const requests: Record<number, Promise<string>> = {
      1: first.promise,
      2: second.promise,
    }
    const { result, rerender } = renderHook(
      ({ key }) =>
        useRemoteData(useCallback(() => requests[key], [key])),
      { initialProps: { key: 1 } },
    )

    rerender({ key: 2 })
    await act(async () => second.resolve('new'))
    await act(async () => first.resolve('old'))

    expect(result.current).toMatchObject({ status: 'success', data: 'new' })
  })
})
