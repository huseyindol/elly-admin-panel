import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RagStatusCard } from '@/app/(baseLayout)/ai-ask/_components/RagStatusCard'
import type { AiRagStatus } from '@/app/_services/ai-rag.services'

const mockStatus = vi.fn()
const mockReindex = vi.fn()
const toastError = vi.fn()
const toastSuccess = vi.fn()

vi.mock('@/app/_services/ai-rag.services', () => ({
  askRagService: vi.fn(),
  getRagStatusService: (...a: unknown[]) => mockStatus(...a),
  reindexRagService: (...a: unknown[]) => mockReindex(...a),
}))
vi.mock('@/app/_hooks', () => ({
  useAdminTheme: () => ({ isDarkMode: false }),
}))
vi.mock('@/app/_components', () => ({
  ConfirmDialog: ({
    isOpen,
    onConfirm,
    confirmText,
  }: {
    isOpen: boolean
    onConfirm: () => void
    confirmText: string
  }) => (isOpen ? <button onClick={onConfirm}>{confirmText}</button> : null),
}))
vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
  },
}))

const status = (over: Partial<AiRagStatus> = {}): AiRagStatus => ({
  ready: true,
  totalPosts: 42,
  indexedPosts: 40,
  chunkCount: 315,
  lastIndexedAt: null,
  embeddingModel: 'gemini-embedding-2',
  dimensions: 768,
  pendingTasks: 0,
  lastError: null,
  lastErrorAt: null,
  ...over,
})

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <RagStatusCard />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mockStatus.mockReset()
  mockReindex.mockReset()
  toastError.mockReset()
  toastSuccess.mockReset()
})

describe('RagStatusCard', () => {
  it('hazır indeks: istatistikleri ve butonları gösterir', async () => {
    mockStatus.mockResolvedValue(status())
    renderCard()
    expect(await screen.findByText('Hazır')).toBeInTheDocument()
    expect(screen.getByText('40 / 42')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Yeniden indeksle' }),
    ).toBeEnabled()
  })

  it('kurulmamış indeks: uyarı gösterir, butonlar pasif', async () => {
    mockStatus.mockResolvedValue(status({ ready: false }))
    renderCard()
    expect(await screen.findByText('Kurulmamış')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Yeniden indeksle' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Tümünü yeniden indeksle' }),
    ).toBeDisabled()
  })

  it('kurulmamış indekste düğmelerin pasif olma nedeni açıklanır', async () => {
    mockStatus.mockResolvedValue(status({ ready: false }))
    renderCard()
    await screen.findByText('Kurulmamış')
    expect(
      screen.getByRole('button', { name: 'Yeniden indeksle' }),
    ).toHaveAccessibleDescription(/İndeks kurulmadığı için/)
  })

  it('pendingTasks > 0: ilerleme göstergesi, butonlar pasif', async () => {
    mockStatus.mockResolvedValue(status({ pendingTasks: 2 }))
    renderCard()
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'İndeksleme sürüyor (2)',
      ),
    )
    expect(
      screen.getByRole('button', { name: 'Yeniden indeksle' }),
    ).toBeDisabled()
  })

  it('lastError varsa gösterilir', async () => {
    mockStatus.mockResolvedValue(status({ lastError: 'quota aşıldı' }))
    renderCard()
    expect(await screen.findByText(/quota aşıldı/)).toBeInTheDocument()
  })

  it('kota vb. hatayla yarım kalan indeks: kısmi indeks uyarısı + lastError', async () => {
    mockStatus.mockResolvedValue(
      status({
        indexedPosts: 12,
        totalPosts: 42,
        lastError: 'Günlük istek kotası doldu',
      }),
    )
    renderCard()
    expect(
      await screen.findByText(/Kısmi indeks \(12\/42\)/),
    ).toBeInTheDocument()
    expect(screen.getByText(/Günlük istek kotası doldu/)).toBeInTheDocument()
  })

  it('lastError yoksa eksik sayı kısmi indeks sayılmaz (boş içerikli yazılar)', async () => {
    mockStatus.mockResolvedValue(status({ indexedPosts: 40, totalPosts: 42 }))
    renderCard()
    await screen.findByText('Hazır')
    expect(screen.queryByText(/Kısmi indeks/)).toBeNull()
  })

  it('durum hatası alert olarak gösterilir', async () => {
    mockStatus.mockRejectedValue(new Error('sunucu hatası'))
    renderCard()
    expect(await screen.findByRole('alert')).toHaveTextContent('sunucu hatası')
  })

  it('Yeniden indeksle force=false ile çağırır ve başarı toast’ı verir', async () => {
    mockStatus.mockResolvedValue(status())
    mockReindex.mockResolvedValue(status({ pendingTasks: 1 }))
    renderCard()
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'Yeniden indeksle' }),
    )
    await waitFor(() => expect(mockReindex).toHaveBeenCalledWith(false))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('(1)'),
    )
  })

  it('Tümünü yeniden indeksle onaydan sonra force=true ile çağırır', async () => {
    mockStatus.mockResolvedValue(status())
    mockReindex.mockResolvedValue(status({ pendingTasks: 1 }))
    renderCard()
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'Tümünü yeniden indeksle' }),
    )
    expect(mockReindex).not.toHaveBeenCalled()
    await user.click(
      screen.getByRole('button', { name: 'Evet, tümünü yeniden indeksle' }),
    )
    await waitFor(() => expect(mockReindex).toHaveBeenCalledWith(true))
  })

  it.each([
    [409, 'Yeniden indeksleme zaten sürüyor'],
    [429, 'İndeksleme kuyruğu dolu'],
  ])('%i hatasında anlamlı toast', async (code, title) => {
    mockStatus.mockResolvedValue(status())
    mockReindex.mockRejectedValue(
      Object.assign(new Error('x'), { status: code }),
    )
    renderCard()
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'Yeniden indeksle' }),
    )
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(title, expect.anything()),
    )
  })
})
