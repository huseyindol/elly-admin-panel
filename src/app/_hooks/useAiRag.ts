'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  askRagService,
  getRagStatusService,
  reindexRagService,
  type AiRagStatus,
} from '../_services/ai-rag.services'

export const aiRagKeys = {
  all: ['ai-rag'] as const,
  status: () => [...aiRagKeys.all, 'status'] as const,
}

/** İndeksleme sürerken (pendingTasks > 0) durum bu aralıkla yoklanır. */
export const RAG_STATUS_POLL_MS = 4_000

export function ragStatusRefetchInterval(
  status: AiRagStatus | undefined,
): number | false {
  return status && status.pendingTasks > 0 ? RAG_STATUS_POLL_MS : false
}

/** GET /ai/rag/status — yalnız ADMIN + SUPER_ADMIN; yetkisiz rolde sorguyu başlatma. */
export function useRagStatus(enabled = true) {
  return useQuery({
    queryKey: aiRagKeys.status(),
    queryFn: () => getRagStatusService(),
    staleTime: 15_000,
    enabled,
    refetchInterval: query => ragStatusRefetchInterval(query.state.data),
  })
}

export function useAskRag() {
  return useMutation({
    mutationFn: (question: string) => askRagService(question),
  })
}

export function useReindexRag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (force: boolean) => reindexRagService(force),
    onSuccess: status => {
      // 202 gövdesi güncel durumdur (pendingTasks ≥ 1) → yoklama hemen başlar
      qc.setQueryData(aiRagKeys.status(), status)
    },
  })
}
