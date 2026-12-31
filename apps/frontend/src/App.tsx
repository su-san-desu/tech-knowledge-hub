import './App.css'
import { useSearchState } from './search/useSearchState'
import type { Period, Sort } from './api/types'

const PERIOD_LABELS: Record<Period, string> = {
  '24h': '直近24時間',
  '7d': '直近7日',
  all: '全期間',
}

const SORT_LABELS: Record<Sort, string> = {
  relevance: '関連度順',
  newest: '新着順',
  likes: 'いいね数順',
  stocks: 'ストック数順',
}

function App() {
  const { state } = useSearchState()

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-container">
          <h1 className="app-title">技術記事チェック</h1>
        </div>
      </header>
      <main className="app-main app-container">
        <h2 className="section-title">
          {state.favorites ? 'お気に入り' : '記事一覧'}
        </h2>
        <section aria-labelledby="conditions-title" className="panel">
          <h3 id="conditions-title" className="panel-title">
            検索条件
          </h3>
          <dl className="conditions">
            <dt>キーワード</dt>
            <dd>{state.q || '指定なし'}</dd>
            <dt>タグ</dt>
            <dd>{state.tags.length > 0 ? state.tags.join('、') : '指定なし'}</dd>
            <dt>期間</dt>
            <dd>{PERIOD_LABELS[state.period]}</dd>
            <dt>並び順</dt>
            <dd>{SORT_LABELS[state.sort]}</dd>
            <dt>未読のみ</dt>
            <dd>{state.unreadOnly ? 'はい' : 'いいえ'}</dd>
            <dt>ページ</dt>
            <dd>{state.page}</dd>
          </dl>
        </section>
        <p className="note">記事の一覧は今後の実装で表示します。</p>
      </main>
    </div>
  )
}

export default App
