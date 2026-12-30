import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Loader2,
  Upload,
  X,
  XCircle,
} from 'lucide-react'
import { evaluateJobMatch } from '../services/api'

function ScoreBar({ label, score, weight }) {
  const pct = weight > 0 ? Math.min(100, Math.round((score / weight) * 100)) : 0
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-zinc-300">
          {label} <span className="text-slate-400">({weight}%)</span>
        </span>
        <span className="font-mono text-slate-600 dark:text-zinc-400">
          {score} / {weight}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
        <div
          className="h-full rounded-full bg-indigo-600 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export default function JobMatchModal({ isOpen, onClose }) {
  const [jdText, setJdText] = useState('')
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  if (!isOpen) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!jdText.trim() && !file) {
      setError('Paste a job description or upload a JD file.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await evaluateJobMatch({ jobDescription: jdText, file })
      setResult(data)
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err?.message ||
          'Unable to evaluate job description right now.'
      )
    } finally {
      setLoading(false)
    }
  }

  const reset = () => {
    setResult(null)
    setError('')
  }

  const scoreColor =
    (result?.match_score ?? 0) >= 75
      ? 'text-emerald-600 dark:text-emerald-400'
      : (result?.match_score ?? 0) >= 50
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-rose-600 dark:text-rose-400'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <Briefcase className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Explainable Job Description Match
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Scored deterministically from verified profile evidence — no arbitrary LLM guesses.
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {!result ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Paste Job Description
                </label>
                <textarea
                  rows={8}
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Paste role responsibilities, required skills, preferred skills, and experience requirements…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder-zinc-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{file ? file.name : 'Or upload PDF / DOCX / TXT'}</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>

                {file && (
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="text-xs text-slate-500 hover:text-rose-600"
                  >
                    Remove file
                  </button>
                )}
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Analyzing JD…</span>
                    </>
                  ) : (
                    <span>Calculate Match Score</span>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Score Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    {result.role_title}
                  </p>
                  <p className={`mt-1 text-4xl font-bold ${scoreColor}`}>
                    {result.match_score}%
                  </p>
                  <p className="mt-1 max-w-md text-[11px] text-slate-500 dark:text-zinc-400">
                    {result.scoring_formula}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={reset}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  Check another JD
                </button>
              </div>

              {/* Weight Breakdown */}
              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-zinc-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Score Breakdown
                </h3>
                {result.breakdown?.required_skills && (
                  <ScoreBar
                    label="Required Skills"
                    score={result.breakdown.required_skills.score}
                    weight={result.breakdown.required_skills.weight}
                  />
                )}
                {result.breakdown?.preferred_skills && (
                  <ScoreBar
                    label="Preferred Skills"
                    score={result.breakdown.preferred_skills.score}
                    weight={result.breakdown.preferred_skills.weight}
                  />
                )}
                {result.breakdown?.experience_and_education && (
                  <ScoreBar
                    label="Experience & Education"
                    score={result.breakdown.experience_and_education.score}
                    weight={result.breakdown.experience_and_education.weight}
                  />
                )}
              </div>

              {/* Skill Groups */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Matching ({result.matching_skills.length})</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.matching_skills.length ? (
                      result.matching_skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400">None</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900/60 dark:bg-amber-950/20">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>Partial ({result.partial_skills.length})</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.partial_skills.length ? (
                      result.partial_skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400">None</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 dark:border-rose-900/60 dark:bg-rose-950/20">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Missing ({result.missing_skills.length})</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.missing_skills.length ? (
                      result.missing_skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-800 dark:bg-rose-900/60 dark:text-rose-200"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400">None</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Overall Assessment */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Overall Assessment
                </h3>
                <div className="prose-chat text-sm text-slate-700 dark:text-zinc-300">
                  <ReactMarkdown>{result.assessment}</ReactMarkdown>
                </div>
                {result.breakdown?.experience_and_education && (
                  <div className="mt-3 space-y-1 border-t border-slate-200 pt-2.5 text-[11px] text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
                    <p>{result.breakdown.experience_and_education.experience_note}</p>
                    <p>{result.breakdown.experience_and_education.education_note}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
