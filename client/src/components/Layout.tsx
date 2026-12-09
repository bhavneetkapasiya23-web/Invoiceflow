import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  Building2,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Plus,
  Repeat,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { listClientsApi } from '../api/clients';
import { getNotificationsApi, markNotificationsReadApi } from '../api/dashboard';
import { listInvoicesApi } from '../api/invoices';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../utils/format';
import {
  GLASS_SPRING,
  GlassBackdrop,
  GlassButton,
  GlassDropdown,
  InvoiceStatusBadge,
  useSupportsSvgBackdropFilter,
  useToast,
} from './glass';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/invoices', label: 'Invoices', icon: FileText },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/recurring', label: 'Recurring', icon: Repeat },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const supportsRefract = useSupportsSvgBackdropFilter();

  const [collapsed, setCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: getNotificationsApi,
  });

  const markReadMutation = useMutation({
    mutationFn: markNotificationsReadApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const searchInvoicesQuery = useQuery({
    queryKey: ['global-search-invoices', searchQuery],
    queryFn: () => listInvoicesApi({ search: searchQuery, limit: 4 }),
    enabled: searchQuery.trim().length >= 2,
  });

  const searchClientsQuery = useQuery({
    queryKey: ['global-search-clients', searchQuery],
    queryFn: () => listClientsApi({ search: searchQuery, limit: 3 }),
    enabled: searchQuery.trim().length >= 2,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setMobileSearchOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  const unreadCount = useMemo(
    () => (notificationsQuery.data ?? []).filter((n) => !n.read).length,
    [notificationsQuery.data],
  );

  const initials = useMemo(() => {
    const name = user?.name || 'IF';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }, [user?.name]);

  const handleLogout = async () => {
    await logout();
    toast({ title: 'Signed out', tone: 'info' });
    navigate('/login');
  };

  const glassChromeClass = supportsRefract ? 'glass-surface-refract' : 'glass-surface';

  const hasSearchMatches =
    (searchInvoicesQuery.data?.items.length ?? 0) > 0 ||
    (searchClientsQuery.data?.items.length ?? 0) > 0;

  return (
    <div className="relative min-h-screen w-full overflow-x-clip text-slate-900">
      <GlassBackdrop />

      {/* Desktop & Tablet Floating Glass Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`no-print fixed left-4 top-4 bottom-4 z-30 hidden flex-col justify-between rounded-glass p-3 transition-[width] duration-200 md:flex ${glassChromeClass} ${
          collapsed ? 'w-[76px]' : 'md:w-[76px] lg:w-[248px]'
        }`}
      >
        <div className="flex flex-col gap-5">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
            <Link
              to="/dashboard"
              className="flex min-w-0 items-center gap-2.5 rounded-glass-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-600"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-glass-sm bg-accent-600 text-sm font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_6px_16px_rgba(59,75,168,0.28)]">
                IF
              </div>
              <div className={`min-w-0 ${collapsed ? 'hidden' : 'hidden lg:block'}`}>
                <span className="block truncate text-[15px] font-bold tracking-tight text-slate-900">
                  InvoiceFlow
                </span>
                <span className="block truncate text-[11px] font-medium text-slate-500">
                  GST Billing Suite
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/70 hover:text-slate-900 lg:inline-flex"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Nav Links */}
          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const isActive =
                location.pathname === to ||
                (to !== '/dashboard' && location.pathname.startsWith(`${to}/`));
              return (
                <NavLink
                  key={to}
                  to={to}
                  title={label}
                  className={`relative flex min-h-[44px] items-center gap-3 rounded-glass-sm px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    collapsed ? 'justify-center px-0' : 'justify-center lg:justify-start'
                  } ${isActive ? 'text-accent-700' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={prefersReducedMotion ? { duration: 0 } : GLASS_SPRING}
                      className="absolute inset-0 rounded-glass-sm border border-white/95 bg-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_4px_14px_rgba(30,41,59,0.08)]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon
                    className={`relative z-10 h-[18px] w-[18px] shrink-0 ${
                      isActive ? 'text-accent-600' : 'text-slate-500'
                    }`}
                  />
                  <span className={`relative z-10 ${collapsed ? 'hidden' : 'hidden lg:inline'}`}>
                    {label}
                  </span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom Business Profile / Switcher */}
        <div className="border-t border-slate-200/60 pt-3">
          <Link
            to="/settings"
            className={`flex min-h-[48px] items-center gap-2.5 rounded-glass-sm p-2 transition-colors hover:bg-white/65 ${
              collapsed ? 'justify-center' : 'justify-center lg:justify-start'
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-glass-sm border border-white/90 bg-accent-50 text-accent-700">
              {user?.logoUrl ? (
                <img
                  src={user.logoUrl}
                  alt={user.businessName || user.name}
                  className="h-9 w-9 rounded-glass-sm object-cover"
                />
              ) : (
                <Building2 className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
            <div className={`min-w-0 flex-1 ${collapsed ? 'hidden' : 'hidden lg:block'}`}>
              <p className="truncate text-xs font-semibold text-slate-900">
                {user?.businessName || user?.name}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {user?.state || 'Uttar Pradesh'}
              </p>
            </div>
          </Link>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div
        className={`flex min-h-screen flex-col transition-[padding] duration-200 ${
          collapsed ? 'md:pl-[100px]' : 'md:pl-[100px] lg:pl-[272px]'
        }`}
      >
        {/* Floating Glass Top Bar */}
        <header className="no-print sticky top-0 z-20 px-4 pt-3 pb-2 md:px-6 md:pt-4">
          <div
            className={`flex h-14 items-center justify-between gap-3 rounded-glass px-3.5 sm:px-4 ${glassChromeClass}`}
          >
            {/* Mobile Brand */}
            <Link to="/dashboard" className="flex items-center gap-2 md:hidden shrink-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-glass-sm bg-accent-600 text-xs font-bold text-white">
                IF
              </div>
              <span className="text-sm font-bold tracking-tight text-slate-900">InvoiceFlow</span>
            </Link>

            {/* Desktop Global Search */}
            <div ref={searchContainerRef} className="relative hidden flex-1 max-w-md md:block">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search invoices, clients, GSTIN…"
                aria-label="Global search"
                className="h-10 w-full rounded-glass-sm border border-white/80 bg-white/55 pl-9 pr-14 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-accent-500/60 focus:bg-white/90 focus:outline-none focus:ring-2 focus:ring-accent-600/15"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200/80 bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-400 sm:inline-block">
                ⌘K
              </kbd>

              {searchOpen && searchQuery.trim().length >= 2 ? (
                <div className="glass-surface-strong absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-glass p-2 shadow-glass-elevated">
                  {!hasSearchMatches && !searchInvoicesQuery.isFetching ? (
                    <p className="px-3 py-4 text-center text-xs text-slate-500">
                      No matching invoices or clients for “{searchQuery}”.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {(searchInvoicesQuery.data?.items.length ?? 0) > 0 ? (
                        <div>
                          <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                            Invoices
                          </p>
                          {searchInvoicesQuery.data?.items.map((inv) => (
                            <button
                              key={inv.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchQuery('');
                                navigate(`/invoices/${inv.id}`);
                              }}
                              className="flex w-full items-center justify-between gap-3 rounded-glass-sm px-2.5 py-2 text-left text-xs hover:bg-white/80"
                            >
                              <div className="min-w-0">
                                <span className="font-mono font-semibold text-slate-900">
                                  {inv.number}
                                </span>
                                <span className="ml-2 truncate text-slate-600">
                                  {inv.client?.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <InvoiceStatusBadge status={inv.status} />
                                <span className="tabular-money font-semibold text-slate-900">
                                  {formatINR(inv.total)}
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {(searchClientsQuery.data?.items.length ?? 0) > 0 ? (
                        <div>
                          <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                            Clients
                          </p>
                          {searchClientsQuery.data?.items.map((cl) => (
                            <button
                              key={cl.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchQuery('');
                                navigate(`/clients?highlight=${cl.id}`);
                              }}
                              className="flex w-full items-center justify-between gap-2 rounded-glass-sm px-2.5 py-2 text-left text-xs hover:bg-white/80"
                            >
                              <span className="truncate font-medium text-slate-900">{cl.name}</span>
                              <span className="shrink-0 text-slate-500">{cl.state}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Mobile Search Trigger */}
              <button
                type="button"
                aria-label="Search"
                onClick={() => setMobileSearchOpen((v) => !v)}
                className="flex h-10 w-10 items-center justify-center rounded-glass-sm text-slate-600 hover:bg-white/70 hover:text-slate-900 md:hidden"
              >
                {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
              </button>

              {/* New Invoice CTA */}
              <div className="hidden sm:block">
                <GlassButton
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => navigate('/invoices/new')}
                >
                  New invoice
                </GlassButton>
              </div>

              {/* Notifications Popover */}
              <GlassDropdown
                widthClass="w-[320px] max-w-[calc(100vw-2rem)]"
                trigger={({ toggle, ariaProps }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-label="Notifications"
                    {...ariaProps}
                    className="relative flex h-10 w-10 items-center justify-center rounded-glass-sm text-slate-600 transition-colors hover:bg-white/70 hover:text-slate-900"
                  >
                    <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
                    {unreadCount > 0 ? (
                      <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent-600 px-1 text-[10px] font-bold text-white">
                        {unreadCount}
                      </span>
                    ) : null}
                  </button>
                )}
                content={(close) => (
                  <div className="p-1.5">
                    <div className="flex items-center justify-between px-2.5 pb-2 pt-1">
                      <span className="text-xs font-semibold text-slate-900">Notifications</span>
                      {unreadCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => markReadMutation.mutate()}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-accent-600 hover:text-accent-700"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark read
                        </button>
                      ) : null}
                    </div>
                    <div className="max-h-72 space-y-1 overflow-y-auto">
                      {(notificationsQuery.data ?? []).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            close();
                            if (item.invoiceId) navigate(`/invoices/${item.invoiceId}`);
                          }}
                          className={`block w-full rounded-glass-sm px-2.5 py-2 text-left transition-colors hover:bg-white/85 ${
                            item.read ? 'opacity-80' : 'bg-white/60'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {item.timeAgo}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">{item.detail}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              />

              {/* Avatar Menu */}
              <GlassDropdown
                widthClass="w-56"
                trigger={({ toggle, ariaProps }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-label="Account menu"
                    {...ariaProps}
                    className="flex h-10 items-center gap-2 rounded-glass-sm border border-white/80 bg-white/65 pl-1.5 pr-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-white/90"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-600 text-xs font-semibold text-white">
                      {initials}
                    </span>
                    <span className="hidden max-w-[110px] truncate text-xs font-semibold sm:inline">
                      {user?.name}
                    </span>
                  </button>
                )}
                items={[
                  {
                    id: 'settings',
                    label: 'Business settings',
                    icon: <Settings className="h-4 w-4" />,
                    onSelect: () => navigate('/settings'),
                  },
                  {
                    id: 'public-demo',
                    label: 'Client payment view',
                    icon: <ExternalLink className="h-4 w-4" />,
                    onSelect: () => navigate('/pay/pub_inv_0017'),
                  },
                  {
                    id: 'sign-out',
                    label: 'Sign out',
                    icon: <LogOut className="h-4 w-4" />,
                    danger: true,
                    onSelect: handleLogout,
                  },
                ]}
              />
            </div>
          </div>

          {/* Mobile Search Bar Expand */}
          {mobileSearchOpen ? (
            <div className="glass-surface-strong mt-2 rounded-glass p-2.5 md:hidden">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search invoices or clients…"
                  className="h-10 w-full rounded-glass-sm border border-slate-200/80 bg-white/85 pl-9 pr-3 text-sm text-slate-900 focus:border-accent-600 focus:outline-none"
                />
              </div>
              {searchQuery.trim().length >= 2 && hasSearchMatches ? (
                <div className="mt-2 space-y-1">
                  {searchInvoicesQuery.data?.items.map((inv) => (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => {
                        setMobileSearchOpen(false);
                        setSearchQuery('');
                        navigate(`/invoices/${inv.id}`);
                      }}
                      className="flex w-full items-center justify-between rounded-glass-sm px-2.5 py-2 text-xs hover:bg-white"
                    >
                      <span className="font-mono font-semibold">{inv.number}</span>
                      <span className="tabular-money font-semibold">{formatINR(inv.total)}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </header>

        {/* Page Viewport */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pb-24 pt-3 md:px-6 md:pb-10 md:pt-4">
          <Outlet />
        </main>
      </div>

      {/* Mobile Floating "+" Action Button */}
      <div className="no-print fixed bottom-[76px] right-4 z-30 md:hidden">
        <motion.button
          type="button"
          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
          onClick={() => navigate('/invoices/new')}
          aria-label="Create new invoice"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-600 text-white shadow-[0_10px_24px_rgba(59,75,168,0.34)] border border-accent-500/80"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
        </motion.button>
      </div>

      {/* Mobile Bottom Glass Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="no-print glass-surface-strong fixed bottom-2.5 left-3 right-3 z-30 flex items-center justify-around rounded-glass px-1.5 py-1.5 md:hidden"
      >
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
          const isActive =
            location.pathname === to ||
            (to !== '/dashboard' && location.pathname.startsWith(`${to}/`));
          return (
            <NavLink
              key={to}
              to={to}
              className={`relative flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-glass-sm px-2 py-1 text-[10px] font-semibold transition-colors ${
                isActive ? 'text-accent-700' : 'text-slate-500'
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="mobile-nav-pill"
                  transition={prefersReducedMotion ? { duration: 0 } : GLASS_SPRING}
                  className="absolute inset-0 rounded-glass-sm border border-white/95 bg-white/85 shadow-sm"
                  aria-hidden="true"
                />
              ) : null}
              <Icon className="relative z-10 h-4 w-4 shrink-0" />
              <span className="relative z-10 truncate">{label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
