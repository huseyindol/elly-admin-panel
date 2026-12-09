'use client'

import { useId, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/app/_components'
import { useAdminTheme } from '@/app/_hooks'
import { useRagStatus, useReindexRag } from '@/app/_hooks/useAiRag'
import { formatAbsoluteTime } from '@/app/_utils/dateUtils'
import { describeRagError } from '@/app/_utils/rag-utils'

const FOCUS_RING =
  'outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2'

/** ADMIN + SUPER_ADMIN: RAG indeks durumu ve "Yeniden indeksle". */
export function RagStatusCard() {
  const { isDarkMode } = useAdminTheme()
  const { data: status, isLoading, isError, error } = useRagStatus(true)
  const reindex = useReindexRag()
  const [confirmForce, setConfirmForce] = useState(false)

  const reasonId = useId()
  const muted = isDarkMode ? 'text-slate-400' : 'text-gray-600'
  const running = (status?.pendingTasks ?? 0) > 0

  // Düğmeler kapalıysa nedeni görünür metin + aria-describedby ile söylenir
  let disabledReason: string | null = null
  if (isLoading) disabledReason = 'İndeks durumu yükleniyor.'
  else if (isError || !status)
    disabledReason = 'İndeks durumu alınamadığı için indeksleme başlatılamaz.'
  else if (!status.ready)
    disabledReason = 'İndeks kurulmadığı için indeksleme başlatılamaz.'
  else if (running)
    disabledReason = 'Süren indeksleme bitince yeniden başlatabilirsiniz.'
  else if (reindex.isPending) disabledReason = 'İndeksleme başlatılıyor.'
  const disabled = disabledReason !== null
  // Kota vb. hatayla yarıda kalan indeksleme (backend: lastError + eksik sayı)
  const partial =
    !!status?.ready &&
    !!status.lastError &&
    status.indexedPosts < status.totalPosts

  const startReindex = (force: boolean) => {
    reindex.mutate(force, {
      onSuccess: () => {
        toast.success(
          force
            ? 'Tüm yazılar yeniden indeksleniyor'
            : 'Değişen yazılar indeksleniyor',
        )
      },
      onError: err => {
        const view = describeRagError(err)
        toast.error(view.title, { description: view.message })
      },
      onSettled: () => setConfirmForce(false),
    })
  }

  return (
    <section
      id="rag-status"
      tabIndex={-1}
      aria-labelledby="rag-status-title"
      className={`scroll-mt-24 rounded-xl border p-4 outline-none focus:ring-2 focus:ring-violet-500 ${
        isDarkMode
          ? 'border-slate-800 bg-slate-900/50'
          : 'border-gray-200 bg-white'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2
          id="rag-status-title"
          className={`text-sm font-semibold ${
            isDarkMode ? 'text-white' : 'text-gray-900'
          }`}
        >
          İçerik İndeksi
        </h2>
        {status && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              status.ready
                ? isDarkMode
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-emerald-100 text-emerald-800'
                : isDarkMode
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-amber-100 text-amber-800'
            }`}
          >
            {status.ready ? 'Hazır' : 'Kurulmamış'}
          </span>
        )}
        {/* Sürekli DOM'da duran canlı bölge */}
        <span
          role="status"
          className={`flex items-center gap-1.5 text-xs ${
            isDarkMode ? 'text-violet-300' : 'text-violet-700'
          }`}
        >
          {running && (
            <>
              <span
                aria-hidden="true"
                className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
              />
              İndeksleme sürüyor ({status?.pendingTasks})
            </>
          )}
          {isLoading && <span className="sr-only">Yükleniyor</span>}
        </span>

        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => startReindex(false)}
            disabled={disabled}
            aria-describedby={disabled ? reasonId : undefined}
            className={`rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition-colors enabled:hover:bg-violet-500 disabled:cursor-not-allowed ${FOCUS_RING} ${
              isDarkMode
                ? 'disabled:bg-slate-700 disabled:text-slate-200'
                : 'disabled:bg-gray-200 disabled:text-gray-700'
            }`}
          >
            Yeniden indeksle
          </button>
          <button
            type="button"
            onClick={() => setConfirmForce(true)}
            disabled={disabled}
            aria-describedby={disabled ? reasonId : undefined}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed ${FOCUS_RING} ${
              isDarkMode
                ? 'bg-slate-800 text-slate-200 enabled:hover:bg-slate-700 disabled:text-slate-400'
                : 'bg-gray-100 text-gray-800 enabled:hover:bg-gray-200 disabled:text-gray-600'
            }`}
          >
            Tümünü yeniden indeksle
          </button>
        </div>
      </div>

      {disabledReason && (
        <p id={reasonId} className={`mb-3 text-xs ${muted}`}>
          {disabledReason}
        </p>
      )}

      {isLoading && (
        <div
          aria-hidden="true"
          className={`h-16 w-full animate-pulse rounded-lg ${
            isDarkMode ? 'bg-slate-800' : 'bg-slate-200'
          }`}
        />
      )}

      {isError && (
        <p
          role="alert"
          className={`text-sm ${isDarkMode ? 'text-rose-300' : 'text-rose-700'}`}
        >
          {describeRagError(error).message}
        </p>
      )}

      {status && !status.ready && (
        <p className={`text-sm ${muted}`}>
          Bu sitede yazı indeksi (pgvector) henüz kurulmamış. Veritabanı
          kurulumu tamamlanana kadar &quot;İçeriğe Sor&quot; kullanılamaz.
        </p>
      )}

      {status?.ready && (
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Stat
            label="İndeksli yazı"
            value={`${status.indexedPosts} / ${status.totalPosts}`}
            dark={isDarkMode}
          />
          <Stat
            label="Parça (chunk)"
            value={status.chunkCount.toLocaleString('tr-TR')}
            dark={isDarkMode}
          />
          <Stat
            label="Son indeksleme"
            value={formatAbsoluteTime(status.lastIndexedAt)}
            dark={isDarkMode}
          />
          <Stat
            label="Model"
            value={`${status.embeddingModel} · ${status.dimensions}`}
            dark={isDarkMode}
            breakAll
          />
        </dl>
      )}

      {status?.lastError && (
        <div
          className={`mt-3 break-words rounded-lg p-3 text-sm ${
            isDarkMode
              ? 'bg-rose-500/10 text-rose-300'
              : 'bg-rose-50 text-rose-700'
          }`}
        >
          {partial && (
            <p className="mb-1 font-semibold">
              Kısmi indeks ({status.indexedPosts}/{status.totalPosts}): bazı
              yazılar indekslenemedi.
            </p>
          )}
          <p>
            Son hata ({formatAbsoluteTime(status.lastErrorAt)}):{' '}
            {status.lastError}
          </p>
          {partial && (
            <p className="mt-1">
              Sorun giderildiğinde (ör. günlük AI kotası yenilendiğinde)
              &quot;Yeniden indeksle&quot; ile kalan yazıları
              tamamlayabilirsiniz.
            </p>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmForce}
        onClose={() => setConfirmForce(false)}
        onConfirm={() => startReindex(true)}
        title="Tüm yazılar yeniden indekslensin mi?"
        message="Değişmeyenler dahil tüm yazılar yeniden embed edilir; AI kotasından token harcar. Yalnızca embedding modeli değiştiğinde veya indeks bozulduğunda gereklidir."
        confirmText="Evet, tümünü yeniden indeksle"
        variant="warning"
        isLoading={reindex.isPending}
      />
    </section>
  )
}

function Stat({
  label,
  value,
  dark,
  breakAll = false,
}: Readonly<{
  label: string
  value: string
  dark: boolean
  breakAll?: boolean
}>) {
  return (
    <div>
      <dt className={`text-sm ${dark ? 'text-slate-400' : 'text-gray-600'}`}>
        {label}
      </dt>
      <dd
        className={`mt-0.5 font-mono text-sm font-semibold ${
          breakAll ? 'break-all' : ''
        } ${dark ? 'text-white' : 'text-gray-900'}`}
      >
        {value}
      </dd>
    </div>
  )
}
