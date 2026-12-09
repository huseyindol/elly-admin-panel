'use client'

import { useEffect, useId, useRef } from 'react'
import { useAdminTheme } from '../_hooks'

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

interface ConfirmDialogProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'info'
  isLoading?: boolean
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Sil',
  cancelText = 'İptal',
  variant = 'danger',
  isLoading = false,
}: ConfirmDialogProps) {
  const { isDarkMode } = useAdminTheme()
  const titleId = useId()
  const messageId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  // Effect'i her render'da yeniden kurmamak için güncel callback/durum ref'te
  const onCloseRef = useRef(onClose)
  const isLoadingRef = useRef(isLoading)
  useEffect(() => {
    onCloseRef.current = onClose
    isLoadingRef.current = isLoading
  })

  // a11y: açılışta odak İptal'e, Esc ile kapanma, Tab odak tuzağı,
  // kapanışta odak tetikleyiciye geri döner.
  useEffect(() => {
    if (!isOpen) return
    const trigger =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    cancelRef.current?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!isLoadingRef.current) {
          e.preventDefault()
          onCloseRef.current()
        }
        return
      }
      const dialog = dialogRef.current
      if (e.key !== 'Tab' || !dialog) return
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (items.length === 0) {
        e.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      const outside = !dialog.contains(active)
      if (e.shiftKey && (active === first || outside)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || outside)) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (trigger?.isConnected) trigger.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  const variantColors = {
    danger: {
      bg: 'bg-rose-500',
      hover: 'hover:bg-rose-600',
      icon: 'text-rose-500',
    },
    warning: {
      bg: 'bg-amber-500',
      hover: 'hover:bg-amber-600',
      icon: 'text-amber-500',
    },
    info: {
      bg: 'bg-blue-500',
      hover: 'hover:bg-blue-600',
      icon: 'text-blue-500',
    },
  }

  const colors = variantColors[variant]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      {/* Backdrop — fareyle kapatma; Tab sırasında değil (klavye: Esc) */}
      <div
        role="presentation"
        className="absolute inset-0 h-full w-full bg-black/60"
        onClick={() => {
          if (!isLoading) onClose()
        }}
      />

      {/* Dialog */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className={`relative w-full max-w-md rounded-2xl p-6 shadow-2xl ${
          isDarkMode
            ? 'border border-slate-700/50 bg-slate-900'
            : 'border border-gray-200 bg-white'
        }`}
      >
        {/* Icon */}
        <div
          className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full ${
            isDarkMode ? 'bg-slate-800' : 'bg-gray-100'
          }`}
        >
          <span className={colors.icon} aria-hidden="true">
            {variant === 'danger' && '⚠️'}
            {variant === 'warning' && '⚡'}
            {variant === 'info' && 'ℹ️'}
          </span>
        </div>

        {/* Content */}
        <h3
          id={titleId}
          className={`mb-2 text-center text-lg font-semibold ${
            isDarkMode ? 'text-white' : 'text-gray-900'
          }`}
        >
          {title}
        </h3>
        <p
          id={messageId}
          className={`mb-6 text-center text-sm ${
            isDarkMode ? 'text-slate-400' : 'text-gray-500'
          }`}
        >
          {message}
        </p>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 ${
              isDarkMode
                ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-medium text-white outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 ${colors.bg} ${colors.hover} disabled:opacity-50`}
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                />
                <span>İşleniyor...</span>
              </span>
            ) : (
              confirmText
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
