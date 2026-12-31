import { useCallback, useEffect, useState } from 'react'
import type { RemoteData } from '../api/types'

interface Outcome<T> {
  load: unknown
  attempt: number
  data?: T
  error?: Error
}

/**
 * 取得中・成功・失敗を扱うフック。`load` が変わると前のリクエストを中断して再取得する。
 * `load` は `useCallback` などで、条件が変わったときだけ変わるようにする。
 * 成功済みのデータは、再読み込み中・失敗時も `data` に残す。
 */
export function useRemoteData<T>(
  load: (signal: AbortSignal) => Promise<T>,
): RemoteData<T> & { reload: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [outcome, setOutcome] = useState<Outcome<T> | null>(null)
  const [lastData, setLastData] = useState<T | undefined>(undefined)

  useEffect(() => {
    const controller = new AbortController()
    // loadが同期的に例外を投げても、失敗としてerror状態にする
    new Promise<T>((resolve) => resolve(load(controller.signal))).then(
      (data) => {
        if (controller.signal.aborted) return
        setLastData(data)
        setOutcome({ load, attempt, data })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        setOutcome({
          load,
          attempt,
          error: error instanceof Error ? error : new Error(String(error)),
        })
      },
    )
    return () => controller.abort()
  }, [load, attempt])

  const reload = useCallback(() => setAttempt((value) => value + 1), [])

  // 現在の `load` と再試行回数に対する結果がまだなければ、取得中として扱う
  const settled =
    outcome !== null && outcome.load === load && outcome.attempt === attempt
  if (!settled) return { status: 'loading', data: lastData, reload }
  if (outcome.error) {
    return { status: 'error', data: lastData, error: outcome.error, reload }
  }
  return { status: 'success', data: outcome.data as T, reload }
}
