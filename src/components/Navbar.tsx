import React, { useEffect, useRef, useState } from 'react';
import { Bell, Crown, Film, Home, Menu, Mic, Search, Tv, User, Users, X } from 'lucide-react';
import kegaIconUrl from '../assets/images/kega_films_icon_1797616508324.jpg';
import type { NotificationItem, PublicUser } from '../types/cinema';

export type AppView =
  | 'home'
  | 'movies'
  | 'series'
  | 'interpreters'
  | 'community'
  | 'account'
  | 'admin'
  | 'about'
  | 'privacy'
  | 'terms';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onSelectCategory?: (category: string) => void;
  onOpenVip: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  user: PublicUser | null;
  notifications: NotificationItem[];
  onMarkNotificationRead: (id: string) => void;
  onSelectNotificationTitle: (titleId: string) => void;
}

const MENU_GENRES = ['Action', 'Romance', 'Horror', 'Indian', 'Cartoon', 'Sci-Fi', 'Drama', 'Comedy'];

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onNavigate,
  onSelectCategory,
  onOpenVip,
  searchQuery,
  onSearchChange,
  user,
  notifications,
  onMarkNotificationRead,
  onSelectNotificationTitle,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const safeNotifications = Array.isArray(notifications) ? notifications : [];
  const unreadCount = safeNotifications.filter((n) => !n.isRead).length;

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'movies', label: 'Movies' },
    { id: 'series', label: 'Series' },
    { id: 'interpreters', label: 'Interpreters' },
    { id: 'community', label: 'Community' },
  ];

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-colors duration-200 ${
          scrolled || activeView !== 'home'
            ? 'bg-[#070709]/95 backdrop-blur-md border-b border-white/[0.08]'
            : 'bg-gradient-to-b from-black/90 via-black/55 to-transparent'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 sm:gap-8 px-3 sm:px-8 lg:px-12">
          {/* Zone 1: New KF Monogram + Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-2 font-display text-lg sm:text-2xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={kegaIconUrl}
              alt="KEGA FILMS logo"
              referrerPolicy="no-referrer"
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg object-cover ring-1 ring-white/10"
            />
            <span>
              KEGA<span className="text-[#E50914]">FILMS</span>
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-[#E50914] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Search + Notifications + Quick Menu + VIP + Account */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {searchOpen ? (
              <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#121216] px-2.5 py-1.5">
                <Search className="h-4 w-4 text-zinc-400 shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search title or interpreter..."
                  autoFocus
                  className="w-32 sm:w-52 bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    setSearchOpen(false);
                  }}
                  aria-label="Close search"
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSearchOpen(true);
                }}
                aria-label="Open search"
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/10 bg-[#E50914]/90 sm:bg-white/[0.04] text-white sm:text-zinc-200 hover:bg-[#E50914] sm:hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <Search className="h-4 w-4" />
              </button>
            )}

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setNotifOpen((prev) => !prev);
                  }}
                  aria-label="Notifications"
                  className="relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E50914] px-1 text-[10px] font-bold text-white tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border border-white/10 bg-[#0E0E13] p-3 shadow-2xl">
                    <div className="mb-2 flex items-center justify-between border-b border-white/[0.08] pb-2">
                      <span className="text-xs font-semibold text-white">Updates</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-zinc-400">No new notifications yet.</p>
                    ) : (
                      <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                        {notifications.map((n) => (
                          <li key={n.id}>
                            <button
                              type="button"
                              onClick={() => {
                                onMarkNotificationRead(n.id);
                                onSelectNotificationTitle(n.titleId);
                                setNotifOpen(false);
                              }}
                              className={`w-full rounded-lg p-2.5 text-left transition-colors cursor-pointer ${
                                n.isRead
                                  ? 'bg-transparent text-zinc-400 hover:bg-white/[0.04]'
                                  : 'bg-white/[0.05] text-white hover:bg-white/10'
                              }`}
                            >
                              <p className="text-xs font-semibold line-clamp-1">{n.title}</p>
                              <p className="mt-0.5 text-[11px] text-zinc-400 line-clamp-2">{n.message}</p>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenVip}
              className={`${searchOpen ? 'hidden sm:inline-flex' : 'inline-flex'} h-9 sm:h-10 items-center gap-1.5 rounded-lg px-2.5 sm:px-3.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                user?.vipStatus === 'active'
                  ? 'border border-[#DFB76C]/50 bg-[#DFB76C]/15 text-[#DFB76C] hover:bg-[#DFB76C]/25'
                  : 'bg-[#DFB76C] text-black hover:bg-[#cda252]'
              }`}
            >
              <Crown className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>{user?.vipStatus === 'active' ? 'VIP' : 'Gura VIP'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="hidden md:flex h-10 items-center gap-2 rounded-lg bg-[#E50914] px-4 text-sm font-semibold text-white hover:bg-[#c80812] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              <span>{user ? (user.name || 'Member').split(' ')[0] : 'MY KEGA'}</span>
            </button>

            {/* Quick Genres & Pages Dropdown Menu */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setMenuOpen((prev) => !prev);
                }}
                aria-label={menuOpen ? 'Close menu' : 'Open categories menu'}
                aria-expanded={menuOpen}
                className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  menuOpen
                    ? 'border-[#E50914] bg-[#E50914] text-white'
                    : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2.5 w-56 overflow-hidden rounded-2xl border border-white/10 bg-[#0C0C10]/95 py-2 shadow-2xl backdrop-blur-xl z-50">
                  <div className="space-y-0.5 px-1.5">
                    {MENU_GENRES.map((genre) => (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          if (onSelectCategory) {
                            onSelectCategory(genre);
                          } else {
                            onNavigate('movies');
                          }
                        }}
                        className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                      >
                        {genre}
                      </button>
                    ))}
                  </div>

                  <div className="my-2 border-t border-white/[0.08]" />

                  <div className="space-y-0.5 px-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('series');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      Seasons / Series
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('account');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-[#DFB76C] hover:bg-white/[0.08] transition-colors cursor-pointer"
                    >
                      {user?.role === 'admin'
                        ? 'Admin Studio'
                        : user
                          ? 'My Account'
                          : 'Login / Admin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('about');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      About Us
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('terms');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      Terms &amp; Conditions
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('privacy');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      Privacy Policy
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="fixed bottom-0 inset-x-0 z-40 flex h-15 items-center justify-around border-t border-white/[0.08] bg-[#070709]/95 backdrop-blur-md md:hidden"
        aria-label="Mobile navigation"
      >
        {[
          { id: 'home' as AppView, label: 'Ahabanza', icon: Home },
          { id: 'movies' as AppView, label: 'Filime', icon: Film },
          { id: 'series' as AppView, label: 'Series', icon: Tv },
          { id: 'interpreters' as AppView, label: 'Abasobanuzi', icon: Mic },
          { id: 'community' as AppView, label: 'Community', icon: Users },
        ].map((item) => {
          const active = activeView === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex h-12 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                active ? 'text-[#E50914]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
