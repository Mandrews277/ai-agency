import { useState, useEffect, useCallback, useRef } from 'react'

const API_BASE = import.meta.env.VITE_API_URL || ''

const STATUS_STYLES = {
  pending:          'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30',
  in_progress:      'bg-blue-500/20 text-blue-300 border border-blue-500/30',
  completed:        'bg-green-500/20 text-green-300 border border-green-500/30',
  failed:           'bg-red-500/20 text-red-300 border border-red-500/30',
  waiting_on_limit: 'bg-orange-500/20 text-orange-300 border border-orange-500/30',
}

const AGENT_STYLES = {
  claude: 'bg-purple-500/20 text-purple-300',
  gemini: 'bg-cyan-500/20 text-cyan-300',
}

function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[status] || 'bg-gray-500/20 text-gray-300'}`}>
      {status.replace(/_/g, ' ')}
    </span>
  )
}

function AgentBadge({ agent }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide ${AGENT_STYLES[agent] || 'bg-gray-500/20 text-gray-300'}`}>
      {agent === 'claude' ? '◆' : '✦'} {agent}
    </span>
  )
}

function formatTime(ts) {
  if (!ts) return '—'
  return new Date(ts).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'medium' })
}

export default function App() {
  const [tasks, setTasks] = useState([])
  const [agent, setAgent] = useState('claude')
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const intervalRef = useRef(null)

  const fetchTasks = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/tasks`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setTasks(data)
      setLastUpdated(new Date())
      setError(null)
    } catch (e) {
      setError(`Failed to fetch tasks: ${e.message}`)
    }
  }, [])

  useEffect(() => {
    setLoading(true)
    fetchTasks().finally(() => setLoading(false))
    intervalRef.current = setInterval(fetchTasks, 5000)
    return () => clearInterval(intervalRef.current)
  }, [fetchTasks])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!prompt.trim()) return
    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent, prompt: prompt.trim() }),
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || `HTTP ${res.status}`)
      }
      setPrompt('')
      await fetchTasks()
    } catch (e) {
      setError(`Submit failed: ${e.message}`)
    } finally {
      setSubmitting(false)
    }
  }

  const counts = tasks.reduce((acc, t) => {
    acc[t.status] = (acc[t.status] || 0) + 1
    return acc
  }, {})

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 font-sans">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-950/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center text-sm font-bold">A</div>
            <h1 className="text-lg font-semibold text-white">AI Agency</h1>
            <span className="text-gray-500 text-sm">Task Queue</span>
          </div>
          <div className="flex items-center gap-4 text-sm text-gray-400">
            {lastUpdated && <span>Updated {lastUpdated.toLocaleTimeString()}</span>}
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse inline-block"></span>
              Live
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Total',       value: tasks.length,           cls: 'text-white' },
            { label: 'Pending',     value: counts.pending || 0,    cls: 'text-yellow-300' },
            { label: 'In Progress', value: counts.in_progress || 0, cls: 'text-blue-300' },
            { label: 'Completed',   value: counts.completed || 0,  cls: 'text-green-300' },
            { label: 'Failed',      value: counts.failed || 0,     cls: 'text-red-300' },
          ].map(({ label, value, cls }) => (
            <div key={label} className="bg-gray-900 rounded-xl border border-gray-800 p-4 text-center">
              <div className={`text-2xl font-bold ${cls}`}>{value}</div>
              <div className="text-xs text-gray-500 mt-1">{label}</div>
            </div>
          ))}
        </div>

        {/* Submit form */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-6">
          <h2 className="text-base font-semibold text-white mb-4">New Task</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex gap-3">
              {['claude', 'gemini'].map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAgent(a)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-all ${
                    agent === a
                      ? a === 'claude'
                        ? 'bg-purple-500/20 border-purple-500/60 text-purple-300'
                        : 'bg-cyan-500/20 border-cyan-500/60 text-cyan-300'
                      : 'border-gray-700 text-gray-400 hover:border-gray-600'
                  }`}
                >
                  <span>{a === 'claude' ? '◆' : '✦'}</span>
                  <span className="capitalize">{a}</span>
                </button>
              ))}
            </div>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSubmit(e)
              }}
              placeholder={`Give ${agent === 'claude' ? 'Claude' : 'Gemini'} a task… (Ctrl+Enter to submit)`}
              rows={4}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-gray-500 resize-none"
            />
            <div className="flex items-center justify-between">
              {error && <p className="text-red-400 text-sm">{error}</p>}
              <div className="ml-auto">
                <button
                  type="submit"
                  disabled={submitting || !prompt.trim()}
                  className="px-5 py-2 rounded-lg bg-white text-gray-950 text-sm font-semibold hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  {submitting ? 'Submitting…' : 'Submit Task'}
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Task table */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Task Queue</h2>
            <span className="text-sm text-gray-500">{tasks.length} tasks</span>
          </div>
          {loading && tasks.length === 0 ? (
            <div className="px-6 py-16 text-center text-gray-500 text-sm">Loading…</div>
          ) : tasks.length === 0 ? (
            <div className="px-6 py-16 text-center text-gray-500 text-sm">No tasks yet. Submit one above.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800 text-left text-xs text-gray-500 uppercase tracking-wider">
                    <th className="px-6 py-3 w-16">#</th>
                    <th className="px-4 py-3 w-28">Agent</th>
                    <th className="px-4 py-3">Prompt</th>
                    <th className="px-4 py-3 w-36">Status</th>
                    <th className="px-4 py-3 w-40">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task, i) => (
                    <tr
                      key={task.id}
                      className={`border-b border-gray-800/50 hover:bg-gray-800/40 transition-colors ${i === 0 ? 'bg-gray-800/20' : ''}`}
                    >
                      <td className="px-6 py-4 text-gray-500 font-mono">{task.id}</td>
                      <td className="px-4 py-4">
                        <AgentBadge agent={task.agent} />
                      </td>
                      <td className="px-4 py-4 text-gray-300 max-w-md">
                        <span className="line-clamp-2 block">{task.prompt}</span>
                      </td>
                      <td className="px-4 py-4">
                        <StatusBadge status={task.status} />
                        {task.status === 'waiting_on_limit' && task.resume_after && (
                          <div className="text-xs text-orange-400/70 mt-1">
                            resumes {formatTime(task.resume_after)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 text-gray-500 text-xs">{formatTime(task.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
