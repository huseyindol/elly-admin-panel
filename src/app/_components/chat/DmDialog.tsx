'use client'

import { useMemo, useState } from 'react'
import { Modal } from '@/app/_components'
import { getOrCreateDmService } from '@/app/_services/chat.services'
import { useUserProfile, useUsers } from '@/app/_hooks/useUsers'
import { useChatWsStore } from '@/stores/chat-ws-store'
import { useAdminTheme } from '@/app/_hooks'
import type { ChatGroup } from '@/types/chat'

interface Props {
  isOpen: boolean
  onClose: () => void
  onCreated: (group: ChatGroup) => void
}

export function DmDialog({ isOpen, onClose, onCreated }: Props) {
  const { isDarkMode } = useAdminTheme()
  const [search, setSearch] = useState('')
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const subscribeToGroup = useChatWsStore(s => s.subscribeToGroup)

  const { data: usersResp, isLoading: usersLoading } = useUsers('panel')
  const { data: profileResp } = useUserProfile()
  const myId = profileResp?.data?.id

  const filteredUsers = useMemo(() => {
    const list = (usersResp?.data ?? []).filter(u => u.id !== myId)
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(u => {
      const fullName = `${u.firstName ?? ''} ${u.lastName ?? ''}`
        .trim()
        .toLowerCase()
      return (
        fullName.includes(q) ||
        (u.username ?? '').toLowerCase().includes(q) ||
        String(u.id) === q.replace(/^#/, '')
      )
    })
  }, [usersResp?.data, myId, search])

  const resolvedId = useMemo(() => {
    if (selectedUserId) return selectedUserId
    const numeric = Number(search.trim().replace(/^#/, ''))
    return Number.isInteger(numeric) && numeric > 0 ? numeric : null
  }, [selectedUserId, search])

  const inputClass = `w-full rounded-xl border px-3 py-2 text-sm outline-none transition-colors focus:ring-2 focus:ring-violet-500/30 ${
    isDarkMode
      ? 'border-slate-700 bg-slate-800 text-white placeholder:text-slate-500 focus:border-violet-500/50'
      : 'border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:border-violet-300'
  }`

  const handleSubmit = async () => {
    if (!resolvedId) {
      setError('Bir kullanıcı seçin veya geçerli bir ID girin')
      return
    }
    setError('')
    setLoading(true)
    try {
      const group = await getOrCreateDmService(resolvedId)
      onCreated(group)
      // DM her zaman Admin Chat kapsamında (tenantId=null)
      subscribeToGroup(group.id, null)
      handleClose()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'DM açılamadı')
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    setSearch('')
    setSelectedUserId(null)
    setError('')
    onClose()
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Direkt Mesaj Başlat">
      <div className="space-y-4">
        <div>
          <label
            className={`mb-1.5 block text-sm font-medium ${isDarkMode ? 'text-slate-300' : 'text-gray-700'}`}
          >
            Kullanıcı Ara veya Seç
          </label>
          <input
            type="text"
            placeholder="İsim, kullanıcı adı veya #ID girin"
            value={search}
            onChange={e => {
              setSearch(e.target.value)
              setSelectedUserId(null)
              setError('')
            }}
            onKeyDown={e => e.key === 'Enter' && handleSubmit()}
            className={inputClass}
            autoFocus
          />

          <div
            className={`mt-2 max-h-52 overflow-y-auto rounded-xl border ${
              isDarkMode
                ? 'border-slate-700/80 bg-slate-900/50'
                : 'border-gray-200 bg-gray-50/60'
            }`}
          >
            {usersLoading ? (
              <p
                className={`px-3 py-4 text-center text-xs ${isDarkMode ? 'text-slate-400' : 'text-gray-500'}`}
              >
                Kullanıcılar yükleniyor...
              </p>
            ) : filteredUsers.length === 0 ? (
              <p
                className={`px-3 py-4 text-center text-xs ${isDarkMode ? 'text-slate-400' : 'text-gray-500'}`}
              >
                Eşleşen kullanıcı bulunamadı
              </p>
            ) : (
              <ul className="divide-y divide-slate-700/20">
                {filteredUsers.map(u => {
                  const fullName =
                    `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim()
                  const isSelected = selectedUserId === u.id
                  return (
                    <li key={u.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserId(u.id)
                          setError('')
                        }}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors ${
                          isSelected
                            ? 'bg-violet-500/15 text-violet-400'
                            : isDarkMode
                              ? 'text-slate-200 hover:bg-slate-800'
                              : 'text-gray-800 hover:bg-gray-100'
                        }`}
                      >
                        <span className="truncate font-medium">
                          {fullName || u.username}
                          {fullName && (
                            <span
                              className={`ml-1.5 text-xs font-normal ${isDarkMode ? 'text-slate-400' : 'text-gray-500'}`}
                            >
                              @{u.username}
                            </span>
                          )}
                        </span>
                        <span
                          className={`ml-2 shrink-0 text-xs ${isDarkMode ? 'text-slate-500' : 'text-gray-400'}`}
                        >
                          #{u.id}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {error && <p className="mt-1 text-xs text-rose-500">{error}</p>}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
              isDarkMode
                ? 'text-slate-400 hover:bg-slate-800'
                : 'text-gray-500 hover:bg-gray-100'
            }`}
          >
            İptal
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading || !resolvedId}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-500/30 transition-all hover:shadow-xl hover:shadow-violet-500/40 disabled:opacity-50"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Açılıyor...
              </>
            ) : (
              'Başlat'
            )}
          </button>
        </div>
      </div>
    </Modal>
  )
}
