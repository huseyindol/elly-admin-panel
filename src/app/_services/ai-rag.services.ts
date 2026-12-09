import { unwrapOrThrow } from '@/lib/api/api-error'
import type { BaseResponse } from '@/types/BaseResponse'
import { fetcher } from '@/utils/services/fetcher'

/**
 * RAG — "İçeriğe Sor" (pgvector + Gemini embedding).
 * Sözleşme: elly-backend/docs/NEXTJS_API_GUIDE.md → "RAG — İçeriğe Sor".
 * - ask: posts:create | posts:update (EDITOR+)
 * - reindex / status: ADMIN + SUPER_ADMIN
 */
const BASE = '/api/v1/ai/rag'

export interface AiRagSource {
  postId: number
  title: string
  slug: string
  /** Kosinüs benzerliği (0–1) */
  score: number
  /** Cevapta bu kaynağa atıf yapıldı mı */
  cited: boolean
}

export interface AiRagAskResponse {
  requestId: string
  /** DÜZ METİN — HTML olarak render edilmez; `[postId]` atıf işaretleri içerebilir */
  answer: string
  answered: boolean
  sources: AiRagSource[]
}

export interface AiRagStatus {
  ready: boolean
  totalPosts: number
  indexedPosts: number
  chunkCount: number
  lastIndexedAt: string | null
  embeddingModel: string
  dimensions: number
  pendingTasks: number
  lastError: string | null
  lastErrorAt: string | null
}

export const askRagService = async (
  question: string,
): Promise<AiRagAskResponse> => {
  const response: BaseResponse<AiRagAskResponse> = await fetcher(
    `${BASE}/ask`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    },
  )
  return unwrapOrThrow(response, 'Soru yanıtlanamadı')
}

export const getRagStatusService = async (): Promise<AiRagStatus> => {
  const response: BaseResponse<AiRagStatus> = await fetcher(`${BASE}/status`, {
    method: 'GET',
  })
  return unwrapOrThrow(response, 'İndeks durumu alınamadı')
}

export const reindexRagService = async (
  force = false,
): Promise<AiRagStatus> => {
  const response: BaseResponse<AiRagStatus> = await fetcher(
    `${BASE}/reindex?force=${force ? 'true' : 'false'}`,
    { method: 'POST' },
  )
  return unwrapOrThrow(response, 'Yeniden indeksleme başlatılamadı')
}
