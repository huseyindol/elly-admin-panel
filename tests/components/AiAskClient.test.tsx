import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AiAskClient } from '@/app/(baseLayout)/ai-ask/_components/AiAskClient'
import type { AiRagAskResponse } from '@/app/_services/ai-rag.services'
import { ApiError } from '@/lib/api/api-error'

const mockAsk = vi.fn()
const perm = { any: true, superAdmin: false }
let roleLevel = 2

vi.mock('@/app/_services/ai-rag.services', () => ({
  askRagService: (...a: unknown[]) => mockAsk(...a),
  getRagStatusService: vi.fn(),
  reindexRagService: vi.fn(),
}))
vi.mock('@/app/_hooks', () => ({
  useAdminTheme: () => ({ isDarkMode: false }),
}))
vi.mock('@/hooks/usePermission', () => ({
  usePermission: () => ({
    hasAnyPermission: () => perm.any,
    isSuperAdmin: () => perm.superAdmin,
  }),
}))
vi.mock('@/utils/chat-role', () => ({ useMyRoleLevel: () => roleLevel }))
vi.mock('@/app/(baseLayout)/ai-ask/_components/RagStatusCard', () => ({
  RagStatusCard: () => <div data-testid="rag-status-card" />,
}))

const answer = (over: Partial<AiRagAskResponse> = {}): AiRagAskResponse => ({
  requestId: 'req-1',
  answer: 'Veritabanı tenant başına seçilir [12]. Ayrıca [99] başka.',
  answered: true,
  sources: [
    { postId: 12, title: 'Multi-tenant', slug: 'mt', score: 0.8, cited: true },
    { postId: 13, title: 'Diğer', slug: 'dg', score: 0.5, cited: false },
  ],
  ...over,
})

function renderClient() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <AiAskClient />
    </QueryClientProvider>,
  )
}

async function ask(text: string) {
  const user = userEvent.setup()
  const box = screen.getByLabelText('Sorunuz')
  await user.clear(box)
  fireEvent.change(box, { target: { value: text } })
  await user.click(screen.getByRole('button', { name: 'Sor' }))
}

beforeEach(() => {
  mockAsk.mockReset()
  perm.any = true
  perm.superAdmin = false
  roleLevel = 2
})

describe('AiAskClient', () => {
  it('yetkisiz kullanıcıya uyarı gösterir, form yok', () => {
    perm.any = false
    renderClient()
    expect(screen.getByText(/soru sorma yetkiniz yok/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Sorunuz')).not.toBeInTheDocument()
  })

  it('boş soruda Sor butonu pasif', () => {
    renderClient()
    expect(screen.getByRole('button', { name: 'Sor' })).toBeDisabled()
  })

  it('3 karakterden kısa soruda doğrulama hatası, servis çağrılmaz', async () => {
    renderClient()
    await ask('ab')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Soru en az 3 karakter olmalıdır',
    )
    expect(mockAsk).not.toHaveBeenCalled()
  })

  it('yalnız boşluktan oluşan kısa soru (trim sonrası) reddedilir', async () => {
    renderClient()
    await ask('  a  ')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(mockAsk).not.toHaveBeenCalled()
  })

  it('textarea maxLength 1000', () => {
    renderClient()
    expect(screen.getByLabelText('Sorunuz')).toHaveAttribute(
      'maxlength',
      '1000',
    )
  })

  it('tam 3 karakterlik soru kabul edilir (sınır)', async () => {
    mockAsk.mockResolvedValueOnce(answer())
    renderClient()
    await ask('abc')
    await waitFor(() => expect(mockAsk).toHaveBeenCalledWith('abc'))
  })

  it('1000 karakterlik soru kabul edilir', async () => {
    mockAsk.mockResolvedValueOnce(answer())
    renderClient()
    const q = 'a'.repeat(1000)
    await ask(q)
    await waitFor(() => expect(mockAsk).toHaveBeenCalledWith(q))
  })

  it('yalnız sources id’leri atıf linki olur; diğer [n] düz metin kalır', async () => {
    mockAsk.mockResolvedValueOnce(answer())
    renderClient()
    await ask('Nasıl seçiliyor?')

    const cite = await screen.findByRole('link', {
      name: '[12] Kaynak: Multi-tenant',
    })
    expect(cite).toHaveAttribute('href', '#rag-source-12')
    expect(cite).toHaveTextContent('[12]')
    expect(screen.queryByRole('link', { name: /\[99\]/ })).toBeNull()
    expect(screen.getByText(/Ayrıca \[99\] başka/)).toBeInTheDocument()
  })

  it('kaynaklar /posts/{id}/edit linkine gider, atıf rozeti yalnız cited için', async () => {
    mockAsk.mockResolvedValueOnce(answer())
    renderClient()
    await ask('Nasıl seçiliyor?')

    expect(
      await screen.findByRole('link', { name: 'Multi-tenant' }),
    ).toHaveAttribute('href', '/posts/12/edit')
    expect(screen.getByRole('link', { name: 'Diğer' })).toHaveAttribute(
      'href',
      '/posts/13/edit',
    )
    expect(screen.getAllByText('Atıf yapıldı')).toHaveLength(1)
  })

  it('XSS: HTML ve javascript: markdown linki DOM’a eleman olarak girmez, [999] düz metin kalır', async () => {
    const payload =
      '<img src=x onerror=alert(1)><script>x()</script> [a](javascript:alert(1)) [999] [12]'
    mockAsk.mockResolvedValueOnce(answer({ answer: payload }))
    const { container } = renderClient()
    await ask('Güvenlik testi')

    await screen.findByRole('link', { name: '[12] Kaynak: Multi-tenant' })
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('a[href^="javascript" i]')).toBeNull()
    expect(container.querySelector('[onerror]')).toBeNull()
    const text = container.textContent ?? ''
    expect(text).toContain('<img src=x onerror=alert(1)>')
    expect(text).toContain('[a](javascript:alert(1))')
    expect(text).toContain('[999]')
    expect(screen.queryByRole('link', { name: /\[999\]/ })).toBeNull()
  })

  it('canlı bölge her zaman DOM’da; yanıt gelince kısa özet okunur', async () => {
    mockAsk.mockResolvedValueOnce(answer())
    renderClient()
    const live = screen.getByRole('status')
    expect(live).toBeEmptyDOMElement()
    await ask('Nasıl seçiliyor?')
    await waitFor(() => expect(live).toHaveTextContent('Yanıt hazır, 2 kaynak'))
  })

  it('atıf tıklanınca kaynak öğesine odaklanır; skor tr-TR biçiminde', async () => {
    mockAsk.mockResolvedValueOnce(answer())
    renderClient()
    await ask('Nasıl seçiliyor?')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('link', { name: '[12] Kaynak: Multi-tenant' }),
    )
    expect(document.getElementById('rag-source-12')).toHaveFocus()
    expect(screen.getByText(/Benzerlik: 0,80/)).toBeInTheDocument()
  })

  it('boş soruda Sor düğmesinin pasif olma nedeni açıklanır', () => {
    renderClient()
    expect(
      screen.getByRole('button', { name: 'Sor' }),
    ).toHaveAccessibleDescription(/Göndermek için bir soru yazın/)
  })

  it('answered=false: "bulunamadı" başlığı ve ipucu gösterilir', async () => {
    mockAsk.mockResolvedValueOnce(
      answer({ answered: false, answer: 'Bilgi yok.', sources: [] }),
    )
    renderClient()
    await ask('Alakasız soru')

    expect(await screen.findByText('Yazılarda bulunamadı')).toBeInTheDocument()
    expect(screen.getByText(/farklı kelimelerle/)).toBeInTheDocument()
    expect(screen.queryByText('Kaynak yazılar')).toBeNull()
  })

  it('ADMIN+ olmayan kullanıcıda durum kartı ve log linki yok', async () => {
    roleLevel = 2
    mockAsk.mockResolvedValueOnce(answer())
    renderClient()
    expect(screen.queryByTestId('rag-status-card')).toBeNull()
    await ask('Nasıl seçiliyor?')
    await screen.findByText(/İstek:/)
    expect(screen.getByText(/req-1/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'req-1' })).toBeNull()
  })

  it('ADMIN kullanıcıda durum kartı ve log linki görünür', async () => {
    roleLevel = 3
    mockAsk.mockResolvedValueOnce(answer())
    renderClient()
    expect(screen.getByTestId('rag-status-card')).toBeInTheDocument()
    await ask('Nasıl seçiliyor?')
    expect(await screen.findByRole('link', { name: 'req-1' })).toHaveAttribute(
      'href',
      '/ai-logs?q=req-1',
    )
  })

  it.each([
    ['RAG_INDEX_UNAVAILABLE', 503, 'İçerik indeksi henüz hazır değil'],
    ['AI_GENERATION_FAILED', 502, 'Yapay zekâ yanıt üretemedi'],
    ['VALIDATION_ERROR', 400, 'Geçersiz soru'],
    ['ACCESS_DENIED', 403, 'Yetkiniz yok'],
  ])('%s hatası anlamlı başlık gösterir', async (code, httpStatus, title) => {
    mockAsk.mockRejectedValueOnce(
      Object.assign(new Error('x'), { errorCode: code, status: httpStatus }),
    )
    renderClient()
    await ask('Bir soru')
    expect(await screen.findByRole('alert')).toHaveTextContent(title)
  })

  it.each([
    [3, /İçerik İndeksi/, 'link'],
    [2, /yöneticiye başvurun/, 'text'],
  ])(
    'RAG_INDEX_UNAVAILABLE: rol %i için yönlendirme gösterilir',
    async (level, hint, kind) => {
      roleLevel = level
      mockAsk.mockRejectedValueOnce(
        new ApiError('Yeniden indeksleme gerekiyor.', {
          errorCode: 'RAG_INDEX_UNAVAILABLE',
          status: 422,
        }),
      )
      renderClient()
      await ask('Bir soru')
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Yeniden indeksleme gerekiyor.')
      if (kind === 'link') {
        expect(screen.getByRole('link', { name: hint })).toHaveAttribute(
          'href',
          '#rag-status',
        )
      } else {
        expect(alert).toHaveTextContent(hint)
      }
    },
  )

  it('ApiError örneği de eşlenir', async () => {
    mockAsk.mockRejectedValueOnce(
      new ApiError('limit', { errorCode: 'TOO_MANY_REQUESTS', status: 429 }),
    )
    renderClient()
    await ask('Bir soru')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'İndeksleme kuyruğu dolu',
    )
  })
})
