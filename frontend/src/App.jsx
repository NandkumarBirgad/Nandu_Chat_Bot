import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Briefcase, Menu, ShieldCheck, X } from 'lucide-react'
import AboutModal from './components/AboutModal'
import ChatInput from './components/ChatInput'
import JobMatchModal from './components/JobMatchModal'
import MemoriesModal from './components/MemoriesModal'
import MessageBubble from './components/MessageBubble'
import Sidebar from './components/Sidebar'
import WelcomeScreen from './components/WelcomeScreen'
import {
  clearAllConversations,
  createMemory,
  deleteConversation,
  deleteMemory,
  fetchConversation,
  fetchConversations,
  fetchMemories,
  streamChat,
  submitFeedback,
  updateMemory,
} from './services/api'

export default function App() {
  const [conversations, setConversations] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [activeTitle, setActiveTitle] = useState('')
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [memories, setMemories] = useState([])

  const [isLoadingConversations, setIsLoadingConversations] = useState(true)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState('')

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [memoriesOpen, setMemoriesOpen] = useState(false)
  const [jobMatchOpen, setJobMatchOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)

  const abortControllerRef = useRef(null)
  const messagesEndRef = useRef(null)
  const scrollContainerRef = useRef(null)

  const loadConversations = useCallback(async (query = '') => {
    try {
      const list = await fetchConversations(query)
      setConversations(list)
    } catch {
      // Keep UI usable even if backend isn't up yet
    } finally {
      setIsLoadingConversations(false)
    }
  }, [])

  const loadMemories = useCallback(async (convId = null) => {
    try {
      const list = await fetchMemories(convId)
      setMemories(list)
    } catch {
      // Ignore silently on initial empty session
    }
  }, [])

  // Debounced search for conversations
  useEffect(() => {
    const timer = setTimeout(() => {
      loadConversations(searchQuery)
    }, 220)
    return () => clearTimeout(timer)
  }, [searchQuery, loadConversations])

  useEffect(() => {
    let cancelled = false
    fetchMemories(activeConversationId)
      .then((list) => {
        if (!cancelled) setMemories(list)
      })
      .catch(() => {
        // Ignore silently on initial empty session
      })
    return () => {
      cancelled = true
    }
  }, [activeConversationId])

  // Smart auto-scroll while messages stream
  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight
    if (distanceFromBottom < 180 || isStreaming) {
      messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' })
    }
  }, [messages, isStreaming])

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setIsStreaming(false)
  }

  const handleNewChat = () => {
    handleStop()
    setActiveConversationId(null)
    setActiveTitle('')
    setMessages([])
    setInput('')
    setError('')
  }

  const handleSelectConversation = async (convId) => {
    handleStop()
    setError('')
    setIsLoadingMessages(true)
    setActiveConversationId(convId)
    try {
      const data = await fetchConversation(convId)
      setActiveTitle(data.title || '')
      setMessages(data.messages || [])
    } catch {
      setError('Could not load this conversation.')
      setActiveConversationId(null)
      setMessages([])
    } finally {
      setIsLoadingMessages(false)
    }
  }

  const handleDeleteConversation = async (convId) => {
    try {
      await deleteConversation(convId)
      if (convId === activeConversationId) {
        handleNewChat()
      }
      await loadConversations(searchQuery)
      await loadMemories(convId === activeConversationId ? null : activeConversationId)
    } catch {
      setError('Failed to delete conversation.')
    }
  }

  const handleClearAll = async () => {
    try {
      await clearAllConversations()
      handleNewChat()
      setConversations([])
      await loadMemories(null)
    } catch {
      setError('Failed to clear conversation history.')
    }
  }

  const runStreamTurn = async ({ question, regenerate = false }) => {
    handleStop()
    setError('')
    setIsStreaming(true)

    const controller = new AbortController()
    abortControllerRef.current = controller

    const tempAssistantId = `temp-assistant-${Date.now()}`

    if (regenerate) {
      setMessages((prev) => {
        const copy = [...prev]
        if (copy.length && copy[copy.length - 1].role === 'assistant') {
          copy.pop()
        }
        return [
          ...copy,
          { id: null, tempKey: tempAssistantId, role: 'assistant', content: '', sources: [] },
        ]
      })
    } else {
      setMessages((prev) => [
        ...prev,
        { id: null, tempKey: `temp-user-${Date.now()}`, role: 'user', content: question },
        { id: null, tempKey: tempAssistantId, role: 'assistant', content: '', sources: [] },
      ])
    }

    let resolvedConvId = activeConversationId

    try {
      await streamChat({
        question,
        conversationId: activeConversationId,
        regenerate,
        signal: controller.signal,
        onMeta: (meta) => {
          resolvedConvId = meta.conversation_id
          setActiveConversationId(meta.conversation_id)
          if (meta.title) setActiveTitle(meta.title)
          setMessages((prev) =>
            prev.map((m) =>
              m.tempKey === tempAssistantId ? { ...m, sources: meta.sources || [] } : m
            )
          )
          if (meta.saved_memory) {
            loadMemories(meta.conversation_id)
          }
        },
        onToken: (text) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.tempKey === tempAssistantId ? { ...m, content: m.content + text } : m
            )
          )
        },
        onDone: (doneMeta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.tempKey === tempAssistantId
                ? {
                    ...m,
                    id: doneMeta.message_id,
                    sources: doneMeta.sources || m.sources,
                    feedback: null,
                  }
                : m
            )
          )
          if (doneMeta.title) setActiveTitle(doneMeta.title)
        },
        onError: (err) => {
          setError(err.message)
          setMessages((prev) => prev.filter((m) => m.tempKey !== tempAssistantId || m.content))
        },
      })

      await loadConversations(searchQuery)
      if (resolvedConvId) {
        await loadMemories(resolvedConvId)
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages((prev) =>
          prev.filter((m) => m.tempKey !== tempAssistantId || m.content.trim())
        )
      } else {
        setError(
          err.message ||
            'Cannot reach the backend server. Make sure FastAPI is running on port 8000.'
        )
        setMessages((prev) =>
          prev.filter((m) => m.tempKey !== tempAssistantId || m.content.trim())
        )
      }
    } finally {
      abortControllerRef.current = null
      setIsStreaming(false)
    }
  }

  const handleSend = (overrideText) => {
    const question = (typeof overrideText === 'string' ? overrideText : input).trim()
    if (!question || isStreaming) return
    if (typeof overrideText !== 'string') setInput('')
    runStreamTurn({ question, regenerate: false })
  }

  const handleRegenerate = () => {
    if (isStreaming) return
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')
    if (!lastUser) return
    runStreamTurn({ question: lastUser.content, regenerate: true })
  }

  const handleFeedback = async (messageId, feedback) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, feedback } : m))
    )
    try {
      await submitFeedback(messageId, feedback)
    } catch {
      setError('Could not save feedback.')
    }
  }

  const handleCreateMemory = async (content, convId) => {
    await createMemory(content, convId)
    await loadMemories(activeConversationId)
  }

  const handleUpdateMemory = async (id, content) => {
    await updateMemory(id, content)
    await loadMemories(activeConversationId)
  }

  const handleDeleteMemory = async (id) => {
    await deleteMemory(id)
    await loadMemories(activeConversationId)
  }

  const lastAssistantIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant') return i
    }
    return -1
  })()

  return (
    <div className="flex h-full w-full overflow-hidden bg-white text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Sidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onDeleteConversation={handleDeleteConversation}
        onClearAll={handleClearAll}
        onOpenMemories={() => setMemoriesOpen(true)}
        onOpenJobMatch={() => setJobMatchOpen(true)}
        onOpenAbout={() => setAboutOpen(true)}
        memoriesCount={memories.length}
        isLoadingConversations={isLoadingConversations}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Column */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/80 px-3 backdrop-blur sm:px-5 dark:border-zinc-800/80 dark:bg-zinc-950/80">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-zinc-400 dark:hover:bg-zinc-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-sm font-medium text-slate-800 dark:text-zinc-200">
              {activeTitle || "Nandkumar's AI Assistant"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 sm:inline-flex dark:bg-emerald-950/60 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Verified Only</span>
            </span>
            <button
              type="button"
              onClick={() => setJobMatchOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Briefcase className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="hidden sm:inline">Job Match</span>
            </button>
          </div>
        </header>

        {/* Error Banner */}
        {error && (
          <div className="mx-auto mt-3 flex w-[calc(100%-1.5rem)] max-w-3xl items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError('')}
              className="rounded p-0.5 hover:bg-rose-200/50 dark:hover:bg-rose-900/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Messages / Welcome Area */}
        <div
          ref={scrollContainerRef}
          className="flex flex-1 flex-col overflow-y-auto"
        >
          {isLoadingMessages ? (
            <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8">
              <div className="ml-auto h-10 w-2/3 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-zinc-800/70" />
              <div className="h-24 w-5/6 animate-pulse rounded-2xl bg-slate-200/60 dark:bg-zinc-800/60" />
            </div>
          ) : messages.length === 0 ? (
            <WelcomeScreen
              onSelectQuestion={(q) => handleSend(q)}
              onOpenJobMatch={() => setJobMatchOpen(true)}
            />
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6">
              {messages.map((msg, index) => (
                <MessageBubble
                  key={msg.id ?? msg.tempKey ?? index}
                  message={msg}
                  isLastAssistant={index === lastAssistantIndex}
                  isStreaming={isStreaming && index === messages.length - 1 && msg.role === 'assistant'}
                  onRegenerate={handleRegenerate}
                  onFeedback={handleFeedback}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <ChatInput
          value={input}
          onChange={setInput}
          onSend={() => handleSend()}
          onStop={handleStop}
          isStreaming={isStreaming}
          disabled={isLoadingMessages}
        />
      </main>

      <MemoriesModal
        isOpen={memoriesOpen}
        onClose={() => setMemoriesOpen(false)}
        memories={memories}
        activeConversationId={activeConversationId}
        onCreate={handleCreateMemory}
        onUpdate={handleUpdateMemory}
        onDelete={handleDeleteMemory}
      />

      <JobMatchModal
        isOpen={jobMatchOpen}
        onClose={() => setJobMatchOpen(false)}
      />

      <AboutModal
        isOpen={aboutOpen}
        onClose={() => setAboutOpen(false)}
      />
    </div>
  )
}
