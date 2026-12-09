'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/app/_components'
import { useAdminTheme } from '@/app/_hooks'
import { useRagStatus, useReindexRag } from '@/app/_hooks/useAiRag'
import { formatAbsoluteTime } from '@/app/_utils/dateUtils'
import { describeRagError } from '@/app/_utils/rag-utils'

/** ADMIN + SUPER_ADMIN: RAG indeks durumu ve "Yeniden indeksle". */
export function RagStatusCard() {
  const { isDarkMode } = useAdminTheme()
  const { data: status, isLoading, isError, error } = useRagStatus(true)
  const reindex = useReindexRag()
  const [confirmForce, setConfirmForce] = useState(false)

  const muted = isDarkMode ? 'text-slate-400' : 'text-gray-500'
  const running = (status?.pendingTasks ?? 0) > 0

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
      aria-labelledby="rag-status-title"
      className={`rounded-xl border p-4 ${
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
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              status.ready
                ? isDarkMode
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-emerald-100 text-emerald-700'
                : isDarkMode
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-amber-100 text-amber-700'
            }`}
          >
            {status.ready ? 'Hazır' : 'Kurulmamış'}
          </span>
        )}
        {running && (
          <span
            role="status"
            className="flex items-center gap-1.5 text-xs text-violet-500"
          >
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-violet-500/30 border-t-violet-500" />
            İndeksleme sürüyor ({status?.pendingTasks})
          </span>
        )}

        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => startReindex(false)}
            disabled={!status?.ready || running || reindex.isPending}
            className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-violet-500 disabled:opacity-50"
          >
            Yeniden indeksle
          </button>
          <button
            type="button"
            onClick={() => setConfirmForce(true)}
            disabled={!status?.ready || running || reindex.isPending}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
              isDarkMode
                ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Tümünü zorla
          </button>
        </div>
      </div>

      {isLoading && (
        <div
          className={`h-16 w-full animate-pulse rounded-lg ${
            isDarkMode ? 'bg-slate-800' : 'bg-slate-200'
          }`}
        />
      )}

      {isError && (
        <p
          role="alert"
          className={`text-sm ${isDarkMode ? 'text-rose-300' : 'text-rose-600'}`}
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
          />
        </dl>
      )}

      {status?.lastError && (
        <p
          className={`mt-3 rounded-lg p-2 text-xs ${
            isDarkMode
              ? 'bg-rose-500/10 text-rose-300'
              : 'bg-rose-50 text-rose-700'
          }`}
        >
          Son hata ({formatAbsoluteTime(status.lastErrorAt)}):{' '}
          {status.lastError}
        </p>
      )}

      <ConfirmDialog
        isOpen={confirmForce}
        onClose={() => setConfirmForce(false)}
        onConfirm={() => startReindex(true)}
        title="Tüm yazılar yeniden indekslensin mi?"
        message="Değişmeyenler dahil tüm yazılar yeniden embed edilir; AI kotasından token harcar. Yalnızca embedding modeli değiştiğinde veya indeks bozulduğunda gereklidir."
        confirmText="Tümünü yeniden indeksle"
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
}: Readonly<{ label: string; value: string; dark: boolean }>) {
  return (
    <div>
      <dt
        className={`text-[11px] ${dark ? 'text-slate-400' : 'text-gray-500'}`}
      >
        {label}
      </dt>
      <dd
        className={`mt-0.5 font-mono text-sm font-semibold ${
          dark ? 'text-white' : 'text-gray-900'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}
