import {
  Briefcase,
  Download,
  ExternalLink,
  GraduationCap,
  Mail,
  Phone,
  X,
} from 'lucide-react'
import { getResumeUrl } from '../services/api'

const VERIFIED_PROJECTS = [
  {
    name: 'Faeda Wazayif (Internship Platform)',
    stack: 'React 19 · FastAPI · Flask · PostgreSQL · Redis · Celery · WebSockets',
    url: 'https://github.com/NandkumarBirgad/Faeda-wazayif',
  },
  {
    name: 'Marathwada Kisan Sahayak',
    stack: 'React · FastAPI · RAG · Marathi Voice AI · PWA · WhatsApp',
    url: 'https://github.com/NandkumarBirgad/Marathwada-Kisan-Sahayak-AI-Powered-Voice-First-Farmer-Assistant',
  },
  {
    name: 'DeepGuard AI — Deepfake Detection',
    stack: 'Python · Flask · OpenCV · TensorFlow/Keras · Xception CNN · Firebase',
    url: 'https://github.com/NandkumarBirgad/deepguard-ai.git',
  },
  {
    name: 'Raisina Study Centre ERP',
    stack: 'React.js · Node.js · Express.js · MongoDB/MySQL · JWT',
    url: 'https://github.com/NandkumarBirgad/Raisina_Study_Centre_ERP.git',
  },
]

export default function AboutModal({ isOpen, onClose }) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-zinc-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
              Nandkumar Laxman Birgad
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Verified summary from resume
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs text-slate-700 dark:text-zinc-300">
          <div className="flex flex-wrap gap-3">
            <a
              href="mailto:nandkumarbirgad5@gmail.com"
              className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 transition hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800"
            >
              <Mail className="h-3.5 w-3.5 text-indigo-500" />
              <span>nandkumarbirgad5@gmail.com</span>
            </a>
            <a
              href="tel:+918468842391"
              className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 transition hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800"
            >
              <Phone className="h-3.5 w-3.5 text-emerald-500" />
              <span>+91 8468842391</span>
            </a>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 dark:border-zinc-800">
            <p className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
              <GraduationCap className="h-4 w-4 text-indigo-500" />
              <span>Education</span>
            </p>
            <p className="mt-1.5 font-medium">
              Computer Science and Engineering (2023 – 2027)
            </p>
            <p className="text-slate-500 dark:text-zinc-400">
              Deogiri Institute of Engineering and Management Studies · CGPA: 6.69
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 dark:border-zinc-800">
            <p className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
              <Briefcase className="h-4 w-4 text-indigo-500" />
              <span>Experience</span>
            </p>
            <p className="mt-1.5 font-medium">
              Full-Stack Developer Intern — Faeda Digital Incubator (Aug 2026)
            </p>
            <p className="text-slate-500 dark:text-zinc-400">
              Career Ecosystem &amp; AI-Driven ATS Platform (FastAPI, Flask, React 19,
              PostgreSQL, SQLAlchemy, Redis, Celery, WebSockets).
            </p>
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-slate-900 dark:text-zinc-100">
              Verified Repositories
            </p>
            {VERIFIED_PROJECTS.map((project) => (
              <a
                key={project.name}
                href={project.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 transition hover:border-indigo-300 hover:bg-slate-50 dark:border-zinc-800 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-zinc-100">
                    {project.name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                    {project.stack}
                  </p>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </a>
            ))}
          </div>

          <div className="flex gap-2 pt-2">
            <a
              href={getResumeUrl({ inline: false })}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 font-medium text-white transition hover:bg-indigo-700"
            >
              <Download className="h-4 w-4" />
              <span>Download Resume PDF</span>
            </a>
            <a
              href={getResumeUrl({ inline: true })}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 font-medium transition hover:bg-slate-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
            >
              <ExternalLink className="h-4 w-4" />
              <span>Open</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
