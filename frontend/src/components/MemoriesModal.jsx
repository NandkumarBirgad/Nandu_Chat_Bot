import { useState } from 'react'
import { Brain, Check, Pencil, Plus, Trash2, X } from 'lucide-react'

export default function MemoriesModal({
  isOpen,
  onClose,
  memories,
  activeConversationId,
  onCreate,
  onUpdate,
  onDelete,
}) {
  const [newText, setNewText] = useState('')
  const [scopeToChat, setScopeToChat] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingText, setEditingText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  if (!isOpen) return null

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!newText.trim()) return
    setSaving(true)
    setError('')
    try {
      await onCreate(
        newText.trim(),
        scopeToChat && activeConversationId ? activeConversationId : null
      )
      setNewText('')
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not save memory.')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveEdit = async (id) => {
    if (!editingText.trim()) return
    setSaving(true)
    setError('')
    try {
      await onUpdate(id, editingText.trim())
      setEditingId(null)
      setEditingText('')
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not update memory.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <Brain className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Saved Memories
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Private to your browser session — never treated as verified facts about Nandkumar.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Add Memory Form */}
        <form
          onSubmit={handleAdd}
          className="border-b border-slate-200 p-4 dark:border-zinc-800"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder='e.g. Hiring for a Python / FastAPI Backend Intern'
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder-zinc-500"
            />
            <button
              type="submit"
              disabled={!newText.trim() || saving}
              className="flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save</span>
            </button>
          </div>
          {activeConversationId && (
            <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
              <input
                type="checkbox"
                checked={scopeToChat}
                onChange={(e) => setScopeToChat(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Only apply to the current conversation</span>
            </label>
          )}
          {error && (
            <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>
          )}
        </form>

        {/* Memories List */}
        <div className="flex-1 overflow-y-auto p-4">
          {memories.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 dark:text-zinc-500">
              No saved memories yet. Add a note above or type{' '}
              <span className="font-mono text-slate-600 dark:text-zinc-300">
                &quot;Remember I am hiring for…&quot;
              </span>{' '}
              in chat.
            </div>
          ) : (
            <div className="space-y-2.5">
              {memories.map((mem) => (
                <div
                  key={mem.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/60"
                >
                  {editingId === mem.id ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg px-2.5 py-1 text-[11px] text-slate-500 hover:bg-slate-200/70 dark:hover:bg-zinc-800"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(mem.id)}
                          disabled={saving}
                          className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3 w-3" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs leading-relaxed text-slate-800 dark:text-zinc-200">
                          {mem.content}
                        </p>
                        <span className="mt-1.5 inline-block rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-zinc-800 dark:text-zinc-400">
                          {mem.conversation_id ? 'This chat' : 'All your chats'}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(mem.id)
                            setEditingText(mem.content)
                          }}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(mem.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
