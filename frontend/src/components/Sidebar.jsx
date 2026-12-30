import { useState } from 'react'
import {
  Brain,
  Briefcase,
  Download,
  ExternalLink,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react'
import profileImg from '../assets/profile-avatar.jpg'
import { useTheme } from '../context/useTheme'
import { getResumeUrl } from '../services/api'

export default function Sidebar({
  conversations,
  activeConversationId,
  searchQuery,
  onSearchChange,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onClearAll,
  onOpenMemories,
  onOpenJobMatch,
  onOpenAbout,
  memoriesCount,
  isLoadingConversations,
  isOpen,
  onClose,
}) {
  const { theme, toggleTheme } = useTheme()
  const [confirmClear, setConfirmClear] = useState(false)

  const handleClearClick = async () => {
    if (!confirmClear) {
      setConfirmClear(true)
      setTimeout(() => setConfirmClear(false), 3500)
      return
    }
    setConfirmClear(false)
    await onClearAll()
  }

  const sidebarContent = (
    <aside className="flex h-full w-72 flex-col border-r border-slate-200 bg-slate-50 text-slate-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-3">
          <img
            src={profileImg}
            alt="Nandkumar Birgad"
            className="h-11 w-11 shrink-0 rounded-full bg-white object-cover object-center shadow-sm ring-2 ring-indigo-500/30 dark:ring-indigo-400/35"
          />
          <div>
            <p className="text-sm font-semibold leading-tight">Nandkumar AI</p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Verified Recruitment Bot
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 lg:hidden dark:text-zinc-400 dark:hover:bg-zinc-800"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* New Chat Button */}
      <div className="px-3 pb-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat()
            onClose()
          }}
          className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium shadow-xs transition hover:border-slate-300 hover:bg-slate-100/70 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/80"
        >
          <Plus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search conversations…"
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-7 pl-8 text-xs text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-indigo-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
          {searchQuery.trim() ? 'Search Results' : 'Recent Conversations'}
        </p>

        {isLoadingConversations ? (
          <div className="space-y-1.5 px-1">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-8 animate-pulse rounded-lg bg-slate-200/70 dark:bg-zinc-800/70"
              />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-2 py-6 text-center text-xs text-slate-400 dark:text-zinc-500">
            {searchQuery.trim()
              ? 'No matching conversations.'
              : 'No conversations yet. Ask a question to begin.'}
          </div>
        ) : (
          <div className="space-y-0.5">
            {conversations.map((conv) => {
              const isActive = conv.id === activeConversationId
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
                    isActive
                      ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-zinc-800/90 dark:text-zinc-100'
                      : 'text-slate-600 hover:bg-slate-200/60 dark:text-zinc-400 dark:hover:bg-zinc-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id)
                      onClose()
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="truncate">
                      {conv.title || 'New conversation'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDeleteConversation(conv.id)
                    }}
                    className="rounded p-1 opacity-0 transition hover:bg-slate-300/60 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-zinc-700 dark:hover:text-rose-400"
                    title="Delete conversation"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Tools & Profile Actions */}
      <div className="space-y-1 border-t border-slate-200 p-3 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => {
            onOpenJobMatch()
            onClose()
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-200/60 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <Briefcase className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span>Job Description Match</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenMemories()
            onClose()
          }}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-200/60 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <span className="flex items-center gap-2.5">
            <Brain className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Saved Memories</span>
          </span>
          {memoriesCount > 0 && (
            <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              {memoriesCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenAbout()
            onClose()
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-200/60 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <User className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
          <span>About Nandkumar</span>
        </button>

        {/* Resume Download + View */}
        <div className="flex items-center gap-1.5 pt-1">
          <a
            href={getResumeUrl({ inline: false })}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Resume PDF</span>
          </a>
          <a
            href={getResumeUrl({ inline: true })}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            title="Open resume in new tab"
            aria-label="Open resume in new tab"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Footer controls */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-slate-500 transition hover:bg-slate-200/60 hover:text-slate-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </>
            )}
          </button>

          {conversations.length > 0 && (
            <button
              type="button"
              onClick={handleClearClick}
              className={`rounded-lg px-2 py-1.5 text-[11px] transition ${
                confirmClear
                  ? 'bg-rose-100 font-medium text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                  : 'text-slate-500 hover:bg-slate-200/60 hover:text-rose-600 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-rose-400'
              }`}
            >
              {confirmClear ? 'Confirm clear?' : 'Clear history'}
            </button>
          )}
        </div>
      </div>
    </aside>
  )

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden h-full lg:block">{sidebarContent}</div>

      {/* Mobile slide-over drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onClose}
          />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
