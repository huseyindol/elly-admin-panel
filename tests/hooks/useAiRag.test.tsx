import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  aiRagKeys,
  RAG_STATUS_POLL_MS,
  useAskRag,
  useRagStatus,
  useReindexRag,
} from '@/app/_hooks/useAiRag'
import type {
  AiRagAskResponse,
  AiRagStatus,
} from '@/app/_services/ai-rag.services'

const mockAsk = vi.fn()
const mockStatus = vi.fn()
const mockReindex = vi.fn()

vi.mock('@/app/_services/ai-rag.services', () => ({
  askRagService: (...a: unknown[]) => mockAsk(...a),
  getRagStatusService: (...a: unknown[]) => mockStatus(...a),
  reindexRagService: (...a: unknown[]) => mockReindex(...a),
}))

const status = (over: Partial<AiRagStatus> = {}): AiRagStatus => ({
  ready: true,
  totalPosts: 10,
  indexedPosts: 10,
  chunkCount: 50,
  lastIndexedAt: null,
  embeddingModel: 'gemini-embedding-2',
  dimensions: 768,
  pendingTasks: 0,
  lastError: null,
  lastErrorAt: null,
  ...over,
})

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, wrapper }
}

/** Gözlemcinin etkin refetchInterval değeri (fonksiyon ise çözülmüş). */
function activeInterval(client: QueryClient) {
  const query = client.getQueryCache().find({ queryKey: aiRagKeys.status() })
  const opt = query?.observers[0]?.options.refetchInterval
  return typeof opt === 'function' ? opt(query!) : opt
}

beforeEach(() => {
  mockAsk.mockReset()
  mockStatus.mockReset()
  mockReindex.mockReset()
})

describe('useRagStatus', () => {
  it('enabled=false iken istek atmaz', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => useRagStatus(false), { wrapper })

    await new Promise(r => setTimeout(r, 20))
    expect(mockStatus).not.toHaveBeenCalled()
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('varsayılan enabled=true ile durumu çeker', async () => {
    mockStatus.mockResolvedValueOnce(status())
    const { wrapper } = setup()
    const { result } = renderHook(() => useRagStatus(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(status())
  })

  it('pendingTasks > 0 iken yoklama aralığı 4 sn', async () => {
    mockStatus.mockResolvedValue(status({ pendingTasks: 2 }))
    const { client, wrapper } = setup()
    const { result } = renderHook(() => useRagStatus(true), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(activeInterval(client)).toBe(RAG_STATUS_POLL_MS)
    expect(RAG_STATUS_POLL_MS).toBe(4000)
  })

  it('pendingTasks = 0 iken yoklama kapalı', async () => {
    mockStatus.mockResolvedValue(status({ pendingTasks: 0 }))
    const { client, wrapper } = setup()
    const { result } = renderHook(() => useRagStatus(true), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(activeInterval(client)).toBe(false)
  })

  it('servis hatasını isError olarak yansıtır', async () => {
    mockStatus.mockRejectedValueOnce(new Error('boom'))
    const { wrapper } = setup()
    const { result } = renderHook(() => useRagStatus(true), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('boom')
  })
})

describe('useAskRag', () => {
  it('soruyu servise iletir ve cevabı döner', async () => {
    const data: AiRagAskResponse = {
      requestId: 'r1',
      answer: 'Cevap [1]',
      answered: true,
      sources: [],
    }
    mockAsk.mockResolvedValueOnce(data)
    const { wrapper } = setup()
    const { result } = renderHook(() => useAskRag(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync('Nedir?')
    })

    expect(mockAsk).toHaveBeenCalledWith('Nedir?')
    await waitFor(() => expect(result.current.data).toEqual(data))
  })

  it('hatayı isError ile yüzeye çıkarır', async () => {
    mockAsk.mockRejectedValueOnce(new Error('fail'))
    const { wrapper } = setup()
    const { result } = renderHook(() => useAskRag(), { wrapper })

    await act(async () => {
      result.current.mutate('Nedir?')
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})

describe('useReindexRag', () => {
  it('202 gövdesini status query cache’ine yazar ve yoklamayı başlatır', async () => {
    const accepted = status({ pendingTasks: 3 })
    mockReindex.mockResolvedValueOnce(accepted)
    const { client, wrapper } = setup()
    const { result } = renderHook(() => useReindexRag(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(true)
    })

    expect(mockReindex).toHaveBeenCalledWith(true)
    expect(client.getQueryData(aiRagKeys.status())).toEqual(accepted)
  })

  it('hata durumunda cache’i değiştirmez', async () => {
    mockReindex.mockRejectedValueOnce(new Error('409'))
    const { client, wrapper } = setup()
    const { result } = renderHook(() => useReindexRag(), { wrapper })

    await act(async () => {
      result.current.mutate(false)
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(client.getQueryData(aiRagKeys.status())).toBeUndefined()
  })
})
