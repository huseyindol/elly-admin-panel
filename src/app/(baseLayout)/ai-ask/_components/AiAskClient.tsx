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

const FOCUS_RING =
  'outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2'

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
  const hintId = useId()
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
  const isEmpty = question.trim().length === 0
  const muted = isDarkMode ? 'text-slate-400' : 'text-gray-600'

  // Ekran okuyucu için kısa özet — bölge her zaman DOM'da (role="status")
  let liveSummary = ''
  if (ask.isPending) liveSummary = 'Yanıt aranıyor'
  else if (ask.isSuccess && ask.data)
    liveSummary = ask.data.answered
      ? `Yanıt hazır, ${ask.data.sources.length} kaynak`
      : 'Yanıt bulunamadı: yazılarda ilgili bilgi yok'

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
          aria-describedby={validationError ? `${errorId} ${hintId}` : hintId}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          placeholder="Örn: Multi-tenant mimaride veritabanı nasıl seçiliyor?"
          className={`w-full resize-y rounded-xl px-4 py-3 text-sm transition-colors ${FOCUS_RING} ${
            isDarkMode
              ? 'border border-slate-700/50 bg-slate-800/50 text-white placeholder-slate-500 focus:border-violet-500'
              : 'border border-gray-200 bg-white text-gray-900 placeholder-gray-500 focus:border-violet-500'
          }`}
        />
        {validationError && (
          <p
            id={errorId}
            role="alert"
            className={`text-sm ${isDarkMode ? 'text-rose-300' : 'text-rose-700'}`}
          >
            {validationError}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id={hintId} className={`text-xs ${muted}`}>
            {question.length}/{RAG_QUESTION_MAX} karakter · Ctrl/⌘ + Enter ile
            gönder
            {isEmpty && ' · Göndermek için bir soru yazın'}
          </p>
          <button
            type="submit"
            disabled={ask.isPending || isEmpty}
            aria-describedby={hintId}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${FOCUS_RING} bg-violet-600 text-white enabled:hover:bg-violet-500 disabled:cursor-not-allowed ${
              isDarkMode
                ? 'disabled:bg-slate-700 disabled:text-slate-200'
                : 'disabled:bg-gray-200 disabled:text-gray-700'
            }`}
          >
            {ask.isPending ? (
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                />
                <span>Yanıt aranıyor...</span>
              </span>
            ) : (
              'Sor'
            )}
          </button>
        </div>
      </form>

      <div role="status" className="sr-only">
        {liveSummary}
      </div>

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
          <p className="mt-1 break-words">{errorView.message}</p>
          {errorView.indexUnavailable && (
            <p className="mt-2">
              {isAdmin ? (
                <>
                  Yukarıdaki{' '}
                  <a
                    href="#rag-status"
                    onClick={() =>
                      document.getElementById('rag-status')?.focus()
                    }
                    className={`rounded font-semibold underline ${FOCUS_RING}`}
                  >
                    İçerik İndeksi
                  </a>{' '}
                  kartından durumu kontrol edip &quot;Yeniden indeksle&quot; ile
                  indekslemeyi başlatabilirsiniz.
                </>
              ) : (
                'Lütfen bir yöneticiye başvurun; yazıların yeniden indekslenmesi gerekiyor olabilir.'
              )}
            </p>
          )}
        </div>
      )}

      <section aria-busy={ask.isPending}>
        {ask.isPending && (
          <div
            aria-hidden="true"
            className={`h-32 w-full animate-pulse rounded-xl ${
              isDarkMode ? 'bg-slate-800' : 'bg-slate-200'
            }`}
          />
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

function formatScore(score: number): string {
  return score.toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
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
  const titles = useMemo(
    () => new Map(result.sources.map(s => [s.postId, s.title])),
    [result.sources],
  )
  const segments = useMemo(
    () => splitAnswerCitations(result.answer, new Set(titles.keys())),
    [result.answer, titles],
  )
  const muted = dark ? 'text-slate-400' : 'text-gray-600'
  const link = dark ? 'text-violet-300' : 'text-violet-700'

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
        <h2 className={`mb-2 text-sm font-semibold ${muted}`}>
          {result.answered ? 'Yanıt' : 'Yazılarda bulunamadı'}
        </h2>
        {/* Düz metin: React metin düğümü olarak render edilir (HTML yorumlanmaz) */}
        <p
          className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${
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
                // Ad görünen "[id]" ile başlar (label-in-name), başlık eklenir
                aria-label={`${seg.raw} Kaynak: ${titles.get(seg.postId) ?? ''}`}
                title={titles.get(seg.postId)}
                onClick={() =>
                  document.getElementById(`rag-source-${seg.postId}`)?.focus()
                }
                className={`rounded font-mono text-xs font-semibold hover:underline ${FOCUS_RING} ${link}`}
              >
                {seg.raw}
              </a>
            ),
          )}
        </p>
        {!result.answered && (
          <p className={`mt-2 text-sm ${muted}`}>
            Soruyu farklı kelimelerle sormayı deneyebilirsiniz. Yanıtlar
            yalnızca indekslenmiş yazılara dayanır.
          </p>
        )}
        <p className={`mt-3 break-all font-mono text-xs ${muted}`}>
          İstek:{' '}
          {canViewLogs ? (
            <Link
              href={`/ai-logs?q=${encodeURIComponent(result.requestId)}`}
              className={`rounded hover:underline ${FOCUS_RING} ${link}`}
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
          <h2 className={`mb-2 text-sm font-semibold ${muted}`}>
            Kaynak yazılar
          </h2>
          <ul className="space-y-2">
            {result.sources.map(src => (
              <li
                key={src.postId}
                id={`rag-source-${src.postId}`}
                tabIndex={-1}
                className={`flex scroll-mt-24 flex-wrap items-center gap-2 rounded-lg border p-3 text-sm outline-none target:ring-2 target:ring-violet-500 focus:ring-2 focus:ring-violet-500 ${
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
                  className={`min-w-0 break-words rounded font-medium hover:underline ${FOCUS_RING} ${
                    dark ? 'text-white' : 'text-gray-900'
                  }`}
                >
                  {src.title}
                </Link>
                {src.cited && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      dark
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    Atıf yapıldı
                  </span>
                )}
                <span
                  className={`ml-auto font-mono text-xs tabular-nums ${muted}`}
                  title={`Kosinüs benzerliği (0–1): ${src.score}`}
                >
                  Benzerlik: {formatScore(src.score)}
                  <span className="sr-only"> (1 üzerinden)</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
