import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, fetchArticles, fetchArticlesByIds, fetchTags } from './client'

function mockFetch(response: Response | Error | DOMException) {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error || response instanceof DOMException) throw response
    return response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function requestedUrl(fetchMock: ReturnType<typeof mockFetch>): string {
  return String((fetchMock.mock.calls[0] as unknown[])[0])
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('API client', () => {
  it('条件をクエリにして記事一覧を取得する。タグは同じキーを繰り返す', async () => {
    const body = { items: [], page: 1, pageSize: 20, totalCount: 0, lastUpdatedAt: null }
    const fetchMock = mockFetch(Response.json(body))

    const result = await fetchArticles({
      period: '24h',
      sort: 'likes',
      page: 2,
      tags: ['a', 'b'],
    })

    expect(result).toEqual(body)
    expect(requestedUrl(fetchMock)).toBe(
      '/api/articles?period=24h&sort=likes&page=2&tags=a&tags=b',
    )
  })

  it('未指定・空の条件はクエリに含めない', async () => {
    const fetchMock = mockFetch(Response.json({ tags: [], limit: 50 }))
    await fetchTags({ q: '', tagQuery: undefined })
    expect(requestedUrl(fetchMock)).toBe('/api/tags')
  })

  it('IDを指定して取得する', async () => {
    const fetchMock = mockFetch(Response.json({ items: [], missingIds: [] }))
    await fetchArticlesByIds(['x1', 'x2'])
    expect(requestedUrl(fetchMock)).toBe('/api/articles?ids=x1&ids=x2')
  })

  it('idsが空のときはリクエストせず、空の結果を返す', async () => {
    const fetchMock = mockFetch(Response.json({ items: [], missingIds: [] }))
    await expect(fetchArticlesByIds([])).resolves.toEqual({
      items: [],
      missingIds: [],
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('キーワードがあるときはpageを送らない', async () => {
    const fetchMock = mockFetch(Response.json({}))
    await fetchArticles({ q: 'react', page: 2 })
    expect(requestedUrl(fetchMock)).toBe('/api/articles?q=react')
  })

  it('空白だけのキーワードは、qを送らずpageを送る', async () => {
    const fetchMock = mockFetch(Response.json({}))
    await fetchArticles({ q: '  ', page: 2 })
    expect(requestedUrl(fetchMock)).toBe('/api/articles?page=2')
  })

  it('APIのエラー応答をApiErrorに変換する', async () => {
    mockFetch(
      Response.json(
        { error: { code: 'invalid_parameter', message: 'page が不正です' } },
        { status: 400 },
      ),
    )
    await expect(fetchArticles()).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'invalid_parameter',
      message: 'page が不正です',
    })
  })

  it('JSONでないエラー応答は、ステータスに応じたApiErrorにする', async () => {
    mockFetch(new Response('<html>bad gateway</html>', { status: 502 }))
    const error = await fetchArticles().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 502, code: 'internal_error' })
  })

  it('成功応答の本文がJSONでなければ失敗にする', async () => {
    mockFetch(new Response('not json', { status: 200 }))
    await expect(fetchArticles()).rejects.toMatchObject({
      code: 'invalid_response',
    })
  })

  it('通信エラーをApiErrorに変換する', async () => {
    mockFetch(new TypeError('Failed to fetch'))
    await expect(fetchArticles()).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
    })
  })

  it('中断はApiErrorにせずそのまま伝える', async () => {
    const controller = new AbortController()
    controller.abort()
    mockFetch(new DOMException('aborted', 'AbortError'))
    const error = await fetchArticles({}, { signal: controller.signal }).catch(
      (e: unknown) => e,
    )
    expect(error).not.toBeInstanceOf(ApiError)
    expect((error as Error).name).toBe('AbortError')
  })
})
