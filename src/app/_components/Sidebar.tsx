'use client'

import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React from 'react'
import { PermissionGate } from '@/components/PermissionGate'
import { usePermission } from '@/hooks/usePermission'
import { usePermissionStore } from '@/stores/permission-store'
import { useMyFullName, useMyUserCode, useUserStore } from '@/stores/user-store'
import { logoutService } from '@/services/auth/logoutService'
import { MODULES } from '@/types/permissions'
import { useAdminTheme } from '../_hooks'
import { Icons } from './Icons'

interface MenuItem {
  icon: () => React.ReactNode
  label: string
  href: string
  /** Bu menü öğesinin görünmesi için gerekli permission (module:action) */
  permission?: string
  /** Bu izinlerden herhangi biri yeterli (ör. posts:create | posts:update) */
  anyPermission?: string[]
  /** Bu menü öğesinin görünmesi için gereken rollerden en az biri
   *  (ör. ['ADMIN', 'SUPER_ADMIN'] — backend rol kısıtlı endpoint'ler için) */
  roles?: string[]
}

interface MenuGroup {
  title: string
  items: MenuItem[]
}

function NavLink({
  item,
  active,
  isDarkMode,
  onClick,
  isCollapsed,
}: Readonly<{
  item: MenuItem
  active: boolean
  isDarkMode: boolean
  onClick: () => void
  isCollapsed: boolean
}>) {
  let linkClass: string
  if (active) {
    linkClass = `bg-gradient-to-r from-violet-500/20 to-purple-500/20 ${
      isDarkMode
        ? 'border border-violet-500/30 text-white'
        : 'border border-violet-500/30 text-gray-900'
    }`
  } else {
    linkClass = isDarkMode
      ? 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
  }
  return (
    <Link
      href={item.href}
      onClick={onClick}
      title={isCollapsed ? item.label : undefined}
      className={`group flex w-full items-center gap-3 rounded-xl px-4 py-3 transition-all duration-200 ${
        isCollapsed ? 'lg:justify-center lg:gap-0 lg:px-2 lg:py-3' : ''
      } ${linkClass}`}
    >
      <span className={active ? 'text-violet-400' : ''}>
        <item.icon />
      </span>
      <span className={`font-medium ${isCollapsed ? 'lg:hidden' : ''}`}>
        {item.label}
      </span>
      {active && (
        <span
          className={`nav-active-dot ml-auto h-2 w-2 rounded-full bg-violet-400 ${
            isCollapsed ? 'lg:hidden' : ''
          }`}
        />
      )}
    </Link>
  )
}

/** Menü gruplarını izin tabanlı olarak tanımla */
const menuGroups: MenuGroup[] = [
  {
    title: '',
    items: [{ icon: Icons.Home, label: 'Gösterge Paneli', href: '/dashboard' }],
  },
  {
    title: 'İçerik Yönetimi',
    items: [
      {
        icon: Icons.File,
        label: 'Yazılar',
        href: '/posts',
        permission: `${MODULES.POSTS}:read`,
      },
      {
        icon: Icons.Search,
        label: 'İçeriğe Sor',
        href: '/ai-ask',
        // RAG ask: posts:create veya posts:update (EDITOR+)
        anyPermission: [`${MODULES.POSTS}:create`, `${MODULES.POSTS}:update`],
      },
      {
        icon: Icons.BarChart,
        label: 'Sayfalar',
        href: '/pages',
        permission: `${MODULES.PAGES}:read`,
      },
      {
        icon: Icons.Layers,
        label: 'İçerikler',
        href: '/contents',
        permission: `${MODULES.CONTENTS}:read`,
      },
    ],
  },
  {
    title: 'Bileşenler',
    items: [
      {
        icon: Icons.Package,
        label: 'Componentler',
        href: '/components',
        permission: `${MODULES.COMPONENTS}:read`,
      },
      {
        icon: Icons.Grid,
        label: 'Widgetlar',
        href: '/widgets',
        permission: `${MODULES.WIDGETS}:read`,
      },
      {
        icon: Icons.Eye,
        label: 'Bannerlar',
        href: '/banners',
        permission: `${MODULES.BANNERS}:read`,
      },
    ],
  },
  {
    title: 'Medya',
    items: [
      {
        icon: Icons.Image,
        label: 'Assetler',
        href: '/assets',
        permission: `${MODULES.ASSETS}:read`,
      },
    ],
  },
  {
    title: 'Etkileşim',
    items: [
      {
        icon: Icons.ClipboardList,
        label: 'Formlar',
        href: '/forms',
        permission: `${MODULES.FORMS}:read`,
      },
    ],
  },
  {
    title: 'İletişim',
    items: [
      {
        icon: Icons.AtSign,
        label: 'Mail Hesapları',
        href: '/mail-accounts',
        permission: `${MODULES.MAIL}:read`,
      },
      {
        icon: Icons.Mail,
        label: 'Email Templates',
        href: '/email-templates',
        permission: `${MODULES.EMAIL_TEMPLATES}:read`,
      },
      {
        icon: Icons.Inbox,
        label: 'Email Logları',
        href: '/email-logs',
        permission: `${MODULES.EMAILS}:read`,
      },
      {
        icon: Icons.MessageSquare,
        label: 'Chat',
        href: '/chat',
        permission: `${MODULES.CHAT}:read`,
      },
    ],
  },
  {
    title: 'Sistem',
    items: [
      {
        icon: Icons.Users,
        label: 'Kullanıcılar',
        href: '/users',
        permission: `${MODULES.USERS}:manage`,
      },
      {
        icon: Icons.Activity,
        label: 'RabbitMQ',
        href: '/infrastructure/rabbitmq',
        permission: `${MODULES.RABBIT}:read`,
      },
      {
        icon: Icons.BarChart,
        label: 'AI Logları',
        href: '/ai-logs',
        // S8: /ai/logs, /ai/stats, /ai/quota yalnız ADMIN + SUPER_ADMIN
        roles: ['ADMIN', 'SUPER_ADMIN'],
      },
      {
        icon: Icons.Settings,
        label: 'Ayarlar',
        href: '/settings',
      },
    ],
  },
]

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
  isCollapsed: boolean
}

/** Menü öğesini PermissionGate ile saran yardımcı bileşen */
function PermissionMenuItem({
  item,
  active,
  isDarkMode,
  onClick,
  isCollapsed,
}: Readonly<{
  item: MenuItem
  active: boolean
  isDarkMode: boolean
  onClick: () => void
  isCollapsed: boolean
}>) {
  const { roles } = usePermission()

  const navLink = (
    <NavLink
      item={item}
      active={active}
      isDarkMode={isDarkMode}
      onClick={onClick}
      isCollapsed={isCollapsed}
    />
  )

  // Rol kısıtlı öğe (ör. AI Logları) — gereken rollerden hiçbiri yoksa gizle
  if (item.roles && !item.roles.some(r => roles.includes(r))) return null

  if (item.anyPermission) {
    return <PermissionGate any={item.anyPermission}>{navLink}</PermissionGate>
  }

  // permission tanımlı değilse (Dashboard, Ayarlar vb.) doğrudan göster
  if (!item.permission) return navLink

  return <PermissionGate permission={item.permission}>{navLink}</PermissionGate>
}

/** Bir grubun herhangi bir öğesine erişim var mı kontrol eden bileşen */
function MenuGroupSection({
  group,
  isDarkMode,
  isActive,
  onClose,
  isCollapsed,
}: Readonly<{
  group: MenuGroup
  isDarkMode: boolean
  isActive: (href: string) => boolean
  onClose: () => void
  isCollapsed: boolean
}>) {
  const { hasPermission, hasAnyPermission, isSuperAdmin, roles } =
    usePermission()

  // Gruptaki görünür öğe sayısını hesapla (rol kısıtlı öğeler rol yoksa gizli)
  const visibleItems = group.items.filter(
    item =>
      (!item.roles || item.roles.some(r => roles.includes(r))) &&
      (!item.permission || isSuperAdmin() || hasPermission(item.permission)) &&
      (!item.anyPermission ||
        isSuperAdmin() ||
        hasAnyPermission(...item.anyPermission)),
  )

  // Hiçbir öğe görünmüyorsa grubu gizle
  if (visibleItems.length === 0) return null

  return (
    <>
      {group.title && (
        <>
          <div
            className={`my-2 border-t ${isDarkMode ? 'border-slate-700/50' : 'border-gray-200'}`}
          />
          <p
            className={`px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-widest ${
              isDarkMode ? 'text-slate-600' : 'text-gray-400'
            } ${isCollapsed ? 'lg:hidden' : ''}`}
          >
            {group.title}
          </p>
        </>
      )}
      {group.items.map(item => (
        <PermissionMenuItem
          key={item.href}
          item={item}
          active={isActive(item.href)}
          isDarkMode={isDarkMode}
          onClick={onClose}
          isCollapsed={isCollapsed}
        />
      ))}
    </>
  )
}

export function Sidebar({
  isOpen,
  onClose,
  isCollapsed,
}: Readonly<SidebarProps>) {
  const pathname = usePathname()
  const { isDarkMode } = useAdminTheme()
  const { roles } = usePermission()

  const isActive = (href: string) => {
    if (href === '/dashboard') {
      return pathname === href
    }
    return pathname.startsWith(href)
  }

  const queryClient = useQueryClient()

  const onLogout = () => {
    // S4: Önce backend oturumunu iptal et (refresh revoke + tokenVersion++
    // → tüm access token'lar anında ölür). Fire-and-forget: 401 dahil tüm
    // hatalar logoutService içinde yutulur, local temizlik her durumda devam
    // eder. keepalive sayesinde istek login yönlendirmesinden sonra da ulaşır.
    logoutService()

    // In-memory state temizliği
    usePermissionStore.getState().clearPermissions()
    useUserStore.getState().clearUser()
    queryClient.clear()

    // Persisted localStorage'ı da temizle
    localStorage.removeItem('permission-storage')
    localStorage.removeItem('user-storage')

    // /api/auth/logout GET → 9 varyant Set-Cookie silme + 302 /login
    // HttpOnly cookie'ler dahil tüm auth cookie'leri server-side silinir.
    window.location.replace('/api/auth/logout')
  }

  const fullName = useMyFullName()
  const userCode = useMyUserCode()

  // Avatar initials: userCode varsa ilk 2 harf, yoksa fullName'den
  const avatarInitials = userCode
    ? userCode.slice(0, 2).toUpperCase()
    : (fullName ?? 'U')
        .split(' ')
        .map(w => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()

  // Kullanıcı rol etiketini belirle
  const roleLabel = roles.includes('SUPER_ADMIN')
    ? 'Süper Admin'
    : roles.includes('ADMIN')
      ? 'Admin'
      : roles.includes('EDITOR')
        ? 'Editör'
        : roles.includes('VIEWER')
          ? 'Görüntüleyici'
          : roles.length > 0
            ? roles[0]
            : 'Kullanıcı'

  return (
    <>
      {/* Sidebar Overlay */}
      {isOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 h-full w-full cursor-default border-0 bg-black/60 lg:hidden"
          onClick={onClose}
          aria-label="Menüyü kapat"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-50 h-screen w-72 transform transition-all duration-300 ease-out lg:sticky ${
          isCollapsed ? 'lg:w-20' : ''
        } ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${
          isDarkMode
            ? 'border-r border-slate-800/50 bg-slate-900'
            : 'border-r border-gray-200/50 bg-white'
        }`}
      >
        <div
          className={`flex h-full flex-col p-6 ${isCollapsed ? 'lg:p-3' : ''}`}
          style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        >
          {/* Logo */}
          <div
            className={`mb-8 flex items-center justify-between ${
              isCollapsed ? 'lg:flex-col lg:gap-3' : ''
            }`}
          >
            <Link
              href="/dashboard"
              className={`flex items-center gap-3 ${isCollapsed ? 'lg:gap-0' : ''}`}
              title={isCollapsed ? 'Elly CMS' : undefined}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 shadow-lg shadow-violet-500/30">
                <span className="text-lg font-bold text-white">E</span>
              </div>
              <div className={isCollapsed ? 'lg:hidden' : ''}>
                <h1
                  className={`text-lg font-bold ${isDarkMode ? 'text-white' : 'text-gray-900'}`}
                >
                  Elly CMS
                </h1>
                <p
                  className={`text-xs ${isDarkMode ? 'text-slate-400' : 'text-gray-500'}`}
                >
                  Admin Panel
                </p>
              </div>
            </Link>
            <button
              onClick={onClose}
              className={`rounded-lg p-2 transition-colors lg:hidden ${
                isDarkMode
                  ? 'text-slate-400 hover:bg-slate-800'
                  : 'text-gray-500 hover:bg-gray-100'
              }`}
              aria-label="Menüyü kapat"
            >
              <Icons.X />
            </button>
          </div>

          {/* Navigation — İzin tabanlı gruplar */}
          <nav className="flex-1 space-y-1 overflow-y-auto">
            {menuGroups.map(group => (
              <MenuGroupSection
                key={group.title || '__dashboard'}
                group={group}
                isDarkMode={isDarkMode}
                isActive={isActive}
                onClose={onClose}
                isCollapsed={isCollapsed}
              />
            ))}

            {/* Separator */}
            <div
              className={`my-2 border-t ${isDarkMode ? 'border-slate-700/50' : 'border-gray-200'}`}
            />

            {/* Logout Button */}
            <button
              onClick={onLogout}
              title={isCollapsed ? 'Çıkış Yap' : undefined}
              className={`group flex w-full items-center gap-3 rounded-xl px-4 py-3 transition-all duration-200 ${
                isCollapsed ? 'lg:justify-center lg:gap-0 lg:px-2 lg:py-3' : ''
              } ${
                isDarkMode
                  ? 'text-slate-400 hover:bg-rose-500/10 hover:text-rose-400'
                  : 'text-gray-600 hover:bg-rose-50 hover:text-rose-600'
              }`}
            >
              <Icons.LogOut />
              <span className={`font-medium ${isCollapsed ? 'lg:hidden' : ''}`}>
                Çıkış Yap
              </span>
            </button>
          </nav>

          {/* User Profile — Profil sayfasına link */}
          <Link
            href="/profile"
            title={isCollapsed ? (fullName ?? userCode ?? 'Profil') : undefined}
            className={`mt-4 block rounded-2xl p-4 transition-colors ${
              isCollapsed ? 'lg:p-2' : ''
            } ${
              isDarkMode
                ? 'border border-slate-700/50 bg-slate-800/50 hover:bg-slate-700/50'
                : 'border border-gray-200 bg-gray-100 hover:bg-gray-200'
            }`}
          >
            <div
              className={`flex items-center gap-3 ${isCollapsed ? 'lg:justify-center lg:gap-0' : ''}`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 text-sm font-semibold text-white">
                {avatarInitials}
              </div>
              <div
                className={`min-w-0 flex-1 ${isCollapsed ? 'lg:hidden' : ''}`}
              >
                <p
                  className={`truncate text-sm font-medium ${
                    isDarkMode ? 'text-white' : 'text-gray-900'
                  }`}
                >
                  {fullName ?? userCode ?? 'Kullanıcı'}
                </p>
                <p
                  className={`truncate text-xs ${
                    isDarkMode ? 'text-slate-400' : 'text-gray-500'
                  }`}
                >
                  {roleLabel}
                </p>
              </div>
              <span className={isCollapsed ? 'lg:hidden' : ''}>
                <Icons.ChevronRight />
              </span>
            </div>
          </Link>
        </div>
      </aside>
    </>
  )
}
