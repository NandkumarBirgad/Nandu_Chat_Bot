import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import { getResumeUrl } from '../services/api'

function CodeBlock({ className, children, ...props }) {
  const [copied, setCopied] = useState(false)
  const match = /language-(\w+)/.exec(className || '')
  const codeText = String(children).replace(/\n$/, '')
  const isBlock = Boolean(match || codeText.includes('\n'))

  if (!isBlock) {
    return (
      <code
        className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[0.85em] text-slate-900 dark:bg-zinc-800 dark:text-zinc-100"
        {...props}
      >
        {children}
      </code>
    )
  }

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(codeText)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100 dark:border-zinc-800">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-1.5 text-[11px] text-slate-400">
        <span>{match ? match[1] : 'code'}</span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 transition hover:bg-slate-800 hover:text-slate-200"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-xs leading-relaxed">
        <code className={className} {...props}>
          {codeText}
        </code>
      </pre>
    </div>
  )
}

export default function MessageBubble({
  message,
  isLastAssistant,
  isStreaming,
  onRegenerate,
  onFeedback,
}) {
  const [copied, setCopied] = useState(false)
  const [showSources, setShowSources] = useState(false)

  const isUser = message.role === 'user'

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message.content || '')
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-indigo-600 px-4 py-2.5 text-sm leading-relaxed text-white shadow-xs sm:max-w-[75%]">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    )
  }

  const mentionsResume =
    !isStreaming &&
    /resume\/download|download.*resume|resume.*pdf/i.test(message.content || '')

  const sources = Array.isArray(message.sources) ? message.sources : []

  return (
    <div className="flex items-start gap-3">
      {/* Assistant avatar */}
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
        <Sparkles className="h-3.5 w-3.5" />
      </div>

      <div className="min-w-0 flex-1">
        {/* Typing indicator before first streamed token */}
        {isStreaming && !message.content ? (
          <div className="flex items-center gap-1.5 py-2.5">
            <span className="typing-dot h-2 w-2 rounded-full bg-indigo-500" />
            <span className="typing-dot h-2 w-2 rounded-full bg-indigo-500" />
            <span className="typing-dot h-2 w-2 rounded-full bg-indigo-500" />
            <span className="ml-2 text-xs text-slate-400 dark:text-zinc-500">
              Checking verified profile…
            </span>
          </div>
        ) : (
          <div className="prose-chat text-sm text-slate-800 dark:text-zinc-200">
            <ReactMarkdown
              components={{
                code: CodeBlock,
                a: ({ href, children, ...props }) => (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    {...props}
                  >
                    {children}
                  </a>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        )}

        {/* Quick Resume Card when assistant references resume download */}
        {mentionsResume && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
            <FileText className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span className="mr-auto text-xs font-medium text-slate-700 dark:text-zinc-200">
              Nandkumar_Birgad_Resume.pdf
            </span>
            <a
              href={getResumeUrl({ inline: true })}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Open</span>
            </a>
            <a
              href={getResumeUrl({ inline: false })}
              className="flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-indigo-700"
            >
              <Download className="h-3 w-3" />
              <span>Download</span>
            </a>
          </div>
        )}

        {/* Action bar (hidden while streaming) */}
        {!isStreaming && message.content && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              title="Copy response"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Copied
                  </span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {isLastAssistant && (
              <button
                type="button"
                onClick={onRegenerate}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                title="Regenerate response"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </button>
            )}

            {message.id && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onFeedback(
                      message.id,
                      message.feedback === 'up' ? null : 'up'
                    )
                  }
                  className={`rounded-md p-1.5 transition ${
                    message.feedback === 'up'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
                  }`}
                  title="Helpful"
                  aria-label="Thumbs up"
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onFeedback(
                      message.id,
                      message.feedback === 'down' ? null : 'down'
                    )
                  }
                  className={`rounded-md p-1.5 transition ${
                    message.feedback === 'down'
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
                  }`}
                  title="Not helpful"
                  aria-label="Thumbs down"
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            {sources.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSources((prev) => !prev)}
                className="ml-1 flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>
                  {sources.length} {sources.length === 1 ? 'source' : 'sources'}
                </span>
                {showSources ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>
            )}
          </div>
        )}

        {/* Expandable verified sources list */}
        {showSources && sources.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
            {sources.map((src, idx) => (
              <span
                key={`${src.source}-${src.chunk_index}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                <span className="font-medium">{src.source}</span>
                <span className="text-slate-400 dark:text-zinc-500">
                  #{src.chunk_index}
                </span>
                {typeof src.distance === 'number' && (
                  <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-500 dark:bg-zinc-700 dark:text-zinc-400">
                    d={src.distance}
                  </span>
                )}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
