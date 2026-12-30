import axios from 'axios'

// Empty baseURL uses Vite dev proxy (/api -> http://127.0.0.1:8000) so HttpOnly
// session cookies stay same-origin locally. Set VITE_API_URL in production.
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

const apiClient = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
})

export function getResumeUrl({ inline = false } = {}) {
  const query = inline ? '?inline=true' : ''
  return `${API_BASE_URL}/api/resume/download${query}`
}

export async function fetchHealth() {
  const { data } = await apiClient.get('/health')
  return data
}

export async function fetchKnowledgeStatus() {
  const { data } = await apiClient.get('/knowledge/status')
  return data
}

export async function fetchConversations(query = '') {
  const params = query.trim() ? { q: query.trim() } : {}
  const { data } = await apiClient.get('/conversations', { params })
  return data
}

export async function fetchConversation(conversationId) {
  const { data } = await apiClient.get(`/conversations/${conversationId}`)
  return data
}

export async function deleteConversation(conversationId) {
  const { data } = await apiClient.delete(`/conversations/${conversationId}`)
  return data
}

export async function clearAllConversations() {
  const { data } = await apiClient.delete('/conversations')
  return data
}

export async function submitFeedback(messageId, feedback) {
  const { data } = await apiClient.post(`/messages/${messageId}/feedback`, {
    feedback,
  })
  return data
}

export async function fetchMemories(conversationId = null) {
  const params = conversationId ? { conversation_id: conversationId } : {}
  const { data } = await apiClient.get('/memories', { params })
  return data
}

export async function createMemory(content, conversationId = null) {
  const { data } = await apiClient.post('/memories', {
    content,
    conversation_id: conversationId,
  })
  return data
}

export async function updateMemory(memoryId, content) {
  const { data } = await apiClient.put(`/memories/${memoryId}`, { content })
  return data
}

export async function deleteMemory(memoryId) {
  const { data } = await apiClient.delete(`/memories/${memoryId}`)
  return data
}

export async function evaluateJobMatch({ jobDescription = '', file = null }) {
  if (file) {
    const formData = new FormData()
    if (jobDescription.trim()) {
      formData.append('job_description', jobDescription.trim())
    }
    formData.append('file', file)
    const { data } = await apiClient.post('/job-match', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  }

  const { data } = await apiClient.post('/job-match', {
    job_description: jobDescription.trim(),
  })
  return data
}

/**
 * Stream AI response tokens via Server-Sent Events (SSE).
 * Axios does not natively stream POST responses via ReadableStream in browsers,
 * so we use fetch + AbortController for real-time streaming & cancellation.
 */
export async function streamChat({
  question,
  conversationId = null,
  regenerate = false,
  signal,
  onMeta,
  onToken,
  onDone,
  onError,
}) {
  const response = await fetch(`${API_BASE_URL}/api/chat/stream`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      conversation_id: conversationId,
      regenerate,
    }),
    signal,
  })

  if (!response.ok) {
    let detail = 'Unable to process your question right now.'
    try {
      const errBody = await response.json()
      if (errBody?.detail) detail = errBody.detail
    } catch {
      // Fallback to generic detail
    }
    throw new Error(detail)
  }

  if (!response.body) {
    throw new Error('Streaming is not supported in this browser.')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  const processBlock = (rawBlock) => {
    const lines = rawBlock.split('\n')
    let eventName = 'message'
    const dataLines = []

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim()
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim())
      }
    }

    if (dataLines.length === 0) return

    let payload
    try {
      payload = JSON.parse(dataLines.join('\n'))
    } catch {
      return
    }

    if (eventName === 'meta' && onMeta) onMeta(payload)
    else if (eventName === 'token' && onToken) onToken(payload.text || '')
    else if (eventName === 'done' && onDone) onDone(payload)
    else if (eventName === 'error' && onError) {
      onError(new Error(payload.detail || 'Streaming error occurred.'))
    }
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const blocks = buffer.split('\n\n')
      buffer = blocks.pop() || ''

      for (const block of blocks) {
        const trimmed = block.trim()
        if (trimmed) processBlock(trimmed)
      }
    }

    if (buffer.trim()) {
      processBlock(buffer.trim())
    }
  } finally {
    reader.releaseLock()
  }
}
