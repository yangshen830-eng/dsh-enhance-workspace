// dsh-enhance-workspace — Client half (browser).
//
// Loaded as a `dsh.client` module (see package.json `exports["./client"]` and
// `dsh.client.inject`). Registers a `conversation.view` tab named "工作区"
// that manages multi-root workspaces through the `/enhance-workspace` RPC:
// list, create, rename, delete, and edit the ordered root list.
window.__ModuleLoader__.load({
  id: 'dsh-enhance-workspace',
  factory: (require) => {
    const React = require('react')

    const CSS = `
.dsh-mrw-panel { width: 100%; height: 100%; min-height: 0; display: flex; flex-direction: column; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); overflow: hidden; box-sizing: border-box; font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif); }
.dsh-mrw-header { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-bottom: 1px solid var(--dsw-alias-border-l2); flex: none; }
.dsh-mrw-title { font-weight: 600; font-size: 13px; flex: 1; }
.dsh-mrw-btn { background: var(--dsw-alias-button-info-fill); color: #fff; border: none; border-radius: 5px; padding: 4px 10px; font-size: 12px; cursor: pointer; }
.dsh-mrw-btn.ghost { background: transparent; color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l2); }
.dsh-mrw-btn.danger { background: transparent; color: var(--dsw-alias-state-error-primary, #f85149); border: 1px solid var(--dsw-alias-state-error-primary, #f85149); }
.dsh-mrw-body { flex: 1; min-height: 0; overflow-y: auto; padding: 10px 12px; }
.dsh-mrw-card { border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; padding: 10px 12px; margin-bottom: 10px; background: var(--dsw-alias-bg-layer-1); }
.dsh-mrw-card-head { display: flex; align-items: center; gap: 8px; }
.dsh-mrw-name { font-weight: 600; font-size: 13px; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-mrw-roots { margin-top: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, monospace; }
.dsh-mrw-root { padding: 2px 0; display: flex; align-items: center; gap: 6px; }
.dsh-mrw-root .primary { color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); font-weight: 600; }
.dsh-mrw-empty { padding: 20px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.dsh-mrw-form { padding: 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; margin-bottom: 10px; background: var(--dsw-alias-bg-layer-1); }
.dsh-mrw-field { display: block; width: 100%; box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l2); border-radius: 5px; padding: 5px 8px; font-size: 12px; margin: 4px 0; outline: none; }
.dsh-mrw-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-mrw-error { color: var(--dsw-alias-state-error-primary, #f85149); font-size: 12px; margin: 6px 0; }
.dsh-mrw-row { display: flex; gap: 6px; align-items: center; }
`

    function apply(ctx) {
      const slots = ctx.slots
      if (slots === undefined) return
      const connection = ctx.connection
      const sessions = ctx.get('sessions')

      const rpc = async (endpoint, payload) => {
        const result = await connection.rpc.call('/enhance-workspace', endpoint, payload)
        if (result && result.ok === false) {
          const msg = (result.error && result.error.message) ? result.error.message : 'RPC 调用失败'
          throw new Error(msg)
        }
        return (result && result.ok === true) ? result.value : result
      }

      ctx.effect(() => {
        const tag = document.createElement('style')
        tag.setAttribute('data-dsh-enhance-workspace', '')
        tag.textContent = CSS
        document.head.append(tag)
        return () => { tag.remove() }
      }, 'dsh-enhance-workspace: styles')

      function WorkspacePanel() {
        const [workspaces, setWorkspaces] = React.useState(null)
        const [editing, setEditing] = React.useState(null) // workspace id being edited, or 'new'
        const [error, setError] = React.useState('')
        const [busy, setBusy] = React.useState(false)

        async function refresh() {
          try {
            const res = await rpc('list', {})
            setWorkspaces(res.workspaces || [])
          } catch (e) {
            setError(String((e && e.message) ? e.message : e))
          }
        }

        React.useEffect(() => { refresh() }, [])

        async function run(action) {
          setBusy(true)
          setError('')
          try {
            await action()
            await refresh()
          } catch (e) {
            setError(String((e && e.message) ? e.message : e))
          } finally {
            setBusy(false)
          }
        }

        // Start a new conversation in a workspace's primary directory. The
        // multi-root boundary itself is core DSH (session log), so this sets
        // the working directory to the first root.
        async function startSession(workspace) {
          if (sessions === undefined) {
            setError('会话服务不可用，无法启动会话')
            return
          }
          setBusy(true)
          setError('')
          try {
            const sessionId = await sessions.create({ cwd: workspace.roots[0] })
            sessions.open(sessionId)
          } catch (e) {
            setError(String((e && e.message) ? e.message : e))
          } finally {
            setBusy(false)
          }
        }

        function EditForm({ workspace }) {
          const isNew = workspace === 'new'
          const [title, setTitle] = React.useState(isNew ? '' : (workspace.title || ''))
          const [roots, setRoots] = React.useState(isNew ? [''] : workspace.roots.slice())
          const [name, setName] = React.useState(isNew ? '' : workspace.id)

          function setRoot(i, value) {
            setRoots(roots.map((r, j) => (j === i ? value : r)))
          }
          function addRoot() { setRoots(roots.concat('')) }
          function removeRoot(i) { setRoots(roots.filter((_, j) => j !== i)) }
          function move(i, delta) {
            const j = i + delta
            if (j < 0 || j >= roots.length) return
            const next = roots.slice()
            const t = next[i]
            next[i] = next[j]
            next[j] = t
            setRoots(next)
          }

          async function submit() {
            const cleaned = roots.map((r) => String(r || '').trim()).filter(Boolean)
            if (isNew) await rpc('create', { roots: cleaned, title: title.trim() })
            else {
              await rpc('setRoots', { id: name, roots: cleaned })
              await rpc('rename', { id: name, title: title.trim() })
            }
          }

          return React.createElement('div', { className: 'dsh-mrw-form' },
            React.createElement('div', { className: 'dsh-mrw-label' }, isNew ? '新建多目录工作区' : '编辑工作区'),
            React.createElement('input', { className: 'dsh-mrw-field', placeholder: '名称（可选）', value: title, onChange: (e) => setTitle(e.target.value) }),
            roots.map((r, i) => React.createElement('div', { className: 'dsh-mrw-row', key: i },
              React.createElement('input', { className: 'dsh-mrw-field', placeholder: i === 0 ? '主目录（第一个目录是主工作目录）' : '附加目录', value: r, onChange: (e) => setRoot(i, e.target.value) }),
              React.createElement('button', { className: 'dsh-mrw-btn ghost', onClick: () => move(i, -1), title: '上移' }, '↑'),
              React.createElement('button', { className: 'dsh-mrw-btn ghost', onClick: () => move(i, 1), title: '下移' }, '↓'),
              React.createElement('button', { className: 'dsh-mrw-btn danger', onClick: () => removeRoot(i), title: '删除' }, '✕')
            )),
            React.createElement('div', { className: 'dsh-mrw-row', style: { marginTop: 6 } },
              React.createElement('button', { className: 'dsh-mrw-btn ghost', onClick: addRoot }, '+ 添加目录'),
              React.createElement('button', { className: 'dsh-mrw-btn', disabled: busy, onClick: () => run(async () => { await submit(); setEditing(null) }) }, '保存'),
              React.createElement('button', { className: 'dsh-mrw-btn ghost', onClick: () => setEditing(null) }, '取消')
            )
          )
        }

        return React.createElement('div', { className: 'dsh-mrw-panel' },
          React.createElement('div', { className: 'dsh-mrw-header' },
            React.createElement('span', { className: 'dsh-mrw-title' }, '多目录工作区'),
            React.createElement('button', { className: 'dsh-mrw-btn', onClick: () => setEditing('new') }, '+ 新建')
          ),
          React.createElement('div', { className: 'dsh-mrw-body' },
            error ? React.createElement('div', { className: 'dsh-mrw-error' }, error) : null,
            editing !== null ? React.createElement(EditForm, { workspace: editing === 'new' ? 'new' : (workspaces || []).find((w) => w.id === editing) }) : null,
            workspaces === null ? React.createElement('div', { className: 'dsh-mrw-empty' }, '加载中…') :
              workspaces.length === 0 ? React.createElement('div', { className: 'dsh-mrw-empty' }, '还没有多目录工作区。点击「+ 新建」把多个目录合成一个工作区。') :
              workspaces.map((w) => React.createElement('div', { className: 'dsh-mrw-card', key: w.id },
                React.createElement('div', { className: 'dsh-mrw-card-head' },
                  React.createElement('span', { className: 'dsh-mrw-name' }, w.title || w.roots[0]),
                  React.createElement('button', { className: 'dsh-mrw-btn', disabled: busy, onClick: () => startSession(w) }, '启动'),
                  React.createElement('button', { className: 'dsh-mrw-btn ghost', onClick: () => setEditing(w.id) }, '编辑'),
                  React.createElement('button', { className: 'dsh-mrw-btn danger', disabled: busy, onClick: () => run(() => rpc('delete', { id: w.id })) }, '删除')
                ),
                React.createElement('div', { className: 'dsh-mrw-roots' },
                  w.roots.map((r, i) => React.createElement('div', { className: 'dsh-mrw-root', key: i },
                    React.createElement('span', { className: i === 0 ? 'primary' : undefined }, i === 0 ? '主 · ' : ''),
                    React.createElement('span', null, r)
                  ))
                )
              ))
          )
        )
      }

      slots.inject('conversation.view', function () {
        return slots.register(
          { name: 'conversation.view', id: 'enhance-workspace', order: 15, label: '工作区' },
          function () { return React.createElement(WorkspacePanel) }
        )
      })
    }

    const inject = ['slots', 'connection']

    return { inject, apply }
  }
})
