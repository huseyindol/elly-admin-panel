'use client'

import Link from 'next/link'
import { useId, useMemo, useState } from 'react'
import { useAdminTheme } from '@/app/_hooks'
import { useAskRag } from '@/app/_hooks/useAiRag'
import type { AiRagAskResponse } from '@/app/_services/ai-rag.services'
import { describeRagError, splitAnswerCitations } from '@/app/_utils/rag-utils'
import { usePermission } from '@/hooks/usePermission'
import { RAG_QUESTION_MAX, ragAskSchema } from '@/schemas/ai-rag.schema'
import { useMyRoleLevel } from '@/utils/chat-role'
import { RagStatusCard } from './RagStatusCard'

export function AiAskClient() {
  const { isDarkMode } = useAdminTheme()
  const { hasAnyPermission, isSuperAdmin } = usePermission()
  const roleLevel = useMyRoleLevel()
  // ask: posts:create | posts:update · status/reindex + AI logları: ADMIN(3)+
  const canAsk =
    isSuperAdmin() || hasAnyPermission('posts:create', 'posts:update')
  const isAdmin = roleLevel >= 3

  const questionId = useId()
  const errorId = useId()
  const [question, setQuestion] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const ask = useAskRag()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = ragAskSchema.safeParse({ question })
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Geçersiz soru')
      return
    }
    setValidationError(null)
    ask.mutate(parsed.data.question)
  }

  if (!canAsk) {
    return (
      <div
        className={`rounded-xl p-4 text-sm ${
          isDarkMode
            ? 'border border-rose-500/40 bg-rose-500/10 text-rose-300'
            : 'border border-rose-200 bg-rose-50 text-rose-700'
        }`}
      >
        İçeriğe soru sorma yetkiniz yok. Bu ekran yazı oluşturma veya düzenleme
        yetkisi olan kullanıcılara açıktır.
      </div>
    )
  }

  const errorView = ask.isError ? describeRagError(ask.error) : null

  return (
    <div className="space-y-6">
      {isAdmin && <RagStatusCard />}

      <form
        onSubmit={handleSubmit}
        className={`space-y-3 rounded-xl border p-4 ${
          isDarkMode
            ? 'border-slate-800 bg-slate-900/50'
            : 'border-gray-200 bg-white'
        }`}
      >
        <label
          htmlFor={questionId}
          className={`block text-sm font-medium ${
            isDarkMode ? 'text-slate-300' : 'text-gray-700'
          }`}
        >
          Sorunuz
        </label>
        <textarea
          id={questionId}
          value={question}
          onChange={e => {
            setQuestion(e.target.value)
            if (validationError) setValidationError(null)
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.currentTarget.form?.requestSubmit()
            }
          }}
          rows={3}
          maxLength={RAG_QUESTION_MAX}
          disabled={ask.isPending}
          aria-invalid={validationError ? true : undefined}
          aria-describedby={validationError ? errorId : undefined}
          placeholder="Örn: Multi-tenant mimaride veritabanı nasıl seçiliyor?"
          className={`w-full resize-y rounded-xl px-4 py-3 text-sm outline-none transition-colors ${
            isDarkMode
              ? 'border border-slate-700/50 bg-slate-800/50 text-white placeholder-slate-500 focus:border-violet-500'
              : 'border border-gray-200 bg-white text-gray-900 placeholder-gray-400 focus:border-violet-500'
          }`}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs">
            {validationError ? (
              <span
                id={errorId}
                role="alert"
                className={isDarkMode ? 'text-rose-300' : 'text-rose-600'}
              >
                {validationError}
              </span>
            ) : (
              <span className={isDarkMode ? 'text-slate-500' : 'text-gray-400'}>
                {question.length}/{RAG_QUESTION_MAX} · Ctrl/⌘ + Enter ile gönder
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={ask.isPending || question.trim().length === 0}
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:opacity-50"
          >
            {ask.isPending ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                <span>Yanıt aranıyor...</span>
              </span>
            ) : (
              'Sor'
            )}
          </button>
        </div>
      </form>

      <section aria-live="polite" aria-busy={ask.isPending}>
        {ask.isPending && (
          <div
            className={`h-32 w-full animate-pulse rounded-xl ${
              isDarkMode ? 'bg-slate-800' : 'bg-slate-200'
            }`}
          />
        )}

        {errorView && (
          <div
            role="alert"
            className={`rounded-xl p-4 text-sm ${
              isDarkMode
                ? 'border border-rose-500/40 bg-rose-500/10 text-rose-300'
                : 'border border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            <p className="font-semibold">{errorView.title}</p>
            <p className="mt-1">{errorView.message}</p>
          </div>
        )}

        {ask.isSuccess && ask.data && (
          <AnswerView
            result={ask.data}
            dark={isDarkMode}
            canViewLogs={isAdmin}
          />
        )}
      </section>
    </div>
  )
}

function AnswerView({
  result,
  dark,
  canViewLogs,
}: Readonly<{
  result: AiRagAskResponse
  dark: boolean
  canViewLogs: boolean
}>) {
  const sourceIds = useMemo(
    () => new Set(result.sources.map(s => s.postId)),
    [result.sources],
  )
  const segments = useMemo(
    () => splitAnswerCitations(result.answer, sourceIds),
    [result.answer, sourceIds],
  )
  const muted = dark ? 'text-slate-400' : 'text-gray-500'

  return (
    <div className="space-y-4">
      <article
        className={`rounded-xl border p-4 ${
          result.answered
            ? dark
              ? 'border-violet-500/30 bg-violet-950/20'
              : 'border-violet-200 bg-violet-50'
            : dark
              ? 'border-slate-800 bg-slate-900/50'
              : 'border-gray-200 bg-gray-50'
        }`}
      >
        <h2 className={`mb-2 text-xs font-semibold uppercase ${muted}`}>
          {result.answered ? 'Yanıt' : 'Yazılarda bulunamadı'}
        </h2>
        {/* Düz metin: React metin düğümü olarak render edilir (HTML yorumlanmaz) */}
        <p
          className={`whitespace-pre-wrap text-sm leading-relaxed ${
            dark ? 'text-slate-200' : 'text-gray-800'
          }`}
        >
          {segments.map((seg, i) =>
            seg.type === 'text' ? (
              <span key={i}>{seg.value}</span>
            ) : (
              <a
                key={i}
                href={`#rag-source-${seg.postId}`}
                className="font-mono text-xs font-semibold text-violet-500 hover:underline"
                aria-label={`Kaynak ${seg.postId}`}
              >
                {seg.raw}
              </a>
            ),
          )}
        </p>
        {!result.answered && (
          <p className={`mt-2 text-xs ${muted}`}>
            Soruyu farklı kelimelerle sormayı deneyebilirsiniz. Yanıtlar
            yalnızca indekslenmiş yazılara dayanır.
          </p>
        )}
        <p className={`mt-3 font-mono text-[11px] ${muted}`}>
          İstek:{' '}
          {canViewLogs ? (
            <Link
              href={`/ai-logs?q=${encodeURIComponent(result.requestId)}`}
              className="text-violet-500 hover:underline"
            >
              {result.requestId}
            </Link>
          ) : (
            result.requestId
          )}
        </p>
      </article>

      {result.sources.length > 0 && (
        <div>
          <h2 className={`mb-2 text-xs font-semibold uppercase ${muted}`}>
            Kaynak yazılar
          </h2>
          <ul className="space-y-2">
            {result.sources.map(src => (
              <li
                key={src.postId}
                id={`rag-source-${src.postId}`}
                className={`flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm ${
                  dark
                    ? 'border-slate-800 bg-slate-900/50'
                    : 'border-gray-200 bg-white'
                }`}
              >
                <span className={`font-mono text-xs ${muted}`}>
                  [{src.postId}]
                </span>
                <Link
                  href={`/posts/${src.postId}/edit`}
                  className={`font-medium hover:underline ${
                    dark ? 'text-white' : 'text-gray-900'
                  }`}
                >
                  {src.title}
                </Link>
                {src.cited && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      dark
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    Atıf yapıldı
                  </span>
                )}
                <span
                  className={`ml-auto font-mono text-xs tabular-nums ${muted}`}
                  title={`Kosinüs benzerliği: ${src.score}`}
                >
                  benzerlik {src.score.toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
