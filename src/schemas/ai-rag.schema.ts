import { z } from 'zod'

export const RAG_QUESTION_MIN = 3
export const RAG_QUESTION_MAX = 1000

/** POST /api/v1/ai/rag/ask gövdesi — backend: @NotBlank + @Size(3, 1000) */
export const ragAskSchema = z.object({
  question: z
    .string()
    .trim()
    .min(RAG_QUESTION_MIN, `Soru en az ${RAG_QUESTION_MIN} karakter olmalıdır`)
    .max(
      RAG_QUESTION_MAX,
      `Soru en fazla ${RAG_QUESTION_MAX} karakter olabilir`,
    ),
})

export type RagAskInput = z.infer<typeof ragAskSchema>
