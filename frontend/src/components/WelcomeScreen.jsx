import {
  ArrowUpRight,
  Briefcase,
  FileText,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { getResumeUrl } from '../services/api'

const SUGGESTED_QUESTIONS = [
  'Tell me about Nandkumar.',
  'What are his technical skills?',
  'Explain his projects.',
  'Does he have experience with Generative AI?',
  'What technologies does he use?',
  'Why should we hire him?',
  'Is he available for an internship?',
  'Can I download his resume?',
]

export default function WelcomeScreen({ onSelectQuestion, onOpenJobMatch }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-8 text-center sm:px-6">
      {/* Avatar */}
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20">
        <Sparkles className="h-7 w-7" />
      </div>

      {/* Heading & Exact Welcome Message */}
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-100">
        Hello! I&apos;m Nandkumar&apos;s AI Assistant.
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-[15px] dark:text-zinc-400">
        I&apos;m here to help you learn more about Nandkumar&apos;s technical
        skills, education, projects, experience, and career interests.
      </p>
      <p className="mt-1.5 text-sm text-slate-500 dark:text-zinc-500">
        Feel free to ask me anything about his professional profile.
      </p>

      {/* Quick Actions */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onOpenJobMatch}
          className="flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/70 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-950"
        >
          <Briefcase className="h-3.5 w-3.5" />
          <span>Match a Job Description</span>
        </button>
        <a
          href={getResumeUrl({ inline: true })}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <FileText className="h-3.5 w-3.5" />
          <span>View Resume PDF</span>
        </a>
      </div>

      {/* Suggested Questions Grid */}
      <div className="mt-8 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
        {SUGGESTED_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            onClick={() => onSelectQuestion(question)}
            className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 transition hover:border-indigo-300 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
          >
            <span>{question}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-indigo-500 dark:text-zinc-600 dark:group-hover:text-indigo-400" />
          </button>
        ))}
      </div>

      {/* Anti-Hallucination Trust Note */}
      <div className="mt-7 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] text-slate-500 dark:bg-zinc-900 dark:text-zinc-400">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        <span>
          Grounded strictly in verified resume &amp; profile documents — never
          fabricates details.
        </span>
      </div>
    </div>
  )
}
