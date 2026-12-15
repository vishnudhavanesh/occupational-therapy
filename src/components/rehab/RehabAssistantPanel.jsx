import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'
import {
  askRehabAssistant,
  getQuickPrompts,
  isExternalAiConfigured,
  REHAB_ASSISTANT_DISCLAIMER,
} from '../../services/rehabAssistantService'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader } from '../ui/Card'

function buildWelcomeMessage(exercise) {
  if (exercise?.title) {
    return `Ask me about **${exercise.title}** — I can walk through its steps, quote its safety precautions, check your target reps/duration, or share pacing guidance.`
  }
  return 'Ask me about your assigned exercises, daily targets, weekly adherence summary, or safe home pacing. Your answers are grounded directly in your loaded RehabCare records.'
}

function renderFormattedText(text) {
  return String(text || '')
    .split('\n')
    .map((line, index) => (
      <p key={`${index}-${line.slice(0, 16)}`} className={line ? '' : 'h-2'}>
        {line.split(/(\*\*[^*]+\*\*)/g).map((part, partIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={partIdx} className="font-semibold text-slate-900">
                {part.slice(2, -2)}
              </strong>
            )
          }
          return part
        })}
      </p>
    ))
}

export function RehabAssistantPanel({
  context = {},
  title = 'Grounded Rehabilitation Assistant',
  subtitle = 'Context-aware guidance from your loaded exercises, precautions, and session history',
  className = '',
}) {
  const hasExercise = Boolean(context?.exercise?.id || context?.exercise?.title)
  const externalConfigured = isExternalAiConfigured()
  const quickPrompts = useMemo(() => getQuickPrompts({ hasExercise }), [hasExercise])

  const [messages, setMessages] = useState(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: buildWelcomeMessage(context?.exercise),
      isRedFlag: false,
      mode: externalConfigured ? 'external-ready' : 'local-grounded',
      sources: [],
    },
  ])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const logEndRef = useRef(null)
  const nextMessageIdRef = useRef(1)

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [
          {
            ...prev[0],
            text: buildWelcomeMessage(context?.exercise),
          },
        ]
      }
      return prev
    })
  }, [context?.exercise])

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [messages.length, sending])

  async function submitQuestion(rawQuestion) {
    const trimmed = String(rawQuestion || '').trim()
    if (!trimmed || sending) return

    setError('')
    const userMessage = {
      id: `user-${nextMessageIdRef.current++}`,
      role: 'user',
      text: trimmed,
    }
    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setSending(true)

    try {
      const result = await askRehabAssistant({
        question: trimmed,
        context,
      })

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${nextMessageIdRef.current++}`,
          role: 'assistant',
          text: result.answer,
          isRedFlag: result.isRedFlag,
          mode: result.mode,
          sources: result.sources || [],
        },
      ])
    } catch (err) {
      setError(err?.message || 'Unable to generate rehabilitation guidance right now.')
    } finally {
      setSending(false)
    }
  }

  function handleResetConversation() {
    setError('')
    setInput('')
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: buildWelcomeMessage(context?.exercise),
        isRedFlag: false,
        mode: externalConfigured ? 'external-ready' : 'local-grounded',
        sources: [],
      },
    ])
  }

  return (
    <Card className={className}>
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={externalConfigured ? 'teal' : 'blue'}>
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {externalConfigured ? 'AI Endpoint + Safety Guard' : 'Grounded Local Guide'}
            </Badge>
            {messages.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetConversation}
                aria-label="Reset assistant conversation"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear
              </Button>
            )}
          </div>
        }
      />

      <CardBody className="space-y-4">
        {/* Explicit Medical Disclaimer */}
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            <strong>Medical Disclaimer:</strong> {REHAB_ASSISTANT_DISCLAIMER}
          </span>
        </div>

        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick assistant prompts">
          {quickPrompts.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={sending}
              onClick={() => submitQuestion(item.prompt)}
              className="rounded-full border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-50"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Conversation Feed */}
        <div
          role="log"
          aria-live="polite"
          aria-label="Rehabilitation assistant messages"
          className="max-h-72 space-y-3 overflow-y-auto rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5"
        >
          {messages.map((msg) => {
            const isUser = msg.role === 'user'
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  role={msg.isRedFlag ? 'alert' : undefined}
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed sm:max-w-[85%] ${
                    isUser
                      ? 'bg-teal-600 text-white'
                      : msg.isRedFlag
                        ? 'border border-rose-300 bg-rose-50 text-rose-950'
                        : 'border border-slate-200/80 bg-white text-slate-700 shadow-2xs'
                  }`}
                >
                  {!isUser && (
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      {msg.isRedFlag ? (
                        <AlertTriangle
                          className="h-3.5 w-3.5 text-rose-600"
                          aria-hidden="true"
                        />
                      ) : (
                        <Bot className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                      )}
                      <span
                        className={`text-[11px] font-semibold ${
                          msg.isRedFlag ? 'text-rose-800' : 'text-slate-900'
                        }`}
                      >
                        {msg.isRedFlag ? 'Safety Stop Guidance' : 'RehabCare Guide'}
                      </span>
                    </div>
                  )}

                  <div className="space-y-1">{renderFormattedText(msg.text)}</div>

                  {!isUser && msg.sources?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-1.5">
                      {msg.sources.map((src) => (
                        <span
                          key={src}
                          className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                        >
                          {src}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
              Checking your exercise and safety context...
            </div>
          )}
          <div ref={logEndRef} />
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {error}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            submitQuestion(input)
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              setError('')
            }}
            placeholder="Ask about steps, precautions, targets, pacing, or symptoms..."
            aria-label="Ask the rehabilitation assistant"
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
          <Button type="submit" variant="teal" size="md" disabled={sending || !input.trim()}>
            <Send className="h-4 w-4" />
            Ask Guide
          </Button>
        </form>
      </CardBody>
    </Card>
  )
}
