// Browser module: 右侧栏「会话透镜」面板。
//
// 数据来自宿主侧 exact 路由 /session-lens/api/*，这里只做展示与交互。
window.__ModuleLoader__.load({
  id: 'dsh-session-lens',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement

    const NS = 'sessionLens'
    const API = '/session-lens/api/'
    const TAB_KIND = 'session-lens'
    const TAB_ID = 'dsh-session-lens'
    const FOLLOW_KEY = 'dsh-session-lens.follow'

    const ROLES = ['用户', '助手', '思考', '工具调用', '工具结果', '标题']
    const ROLE_CLASS = {
      用户: 'sl-role-u',
      助手: 'sl-role-a',
      思考: 'sl-role-r',
      工具调用: 'sl-role-tc',
      工具结果: 'sl-role-tr',
      标题: 'sl-role-t',
    }

    const zh = {
      title: '会话透镜',
      ph: '搜索全部会话里的原文…',
      empty: '输入文字开始搜索',
      emptyHint: 'SQLite FTS5 trigram 索引，中文整句、跨工作区、含归档会话',
      searching: '搜索中…',
      noResult: '没有找到',
      noResultHint: '试试更短的词，或打开「模糊」；归档筛选默认包含全部。',
      fallbackHint: '原串无匹配，已放宽为「{used}」',
      fuzzyHint: '已使用模糊匹配',
      all: '全部',
      active: '未归档',
      archivedOnly: '仅归档',
      fuzzy: '模糊',
      jump: '打开',
      total: '{n} 处 · {s} 个会话',
      scan: '索引 {n} 个会话 / {m} 条消息 · {ms}ms',
      truncated: '已截断，共 {n} 处',
      turnStep: '第 {t} 轮 / 第 {s} 步',
      turnOnly: '第 {t} 轮',
      outsideTurn: '轮次外',
      guide: '会话透镜',
      guideHint: '跨全部工作区、含归档会话的全文检索；支持中文子串与模糊匹配。',
      dblHint: '双击打开该会话并滚到对应轮次；归档会话会自动恢复。',
      noticeArchived: '该会话已归档，已自动恢复并打开。',
      noticeLoading: '会话列表还在加载，稍后再试',
      noticeUnavailable: '该会话当前不可用（可能已被删除）',
      noticeNoTurn: '已打开会话；这条命中在轮次之外（如标题），无法滚动定位',
      restoreFailed: '归档会话恢复失败，请稍后再试',
    }
    const en = {
      title: 'Session Lens',
      ph: 'Search text across all sessions…',
      empty: 'Type to start searching',
      emptyHint: 'SQLite FTS5 trigram index — CJK sentences, all workspaces, archived sessions included',
      searching: 'Searching…',
      noResult: 'No matches',
      noResultHint: 'Try a shorter phrase, or enable Fuzzy; archived filter defaults to All.',
      fallbackHint: 'No exact match; relaxed to "{used}"',
      fuzzyHint: 'Fuzzy matching used',
      all: 'All',
      active: 'Active',
      archivedOnly: 'Archived',
      fuzzy: 'Fuzzy',
      jump: 'Open',
      total: '{n} hits · {s} sessions',
      scan: 'Indexed {n} sessions / {m} messages · {ms}ms',
      truncated: 'Truncated, {n} hits total',
      turnStep: 'turn {t} / step {s}',
      turnOnly: 'turn {t}',
      outsideTurn: 'outside turn',
      guide: 'Session Lens',
      guideHint: 'Full-text search across every workspace and archived session; CJK substrings and fuzzy matching.',
      dblHint: 'Double-click to open the session and scroll to that turn; archived sessions are restored automatically.',
      noticeArchived: 'That session was archived; it has been restored and opened.',
      noticeLoading: 'The session list is still loading, try again shortly',
      noticeUnavailable: 'That session is unavailable (it may have been deleted)',
      noticeNoTurn: 'Session opened; this hit sits outside a turn (e.g. a title), so there is nothing to scroll to',
      restoreFailed: 'Failed to restore the archived session, try again later',
    }

    function fmt(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (m, k) => (values[k] !== undefined ? String(values[k]) : m))
    }

    async function api(action, params, signal) {
      const qs = new URLSearchParams()
      for (const [k, v] of Object.entries(params ?? {})) {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
      }
      const res = await fetch(API + action + (qs.toString() === '' ? '' : '?' + qs.toString()), { signal })
      const body = await res.json()
      if (!res.ok || body.ok !== true) throw new Error(body.error ?? 'HTTP ' + res.status)
      return body
    }

    function renderSnippet(text, query) {
      if (query === '') return text
      const lowerText = text.toLowerCase()
      const lowerQuery = query.toLowerCase()
      const out = []
      let from = 0
      let at = lowerText.indexOf(lowerQuery, from)
      let key = 0
      while (at >= 0) {
        if (at > from) out.push(h('span', { key: 'p' + key++ }, text.slice(from, at)))
        out.push(h('mark', { key: 'm' + key++, className: 'sl-mark' }, text.slice(at, at + query.length)))
        from = at + query.length
        at = lowerText.indexOf(lowerQuery, from)
      }
      if (from < text.length) out.push(h('span', { key: 'p' + key++ }, text.slice(from)))
      return out.length === 0 ? text : out
    }

    const panelStore = {
      query: '',
      role: '',
      archived: 'all',
      fuzzy: false,
      state: { status: 'idle', result: null, error: null },
      active: 0,
      notice: '',
      cacheKey: null,
      follow: readFollow(),
    }

    function readFollow() {
      try {
        return window.localStorage.getItem(FOLLOW_KEY) === '1'
      } catch {
        return false
      }
    }

    function writeFollow(value) {
      panelStore.follow = value
      try {
        if (value) window.localStorage.setItem(FOLLOW_KEY, '1')
        else window.localStorage.removeItem(FOLLOW_KEY)
      } catch {
        /* 隐私模式等场景下只保留本次运行的记忆 */
      }
    }

    function Panel({ t, nav }) {
      const [query, setQueryState] = React.useState(panelStore.query)
      const [role, setRoleState] = React.useState(panelStore.role)
      const [archived, setArchivedState] = React.useState(panelStore.archived)
      const [fuzzy, setFuzzyState] = React.useState(panelStore.fuzzy)
      const [state, setStateRaw] = React.useState(panelStore.state)
      const [active, setActiveState] = React.useState(panelStore.active)
      const [notice, setNoticeRaw] = React.useState(panelStore.notice)
      const inputRef = React.useRef(null)
      const abortRef = React.useRef(null)

      const setQuery = (v) => { panelStore.query = v; setQueryState(v) }
      const setRole = (v) => { panelStore.role = v; setRoleState(v) }
      const setArchived = (v) => { panelStore.archived = v; setArchivedState(v) }
      const setFuzzy = (v) => { panelStore.fuzzy = v; setFuzzyState(v) }
      const setActive = (v) => {
        const next = typeof v === 'function' ? v(panelStore.active) : v
        panelStore.active = next
        setActiveState(next)
      }
      const setNotice = (v) => { panelStore.notice = v; setNoticeRaw(v) }
      const setState = (v) => {
        const next = typeof v === 'function' ? v(panelStore.state) : v
        panelStore.state = next
        setStateRaw(next)
      }

      React.useEffect(() => {
        nav.markOpen()
        if (inputRef.current !== null) inputRef.current.focus()
      }, [])

      React.useEffect(() => {
        const q = query.trim()
        if (q === '') {
          setState({ status: 'idle', result: null, error: null })
          return undefined
        }
        const cacheKey = q + '\u0000' + role + '\u0000' + archived + '\u0000' + (fuzzy ? '1' : '0')
        const cached = panelStore.cacheKey === cacheKey ? panelStore.state : null
        if (cached !== null && cached.status === 'ok') {
          setState(cached)
          return undefined
        }
        const timer = setTimeout(() => {
          setNotice('')
          abortRef.current?.abort()
          const controller = new AbortController()
          abortRef.current = controller
          setState((s) => ({ ...s, status: 'searching' }))
          api('search', { q, roles: role, archived, fuzzy: fuzzy ? '1' : '', limit: 300, context: 120 }, controller.signal)
            .then((body) => {
              if (!controller.signal.aborted) {
                setState({ status: 'ok', result: body, error: null })
                panelStore.cacheKey = cacheKey
                setActive(0)
              }
            })
            .catch((error) => {
              if (!controller.signal.aborted) setState({ status: 'error', result: null, error: String(error.message ?? error) })
            })
        }, 260)
        return () => clearTimeout(timer)
      }, [query, role, archived, fuzzy])

      const results = state.result?.results ?? []

      const onKeyDown = (event) => {
        if (results.length === 0) return
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setActive((i) => Math.min(results.length - 1, i + 1))
        } else if (event.key === 'ArrowUp') {
          event.preventDefault()
          setActive((i) => Math.max(0, i - 1))
        } else if (event.key === 'Enter') {
          event.preventDefault()
          void jumpTo(results[active])
        }
      }

      const jumpTo = async (hit) => {
        if (hit === undefined) return
        // 用命中消息的原文片段定位。模糊搜索时 query 本身可能并不在消息里
        //（例如「企业薇信」实际命中「企业微信」），传 query 会选错同一轮里的行。
        const needle = String(hit.snippet ?? '').replace(/^…+/, '').replace(/…+$/, '').trim() || query
        const outcome = await nav.openSession(hit, needle)
        if (outcome === 'archived') {
          setNotice(t('noticeArchived'))
          return
        }
        if (outcome !== true) {
          setNotice(outcome === 'loading' ? t('noticeLoading') : t('restoreFailed'))
          return
        }
        setNotice(hit.turn > 0 ? '' : t('noticeNoTurn'))
      }

      const roleCounts = React.useMemo(() => {
        const map = new Map()
        for (const r of results) map.set(r.role, (map.get(r.role) ?? 0) + 1)
        return map
      }, [results])

      return h('div', { className: 'sl-root' },
        h('div', { className: 'sl-searchwrap' },
          h('div', { className: 'sl-searchbox' },
            h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', className: 'sl-searchicon' },
              h('circle', { cx: 7, cy: 7, r: 4.6, stroke: 'currentColor', strokeWidth: 1.5 }),
              h('path', { d: 'M10.6 10.6L14 14', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' })),
            h('input', {
              ref: inputRef,
              className: 'sl-input',
              value: query,
              placeholder: t('ph'),
              onChange: (e) => setQuery(e.target.value),
              onKeyDown,
              spellCheck: false,
            }),
            query !== '' ? h('button', {
              className: 'sl-clear',
              onClick: () => { setQuery(''); if (inputRef.current !== null) inputRef.current.focus() },
              title: '清空',
            }, '✕') : null,
          ),
        ),
        h('div', { className: 'sl-filters' },
          [['all', t('all')], ['exclude', t('active')], ['only', t('archivedOnly')]].map(([value, label]) =>
            h('button', {
              key: value,
              className: 'sl-chip' + (archived === value ? ' sl-chip-on' : ''),
              onClick: () => setArchived(value),
            }, label, value === 'all' && state.status === 'ok' ? h('span', { className: 'sl-chipn' }, String(state.result.total)) : null),
          ),
          h('span', { className: 'sl-sep' }),
          ROLES.map((r) =>
            h('button', {
              key: r,
              className: 'sl-chip' + (role === r ? ' sl-chip-on' : ''),
              onClick: () => setRole(role === r ? '' : r),
            }, r, h('span', { className: 'sl-chipn' }, String(roleCounts.get(r) ?? 0))),
          ),
          h('button', {
            className: 'sl-chip sl-fuzzy' + (fuzzy ? ' sl-chip-on' : ''),
            onClick: () => setFuzzy(!fuzzy),
            title: '开启后，整串无结果时按子序列/容错匹配',
          }, t('fuzzy')),
        ),
        h('div', { className: 'sl-results' },
          state.status === 'idle' ? h('div', { className: 'sl-empty' },
            h('div', { className: 'sl-empty-title' }, t('empty')),
            h('div', { className: 'sl-empty-hint' }, t('emptyHint')),
          ) : null,
          state.status === 'searching' ? h('div', { className: 'sl-empty' }, h('div', { className: 'sl-empty-title' }, t('searching'))) : null,
          state.status === 'error' ? h('div', { className: 'sl-empty' }, h('div', { className: 'sl-empty-title' }, state.error)) : null,
          state.status === 'ok' && results.length === 0 ? h('div', { className: 'sl-empty' },
            h('div', { className: 'sl-empty-title' }, t('noResult')),
            h('div', { className: 'sl-empty-hint' }, t('noResultHint')),
          ) : null,
          state.status === 'ok' && results.length > 0 ? renderGroups(results, active, state.result.effectiveQuery ?? query, t, setActive, jumpTo) : null,
        ),
        state.status === 'ok' && state.result.fuzzyUsed ? h('div', { className: 'sl-notice' }, t('fuzzyHint')) : null,
        state.status === 'ok' && state.result.fallback !== null
          ? h('div', { className: 'sl-notice' }, fmt(t('fallbackHint'), { used: state.result.fallback.used }))
          : null,
        notice !== '' ? h('div', { className: 'sl-notice' }, notice) : null,
        state.status === 'ok' ? h('div', { className: 'sl-foot' },
          h('span', null, fmt(t('total'), { n: state.result.total, s: state.result.sessions })),
          state.result.truncated ? h('span', { className: 'sl-warn' }, fmt(t('truncated'), { n: state.result.total })) : null,
          h('span', { className: 'sl-sp' }),
          h('span', null, fmt(t('scan'), { n: state.result.stats.indexedSessions, m: state.result.stats.indexedMessages, ms: state.result.stats.totalMs })),
        ) : null,
      )
    }

    function renderGroups(results, active, query, t, setActive, jumpTo) {
      const groups = []
      let current = null
      results.forEach((hit, index) => {
        if (current === null || current.id !== hit.sessionId) {
          current = { id: hit.sessionId, hit, items: [] }
          groups.push(current)
        }
        current.items.push({ hit, index })
      })
      return groups.map((group) =>
        h('div', { key: group.id, className: 'sl-group' },
          h('div', { className: 'sl-ghead' },
            h('span', { className: 'sl-gdot' }),
            h('span', { className: 'sl-gtitle', title: group.hit.sessionTitle }, group.hit.sessionTitle),
            h('span', { className: 'sl-gcount' }, String(group.items.length)),
          ),
          h('div', { className: 'sl-gsub' }, h('span', { className: 'sl-cwd' }, group.hit.cwd ?? '?')),
          group.items.map(({ hit, index }) =>
            h('div', {
              key: hit.sessionId + '#' + hit.seq + '#' + index,
              className: 'sl-hit' + (index === active ? ' sl-hit-on' : ''),
              onMouseEnter: () => setActive(index),
              onDoubleClick: () => { void jumpTo(hit) },
              title: t('dblHint'),
            },
              h('div', { className: 'sl-hrow' },
                h('span', { className: 'sl-seq' }, '#' + hit.seq),
                h('span', { className: 'sl-pos' }, hit.turn > 0
                  ? (hit.step > 0 ? fmt(t('turnStep'), { t: hit.turn, s: hit.step }) : fmt(t('turnOnly'), { t: hit.turn }))
                  : t('outsideTurn')),
                h('span', { className: 'sl-role ' + (ROLE_CLASS[hit.role] ?? '') }, hit.role),
              ),
              h('div', { className: 'sl-snip' }, renderSnippet(hit.snippet, query)),
            ),
          ),
        ),
      )
    }

    function EntryButton({ open, t }) {
      return h('button', { className: 'sl-entry', title: t('title'), onClick: () => open() },
        h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none' },
          h('circle', { cx: 7, cy: 7, r: 4.6, stroke: 'currentColor', strokeWidth: 1.5 }),
          h('path', { d: 'M10.6 10.6L14 14', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' })))
    }

    function Guide({ t }) {
      return h('div', { className: 'sl-guide' },
        h('div', { className: 'sl-guide-title' }, t('guide')),
        h('div', { className: 'sl-guide-hint' }, t('guideHint')),
      )
    }

    const css = `
.sl-root { display:flex; flex-direction:column; height:100%; min-height:0; background:var(--dsw-alias-bg-layer-1); }
.sl-searchwrap { padding:10px 12px 0; flex:none; }
.sl-searchbox { display:flex; align-items:center; gap:8px; height:36px; padding:0 10px; background:var(--dsw-alias-bg-base); border:1px solid var(--dsw-alias-border-l2); border-radius:9px; }
.sl-searchbox:focus-within { border-color:var(--dsw-static-deepseek-450); box-shadow:0 0 0 3px rgba(86,134,254,.12); }
.sl-searchicon { color:var(--dsw-alias-label-caption); flex:none; }
.sl-input { flex:1; min-width:0; background:transparent; border:0; outline:0; color:var(--dsw-alias-label-primary); font-size:13px; font-family:inherit; }
.sl-input::placeholder { color:var(--dsw-alias-label-caption); }
.sl-clear { border:0; background:transparent; color:var(--dsw-alias-label-caption); cursor:pointer; font-size:11px; padding:2px 4px; border-radius:4px; }
.sl-clear:hover { background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-label-secondary); }
.sl-filters { display:flex; gap:6px; padding:9px 12px 0; flex-wrap:wrap; flex:none; align-items:center; }
.sl-chip { display:inline-flex; align-items:center; gap:5px; height:25px; padding:0 9px; border-radius:7px; border:1px solid var(--dsw-alias-border-l1); background:transparent; color:var(--dsw-alias-label-tertiary); font-size:12px; font-family:inherit; cursor:pointer; }
.sl-chip:hover { background:var(--dsw-alias-interactive-bg-hover); }
.sl-chip-on { background:rgba(86,134,254,.16); border-color:rgba(86,134,254,.4); color:var(--dsw-static-deepseek-300); }
.sl-chipn { font-size:10.5px; color:var(--dsw-alias-label-caption); }
.sl-sep { width:1px; height:16px; background:var(--dsw-alias-border-l1); margin:0 2px; }
.sl-fuzzy { margin-left:auto; }
.sl-results { flex:1; min-height:0; overflow:auto; padding:12px 12px 4px; }
.sl-empty { display:flex; flex-direction:column; align-items:center; justify-content:center; height:100%; gap:7px; }
.sl-empty-title { font-size:12.5px; color:var(--dsw-alias-label-tertiary); }
.sl-empty-hint { font-size:11.5px; color:var(--dsw-alias-label-caption); }
.sl-group { margin-bottom:14px; }
.sl-ghead { display:flex; align-items:center; gap:7px; padding:2px 2px 4px; }
.sl-gdot { width:6px; height:6px; border-radius:50%; background:var(--dsw-static-deepseek-450); flex:none; }
.sl-gtitle { font-size:12.5px; font-weight:600; color:var(--dsw-alias-label-primary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sl-gcount { margin-left:auto; font-size:11px; color:var(--dsw-alias-label-caption); flex:none; }
.sl-gsub { padding:0 2px 6px 15px; font-size:10.5px; color:var(--dsw-alias-label-caption); }
.sl-cwd { font-family:var(--ds-font-family-code,monospace); }
.sl-hit { background:var(--dsw-alias-bg-base); border:1px solid var(--dsw-alias-border-l1); border-radius:8px; padding:8px 10px; margin:0 0 6px 15px; cursor:pointer; }
.sl-hit:hover { border-color:var(--dsw-alias-border-l3); }
.sl-hit-on { border-color:rgba(86,134,254,.5); background:#191c26; }
.sl-hrow { display:flex; align-items:center; gap:7px; margin-bottom:4px; }
.sl-seq { font-family:var(--ds-font-family-code,monospace); font-size:10.5px; color:var(--dsw-alias-label-caption); }
.sl-pos { font-size:10.5px; color:var(--dsw-alias-label-tertiary); background:var(--dsw-alias-interactive-bg-hover); border-radius:4px; padding:1px 5px; }
.sl-role { font-size:10.5px; padding:1px 6px; border-radius:4px; font-weight:500; }
.sl-role-u { background:rgba(86,134,254,.16); color:#b7c8fe; }
.sl-role-a { background:rgba(78,209,126,.13); color:#7fe3a0; }
.sl-role-r { background:rgba(247,173,49,.13); color:#f2c078; }
.sl-role-tc { background:rgba(255,255,255,.07); color:#adb2b8; }
.sl-role-tr { background:rgba(255,255,255,.045); color:#81858c; }
.sl-role-t { background:rgba(255,255,255,.06); color:#cfd3d6; }
.sl-snip { font-size:12.5px; line-height:1.6; color:var(--dsw-alias-label-secondary); display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.sl-mark { background:rgba(86,134,254,.28); color:#d3e2ff; border-radius:3px; padding:0 2px; }
.sl-foot { flex:none; display:flex; align-items:center; gap:10px; height:32px; padding:0 12px; border-top:1px solid var(--dsw-alias-border-l1); font-size:10.5px; color:var(--dsw-alias-label-caption); }
.sl-sp { flex:1; }
.sl-warn { color:var(--dsw-static-amber-400); }
[data-session-lens-hit] { animation: sl-hit-pulse 2.4s ease-out; }
@keyframes sl-hit-pulse {
  0%, 55% { box-shadow: 0 0 0 2px var(--dsw-static-deepseek-450), 0 0 14px rgba(86,134,254,.4); border-radius: 8px; }
  100% { box-shadow: none; border-radius: 8px; }
}
.sl-notice { flex:none; margin:0 12px 8px; padding:7px 10px; border-radius:7px; background:rgba(247,173,49,.12); border:1px solid rgba(247,173,49,.28); color:var(--dsw-static-amber-400); font-size:11.5px; line-height:1.5; }
.sl-entry { display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-tertiary); cursor:pointer; }
.sl-entry:hover { background:var(--dsw-alias-button-ghost-active-fill); color:var(--dsw-alias-label-primary); }
.sl-guide { padding:18px; }
.sl-guide-title { font-size:13px; font-weight:600; color:var(--dsw-alias-label-primary); margin-bottom:6px; }
.sl-guide-hint { font-size:12px; color:var(--dsw-alias-label-tertiary); line-height:1.6; }
`

    function injectStyle() {
      const id = 'dsh-session-lens-style'
      if (document.getElementById(id) !== null) return
      const style = document.createElement('style')
      style.id = id
      style.textContent = css
      document.head.appendChild(style)
    }

    const inject = ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight', 'uiWorkspace', 'sessions', 'workspaces']

    function apply(ctx) {
      injectStyle()

      // 记录侧栏的展开状态。DSH 的右侧栏是每个会话一份布局；
      // isExpanded() 没有事件订阅，因此用轻量轮询捕捉“用户手动收起”。
      let sidebarExpanded = false
      let lastSessionChangeAt = Date.now()
      let lastOpenAttemptAt = 0

      const nav = {
        /** 面板一旦打开就记住“跟随会话”，下次切换会话时自动重开。 */
        markOpen() {
          writeFollow(true)
        },

        /** 顶部入口：打开面板，并开启跨会话跟随。 */
        openLens() {
          writeFollow(true)
          ctx.sidebarRight.openTab(TAB_KIND, {})
        },

        linkState(sessionId) {
          const workspaces = ctx.workspaces.list.getSnapshot()
          const sessions = ctx.sessions.list.getSnapshot()
          if (workspaces.state === 'error') return 'unavailable'
          if (sessions.phase === 'pending' || workspaces.phase === 'pending') return 'loading'
          if (workspaces.archivedSessionIds.includes(sessionId)) return 'archived'
          if (!sessions.ids.includes(sessionId)) return 'unavailable'
          return 'available'
        },

        /**
         * 打开命中会话。归档会话先 unarchive，再 openSession。
         * @returns {'archived'|true|'loading'|'unavailable'|'restoreFailed'}
         */
        async openSession(hit, query) {
          const state = this.linkState(hit.sessionId)
          if (state === 'loading') return 'loading'
          if (state === 'unavailable') return 'unavailable'
          const wasArchived = state === 'archived'
          if (wasArchived) {
            try {
              await ctx.uiWorkspace.unarchiveSession(hit.sessionId)
            } catch (error) {
              console.warn('session-lens: unarchive failed', error)
              return 'restoreFailed'
            }
          }
          try {
            // 双击命中代表用户正在使用透镜；切到新会话后也应继续显示侧栏。
            writeFollow(true)
            ctx.uiWorkspace.openSession(hit.sessionId)
            // openSession 只负责替换主视图；必须等 store 里的 mainView 真正切到新会话，
            // 否则会误点上一个会话的“加载更早”/轮次导航。
            const startedAt = Date.now()
            const waitForActiveSession = () => {
              const byId = ctx.sessions.list.getSnapshot().byId ?? {}
              const active = Object.values(byId).find((row) => (row.retainedBy?.mainView ?? 0) > 0)
              if (active?.id === hit.sessionId || Date.now() - startedAt > 6000) {
                setTimeout(() => this.revealTurn(hit.turn, query, hit.role), 120)
                return
              }
              setTimeout(waitForActiveSession, 100)
            }
            waitForActiveSession()
            return wasArchived ? 'archived' : true
          } catch (error) {
            console.warn('session-lens: open session failed', error)
            return 'unavailable'
          }
        },

        revealTurn(turn, needle, role) {
          if (!Number.isSafeInteger(turn) || turn <= 0) return
          const selector = '[data-chat-turn="' + turn + '"]'

          const pick = (rows) => {
            if (rows.length === 0) return null
            // DSH 的 flowItem 上带 data-chat-flow-kind，可区分一轮里的用户消息、
            // 助手回复、工具过程和用量统计，避免按文本长度误选到“用量”行。
            const kind = (row) => row.getAttribute('data-chat-flow-kind') ?? ''
            let pool = rows
            if (role === '用户') {
              const users = rows.filter((row) => kind(row) === 'user')
              if (users.length > 0) pool = users
            } else if (role === '助手') {
              const assistants = rows.filter((row) => kind(row).startsWith('assistant'))
              if (assistants.length > 0) pool = assistants
            }
            const normal = (value) => String(value ?? '').replace(/\s+/g, ' ').toLowerCase().trim()
            if (typeof needle === 'string' && needle !== '') {
              const wanted = normal(needle)
              const hits = pool.filter((row) => normal(row.textContent).includes(wanted))
              if (hits.length > 0) {
                return hits.reduce((best, row) => (row.textContent.length > best.textContent.length ? row : best), hits[0])
              }
            }
            // 模糊查询的 snippet 可能带省略号/换行，匹配不到时取内容最长的一行。
            return pool.reduce((best, row) => (row.textContent.length > best.textContent.length ? row : best), pool[0])
          }

          const locate = (row, keyword) => {
            if (typeof keyword !== 'string' || keyword === '') return { rect: row.getBoundingClientRect(), target: row }
            const lowered = keyword.toLowerCase()
            const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
            for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
              const text = node.nodeValue ?? ''
              const at = text.toLowerCase().indexOf(lowered)
              if (at < 0) continue
              const range = document.createRange()
              range.setStart(node, at)
              range.setEnd(node, at + keyword.length)
              const rect = range.getBoundingClientRect()
              if (rect.height > 0) {
                const host = node.parentElement ?? row
                return { rect, target: host }
              }
            }
            return { rect: row.getBoundingClientRect(), target: row }
          }

          const land = (row) => {
            const { rect, target } = locate(row, needle)
            const scroller = row.closest('[data-conversation-scroll]')
            if (scroller !== null) {
              // 先模拟一次向上滚轮意图，让聊天视图退出“跟随底部”状态；
              // 否则 programmatic scrollTo 会被 follow-tail 立刻拉回最后一条消息。
              try {
                scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -40, bubbles: true, cancelable: true }))
              } catch {}
              const box = scroller.getBoundingClientRect()
              // 以整条消息的顶部为锚点，避免命中词在消息中段时开头被裁掉。
              const rowTop = row.getBoundingClientRect().top
              const want = rowTop - box.top - box.height * 0.2
              const next = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, scroller.scrollTop + want))
              const distance = Math.abs(next - scroller.scrollTop)
              scroller.scrollTo({ top: next, behavior: distance > box.height * 0.5 ? 'auto' : 'smooth' })
              // 平滑滚动/虚拟列表回收偶尔会留下几像素误差；若消息顶部被裁切，补一次精确校正。
              requestAnimationFrame(() => {
                const liveBox = scroller.getBoundingClientRect()
                const liveRow = row.getBoundingClientRect()
                const clipped = liveBox.top + 8 - liveRow.top
                if (clipped > 0) scroller.scrollTop = Math.max(0, scroller.scrollTop - clipped)
              })
            } else {
              row.scrollIntoView({ block: 'center', behavior: 'smooth' })
            }
            target.setAttribute('data-session-lens-hit', '')
            setTimeout(() => target.removeAttribute('data-session-lens-hit'), 2600)
          }

          const findRows = () => {
            const scrollers = [...document.querySelectorAll('[data-conversation-scroll]')]
              .filter((el) => el instanceof HTMLElement && el.offsetParent !== null && el.getBoundingClientRect().height > 0)
            const roots = scrollers.length > 0 ? scrollers : [document]
            const out = []
            for (const root of roots) {
              for (const row of root.querySelectorAll(selector)) {
                if (!(row instanceof HTMLElement)) continue
                if (row.hasAttribute('hidden') || row.closest('[hidden]') !== null) continue
                if (row.getBoundingClientRect().height <= 0) continue
                out.push(row)
              }
            }
            return out
          }

          const visibleScroller = () => {
            const all = [...document.querySelectorAll('[data-conversation-scroll]')]
            return all.find((el) => el instanceof HTMLElement && el.offsetParent !== null && el.getBoundingClientRect().height > 0) ?? null
          }

          const seekByEstimate = () => {
            const scroller = visibleScroller()
            if (scroller === null) return false
            const rows = [...scroller.querySelectorAll('[data-chat-turn]')]
            if (rows.length === 0) return false
            let sumHeight = 0
            let counted = 0
            let maxTurnSeen = 0
            for (const el of rows) {
              const rect = el.getBoundingClientRect()
              const t = Number(el.getAttribute('data-chat-turn'))
              if (rect.height <= 0 || !Number.isSafeInteger(t)) continue
              sumHeight += rect.height
              counted += 1
              if (t > maxTurnSeen) maxTurnSeen = t
            }
            if (counted === 0) return false
            const avgRow = sumHeight / counted
            const estimatedTotal = Math.max(maxTurnSeen, Math.round(scroller.scrollHeight / Math.max(1, avgRow)))
            const ratio = Math.min(1, Math.max(0, turn / estimatedTotal))
            const target = Math.max(0, (scroller.scrollHeight - scroller.clientHeight) * ratio)
            if (Math.abs(target - scroller.scrollTop) < 40) return false
            scroller.scrollTo({ top: target, behavior: 'auto' })
            return true
          }

          // DSH 的轮次导航按钮会按需加载未挂载的历史轮次；先点它，
          // 比按高度估算可靠得多（虚拟列表只挂载当前窗口附近的轮次）。
          const activateTurnNavigation = () => {
            const patterns = [
              new RegExp('第\\s*' + turn + '\\s*轮'),
              new RegExp('\\bturn\\s*' + turn + '\\b', 'i'),
              new RegExp('\\brunde\\s*' + turn + '\\b', 'i'),
              new RegExp('ターン\\s*' + turn + '\\b'),
              new RegExp('\\bturno\\s*' + turn + '\\b', 'i'),
              new RegExp('\\btour\\s*' + turn + '\\b', 'i'),
              new RegExp('\\bход\\s*' + turn + '\\b', 'i'),
            ]
            const candidates = [...document.querySelectorAll('button[aria-label]')]
            const button = candidates.find((el) => {
              if (!(el instanceof HTMLElement) || el.offsetParent === null) return false
              const label = el.getAttribute('aria-label') ?? ''
              return patterns.some((pattern) => pattern.test(label))
            })
            if (button === undefined) return false
            button.click()
            return true
          }

          const immediate = pick(findRows())
          if (immediate !== null) {
            land(immediate)
            return
          }

          const loadEarlierButton = () => [...document.querySelectorAll('button')].find((el) => {
            if (!(el instanceof HTMLElement) || el.offsetParent === null) return false
            const text = (el.textContent ?? '').trim()
            return text === '加载更早' || /load earlier/i.test(text)
          })

          let settled = false
          let attempts = 0
          let timer = null
          let observer = null
          let seeker = null
          const stop = () => {
            settled = true
            if (timer !== null) clearTimeout(timer)
            if (seeker !== null) clearInterval(seeker)
            if (observer !== null) observer.disconnect()
          }
          const finish = (row) => {
            if (settled) return
            stop()
            land(row)
          }
          const attempt = () => {
            if (settled) return
            const row = pick(findRows())
            if (row !== null) {
              finish(row)
              return
            }
            if (attempts >= 24) {
              stop()
              return
            }
            attempts += 1
            const button = loadEarlierButton()
            if (button !== undefined) {
              button.click()
              timer = setTimeout(attempt, 450)
              return
            }
            if (attempts <= 2 && activateTurnNavigation()) {
              timer = setTimeout(attempt, 450)
              return
            }
            if (attempts === 1) seekByEstimate()
            timer = setTimeout(attempt, 500)
          }
          observer = new MutationObserver(attempt)
          observer.observe(document.body, { childList: true, subtree: true })
          seeker = setInterval(() => {
            if (!settled && attempts % 6 === 0) seekByEstimate()
          }, 700)
          timer = setTimeout(stop, 15000)
          attempt()
        },
      }

      // ---- 跨会话跟随 ----------------------------------------------------
      // DSH 的右侧栏布局是「每个会话一份」的。keepMounted 只保留旧会话的
      // React body，不会替新会话创建 tab；所以这里监听当前会话变化，在
      // 新会话的 side store 被 slot runtime adopt 后重开同一个 tab。
      const lensTabExists = (sessionId) => ctx.sidebarRight.openTabs.getSnapshot()
        .some((tab) => tab.sessionId === sessionId && tab.kind === TAB_KIND)
      let followTimer = null
      let followToken = 0

      const ensureLensTab = (sessionId) => {
        if (!panelStore.follow || sessionId === undefined) return
        const token = ++followToken
        let attempts = 0
        const step = () => {
          if (token !== followToken || !panelStore.follow) return
          if (ctx.sidebarRight.mounted.getSnapshot() !== sessionId) return
          lastOpenAttemptAt = Date.now()
          try {
            if (typeof ctx.sidebarRight.openTabIn === 'function') {
              ctx.sidebarRight.openTabIn(sessionId, TAB_KIND, { revealIfOpened: true })
            } else {
              ctx.sidebarRight.openTab(TAB_KIND, {})
            }
          } catch (error) {
            console.warn('session-lens: cross-session tab open failed', error)
          }
          attempts += 1
          if (!lensTabExists(sessionId) && attempts < 30) followTimer = setTimeout(step, 200)
        }
        step()
      }

      ctx.effect(() => {
        // 首次挂载只记录当前会话，不自动重开：FOLLOW_KEY 可能来自上次
        // 运行且当时侧栏已收起，启动时不应把侧栏重新弹开。
        let primed = false
        const sync = () => {
          const sessionId = ctx.sidebarRight.mounted.getSnapshot()
          if (!primed) {
            if (sessionId === undefined) return
            primed = true
            lastSessionChangeAt = Date.now()
            return
          }
          lastSessionChangeAt = Date.now()
          ensureLensTab(sessionId)
        }
        const stop = ctx.sidebarRight.mounted.subscribe(sync)
        sync()
        return () => {
          followToken += 1
          stop()
          if (followTimer !== null) clearTimeout(followTimer)
        }
      }, 'session-lens: follow across sessions')

      // 用户手动收起右侧栏，也应关闭跨会话跟随；关闭标签页由
      // registerCloseHandler 处理。轮询仅做轻量 isExpanded() 读状态。
      ctx.effect(() => {
        const timer = setInterval(() => {
          let expanded = false
          try {
            expanded = ctx.sidebarRight.isExpanded()
          } catch {
            return
          }
          if (expanded) {
            try {
              if (ctx.sidebarRight.active()?.kind === TAB_KIND && !panelStore.follow) writeFollow(true)
            } catch {
              /* no mounted surface yet */
            }
            sidebarExpanded = true
            return
          }
          if (!panelStore.follow) {
            sidebarExpanded = false
            return
          }
          if (sidebarExpanded && Date.now() - Math.max(lastSessionChangeAt, lastOpenAttemptAt) > 2000) {
            writeFollow(false)
            sidebarExpanded = false
          }
        }, 250)
        return () => clearInterval(timer)
      }, 'session-lens: follow close')

      // 用户主动关掉透镜时停止跟随；这不是会话切换造成的卸载。
      ctx.effect(() => {
        if (typeof ctx.sidebarRight.registerCloseHandler !== 'function') return () => {}
        return ctx.sidebarRight.registerCloseHandler(TAB_KIND, () => {
          writeFollow(false)
          followToken += 1
          if (followTimer !== null) clearTimeout(followTimer)
        })
      }, 'session-lens: remember close')

      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-lens: dictionaries')
      const t = ctx.locale.bind(NS)

      ctx.effect(
        () => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: TAB_KIND,
          priority: 'extension',
          keepMounted: true,
          title: () => t('title'),
        }),
        'session-lens: tab type',
      )

      ctx.effect(
        () => ctx.slots.inject('sidebar.right.pane.tab', () =>
          ctx.slots.register(
            { name: 'sidebar.right.pane.tab', key: TAB_ID, locale: NS, inject: () => ({ nav }) },
            Panel,
          ),
        ),
        'session-lens: pane body',
      )

      ctx.effect(
        () => ctx.slots.inject('conversation.session.header.utilities', () =>
          ctx.slots.register(
            {
              name: 'conversation.session.header.utilities',
              id: 'session-lens-entry',
              order: 8,
              locale: NS,
              inject: () => ({ open: () => nav.openLens() }),
            },
            (props) => h(EntryButton, props),
          ),
        ),
        'session-lens: header entry',
      )

      ctx.effect(
        () => ctx.slots.inject('sidebar.right.pane.tab.title', () =>
          ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: TAB_ID }, () => t('title')),
        ),
        'session-lens: tab title',
      )
    }

    return { apply, inject }
  },
})
