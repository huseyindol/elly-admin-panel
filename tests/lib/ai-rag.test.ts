import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  askRagService,
  getRagStatusService,
  reindexRagService,
  type AiRagStatus,
} from '@/app/_services/ai-rag.services'
import {
  RAG_STATUS_POLL_MS,
  ragStatusRefetchInterval,
} from '@/app/_hooks/useAiRag'
import { describeRagError, splitAnswerCitations } from '@/app/_utils/rag-utils'
import { ApiError } from '@/lib/api/api-error'
import { ragAskSchema } from '@/schemas/ai-rag.schema'

const mockFetcher = vi.fn()

vi.mock('@/utils/services/fetcher', () => ({
  fetcher: (...args: unknown[]) => mockFetcher(...args),
}))

const status = (over: Partial<AiRagStatus> = {}): AiRagStatus => ({
  ready: true,
  totalPosts: 42,
  indexedPosts: 40,
  chunkCount: 315,
  lastIndexedAt: '2026-12-09T13:45:12.000+00:00',
  embeddingModel: 'gemini-embedding-2',
  dimensions: 768,
  pendingTasks: 0,
  lastError: null,
  lastErrorAt: null,
  ...over,
})

describe('ai-rag.services', () => {
  beforeEach(() => mockFetcher.mockReset())

  it('askRagService POST /api/v1/ai/rag/ask gövdesiyle çağırır ve data döner', async () => {
    const data = {
      requestId: 'r1',
      answer: 'Cevap [12].',
      answered: true,
      sources: [
        { postId: 12, title: 'T', slug: 't', score: 0.81, cited: true },
      ],
    }
    mockFetcher.mockResolvedValueOnce({ result: true, data })

    await expect(askRagService('Soru nedir?')).resolves.toEqual(data)
    expect(mockFetcher).toHaveBeenCalledWith(
      '/api/v1/ai/rag/ask',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ question: 'Soru nedir?' }),
      }),
    )
  })

  it('askRagService result=false → ApiError (errorCode + status korunur)', async () => {
    mockFetcher.mockResolvedValueOnce({
      result: false,
      status: 422,
      errorCode: 'RAG_INDEX_UNAVAILABLE',
      message: 'İndeks yok',
    })

    const err = await askRagService('Soru').catch(e => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(422)
    expect(err.errorCode).toBe('RAG_INDEX_UNAVAILABLE')
  })

  it('getRagStatusService GET /api/v1/ai/rag/status', async () => {
    mockFetcher.mockResolvedValueOnce({ result: true, data: status() })
    await expect(getRagStatusService()).resolves.toEqual(status())
    expect(mockFetcher).toHaveBeenCalledWith('/api/v1/ai/rag/status', {
      method: 'GET',
    })
  })

  it('reindexRagService force query parametresini gönderir', async () => {
    mockFetcher.mockResolvedValue({
      result: true,
      data: status({ pendingTasks: 1 }),
    })
    await reindexRagService()
    await reindexRagService(true)
    expect(mockFetcher).toHaveBeenNthCalledWith(
      1,
      '/api/v1/ai/rag/reindex?force=false',
      { method: 'POST' },
    )
    expect(mockFetcher).toHaveBeenNthCalledWith(
      2,
      '/api/v1/ai/rag/reindex?force=true',
      { method: 'POST' },
    )
  })
})

describe('ragAskSchema', () => {
  it('kırpılmış 3–1000 karakteri kabul eder', () => {
    const r = ragAskSchema.safeParse({ question: '  abc  ' })
    expect(r.success && r.data.question).toBe('abc')
  })

  it('3 karakterden kısa ve 1000 karakterden uzunu reddeder', () => {
    expect(ragAskSchema.safeParse({ question: ' ab ' }).success).toBe(false)
    expect(ragAskSchema.safeParse({ question: 'a'.repeat(1001) }).success).toBe(
      false,
    )
    expect(ragAskSchema.safeParse({ question: 'a'.repeat(1000) }).success).toBe(
      true,
    )
  })
})

describe('ragStatusRefetchInterval', () => {
  it('pendingTasks > 0 iken yoklar, aksi halde durur', () => {
    expect(ragStatusRefetchInterval(undefined)).toBe(false)
    expect(ragStatusRefetchInterval(status())).toBe(false)
    expect(ragStatusRefetchInterval(status({ pendingTasks: 2 }))).toBe(
      RAG_STATUS_POLL_MS,
    )
  })
})

describe('splitAnswerCitations', () => {
  it('yalnız kaynaklardaki postId işaretlerini atıfa çevirir', () => {
    const segs = splitAnswerCitations(
      'A [12] B [99] C[7]',
      new Set<number>([12, 7]),
    )
    expect(segs).toEqual([
      { type: 'text', value: 'A ' },
      { type: 'cite', postId: 12, raw: '[12]' },
      { type: 'text', value: ' B [99] C' },
      { type: 'cite', postId: 7, raw: '[7]' },
    ])
  })

  it('atıf yoksa tek metin parçası döner, HTML dokunulmadan kalır', () => {
    expect(splitAnswerCitations('<b>x</b>', new Set<number>())).toEqual([
      { type: 'text', value: '<b>x</b>' },
    ])
    expect(splitAnswerCitations('', new Set<number>())).toEqual([])
  })
})

describe('describeRagError', () => {
  const api = (status: number, errorCode: string, message = 'msg') =>
    new ApiError(message, { status, errorCode })

  it('RAG_INDEX_UNAVAILABLE → indeks hazır değil açıklaması', () => {
    const view = describeRagError(
      api(422, 'RAG_INDEX_UNAVAILABLE', 'Yeniden indeksleme gerekiyor.'),
    )
    expect(view.title).toMatch(/indeksi henüz hazır değil/)
    expect(view.message).toBe('Yeniden indeksleme gerekiyor.')
    expect(view.indexUnavailable).toBe(true)
    expect(
      describeRagError({ errorCode: 'RAG_INDEX_UNAVAILABLE' }).message,
    ).toMatch(/yeniden indeksleme gerekiyor/)
  })

  it('AI_GENERATION_FAILED → backend mesajı gösterilir', () => {
    expect(
      describeRagError(api(422, 'AI_GENERATION_FAILED', 'Kota doldu')).message,
    ).toBe('Kota doldu')
  })

  it('409 / 429 / 403 / 400 anlamlı başlık üretir', () => {
    expect(describeRagError(api(409, 'CONFLICT')).title).toMatch(/sürüyor/)
    expect(describeRagError(api(429, 'TOO_MANY_REQUESTS')).title).toMatch(
      /kuyruğu dolu/,
    )
    expect(describeRagError(api(403, 'ACCESS_DENIED')).title).toBe(
      'Yetkiniz yok',
    )
    expect(
      describeRagError(api(400, 'VALIDATION_ERROR', 'Soru kısa')).message,
    ).toBe('Soru kısa')
  })

  it('bilinmeyen hata ve null için güvenli varsayılan', () => {
    expect(describeRagError(new Error('boom'))).toEqual({
      title: 'İşlem başarısız',
      message: 'boom',
    })
    expect(describeRagError(null).message).toBe('Beklenmeyen bir hata oluştu.')
  })
})
