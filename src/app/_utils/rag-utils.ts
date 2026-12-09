/** Backend guardrail ile aynı biçim: `[12]` (AiRagService.INLINE_CITATION) */
const INLINE_CITATION = /\[(\d{1,18})\]/g

export type AnswerSegment =
  | { type: 'text'; value: string }
  | { type: 'cite'; postId: number; raw: string }

/**
 * RAG cevabını (düz metin) metin + atıf parçalarına böler. Yalnız `sourceIds`
 * içindeki postId'ler atıf olur; diğer `[n]` işaretleri metin olarak kalır.
 * Çıktı React'te metin düğümü olarak render edilir — HTML yorumlanmaz.
 */
export function splitAnswerCitations(
  answer: string,
  sourceIds: ReadonlySet<number>,
): AnswerSegment[] {
  const segments: AnswerSegment[] = []
  let last = 0

  for (const match of answer.matchAll(INLINE_CITATION)) {
    const postId = Number(match[1])
    if (!sourceIds.has(postId)) continue
    const start = match.index ?? 0
    if (start > last) {
      segments.push({ type: 'text', value: answer.slice(last, start) })
    }
    segments.push({ type: 'cite', postId, raw: match[0] })
    last = start + match[0].length
  }

  if (last < answer.length) {
    segments.push({ type: 'text', value: answer.slice(last) })
  }
  return segments
}

export interface RagErrorView {
  title: string
  message: string
  /** 422 RAG_INDEX_UNAVAILABLE — arayüz rol bazlı yönlendirme gösterir */
  indexUnavailable?: boolean
}

interface ErrorLike {
  message?: string
  status?: number
  errorCode?: string | null
}

/** RAG uçlarındaki hata kodlarını kullanıcıya gösterilebilir metne çevirir. */
export function describeRagError(error: unknown): RagErrorView {
  const e = (error ?? {}) as ErrorLike
  const message = e.message || 'Beklenmeyen bir hata oluştu.'

  if (e.errorCode === 'RAG_INDEX_UNAVAILABLE') {
    // İki neden: pgvector kurulmamış ya da geçerli model için indeks boş
    // ("yeniden indeksleme gerekiyor") — backend'in Türkçe mesajı gösterilir.
    return {
      title: 'İçerik indeksi henüz hazır değil',
      message:
        e.message ||
        'Yazı indeksi bu site için henüz kullanılamıyor; kurulum veya yeniden indeksleme gerekiyor.',
      indexUnavailable: true,
    }
  }
  if (e.errorCode === 'AI_GENERATION_FAILED') {
    return { title: 'Yapay zekâ yanıt üretemedi', message }
  }
  if (e.status === 409 || e.errorCode === 'CONFLICT') {
    return {
      title: 'Yeniden indeksleme zaten sürüyor',
      message: 'Mevcut indeksleme bitince tekrar deneyebilirsiniz.',
    }
  }
  if (e.status === 429 || e.errorCode === 'TOO_MANY_REQUESTS') {
    return {
      title: 'İndeksleme kuyruğu dolu',
      message: 'Lütfen biraz sonra tekrar deneyin.',
    }
  }
  if (e.status === 403 || e.errorCode === 'ACCESS_DENIED') {
    return {
      title: 'Yetkiniz yok',
      message: 'Bu işlem için yetkiniz bulunmuyor.',
    }
  }
  if (e.status === 400 || e.errorCode === 'VALIDATION_ERROR') {
    return { title: 'Geçersiz soru', message }
  }
  return { title: 'İşlem başarısız', message }
}
