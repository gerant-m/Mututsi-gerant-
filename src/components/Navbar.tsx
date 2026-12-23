import React, { useEffect, useRef, useState } from 'react';
import { Crown, Film, Home, Menu, Mic, Search, Tv, User, Users, X } from 'lucide-react';
import kegaIconUrl from '../assets/images/kega_films_icon_1797616508324.jpg';
import type { NotificationItem, PublicUser } from '../types/cinema';

export type AppView =
  | 'home'
  | 'movies'
  | 'series'
  | 'interpreters'
  | 'community'
  | 'coffee'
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
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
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
            ? 'bg-[#090E16]/95 backdrop-blur-md border-b border-white/[0.08]'
            : 'bg-gradient-to-b from-[#090E16]/95 via-[#090E16]/75 to-transparent'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 sm:gap-6 px-3 sm:px-8 lg:px-12">
          {/* Zone 1: Brand Wordmark (Cyan KEGA + Gold FILMS) */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`${
              searchOpen ? 'hidden sm:inline-flex' : 'inline-flex'
            } items-center gap-2 font-display text-lg sm:text-2xl font-extrabold tracking-tight whitespace-nowrap shrink-0 cursor-pointer`}
          >
            <img
              src={kegaIconUrl}
              alt="KEGA FILMS logo"
              referrerPolicy="no-referrer"
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg object-cover ring-1 ring-[#22C3E6]/35"
            />
            <span>
              <span className="text-[#22C3E6]">KEGA</span>
              <span className="text-[#F5C518]">FILMS</span>
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-7" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#22C3E6]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-[#22C3E6] rounded-full shadow-[0_0_8px_rgba(34,195,230,0.65)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Search + VIP + Account + Quick Menu */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Desktop Inline Search Bar */}
            <div className="hidden lg:flex items-center gap-2 rounded-full border border-white/10 bg-[#141C2A]/90 px-3 py-1.5 focus-within:border-[#22C3E6]/60 transition-colors">
              <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search title or interpreter..."
                aria-label="Search movies or interpreters"
                className="w-40 xl:w-52 bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Mobile / Tablet Expandable Search */}
            {searchOpen ? (
              <div className="flex lg:hidden items-center gap-2 rounded-full border border-[#22C3E6]/50 bg-[#141C2A] px-3 py-1.5">
                <Search className="h-4 w-4 text-[#22C3E6] shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Shakisha..."
                  autoFocus
                  className="w-36 sm:w-48 bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    setSearchOpen(false);
                  }}
                  aria-label="Close search"
                  className="text-slate-400 hover:text-white cursor-pointer"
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
                className="flex lg:hidden h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-white/10 bg-[#141C2A]/90 text-slate-200 hover:border-[#22C3E6]/50 hover:text-[#22C3E6] transition-colors cursor-pointer"
              >
                <Search className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenVip}
              className={`${searchOpen ? 'hidden sm:inline-flex' : 'inline-flex'} h-9 sm:h-10 items-center gap-1.5 rounded-full px-3 sm:px-4 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                user?.vipStatus === 'active'
                  ? 'border border-[#F5C518]/50 bg-[#F5C518]/15 text-[#F5C518] hover:bg-[#F5C518]/25'
                  : 'bg-[#F5C518] text-[#090E16] hover:bg-[#e3b512]'
              }`}
            >
              <Crown className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>{user?.vipStatus === 'active' ? 'VIP' : 'Gura VIP'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="hidden md:flex h-10 items-center gap-2 rounded-full border border-[#22C3E6]/40 bg-[#141C2A] px-3.5 text-sm font-semibold text-white hover:bg-[#22C3E6] hover:text-[#090E16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              <span>{user ? (user.name || 'Member').split(' ')[0] : 'MY KEGA'}</span>
            </button>

            {/* Quick Genres & Pages Dropdown Menu */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen((prev) => !prev);
                }}
                aria-label={menuOpen ? 'Close menu' : 'Open categories menu'}
                aria-expanded={menuOpen}
                className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                  menuOpen
                    ? 'border-[#22C3E6] bg-[#22C3E6] text-[#090E16]'
                    : 'border-white/10 bg-[#141C2A]/90 text-slate-200 hover:border-[#22C3E6]/50 hover:text-white'
                }`}
              >
                {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2.5 w-56 overflow-hidden rounded-2xl border border-white/10 bg-[#101826]/95 py-2 shadow-2xl backdrop-blur-xl z-50">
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
                        className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-slate-200 hover:bg-[#22C3E6]/15 hover:text-[#22C3E6] transition-colors cursor-pointer"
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
                        onNavigate('account');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg bg-[#22C3E6]/15 px-3.5 py-2 text-left text-sm font-bold text-[#22C3E6] hover:bg-[#22C3E6]/25 transition-colors cursor-pointer md:hidden"
                    >
                      <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{user ? (user.name || 'My Account').split(' ')[0] : 'My Account / Sign In'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('coffee');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-semibold text-[#F5C518] hover:bg-white/[0.08] transition-colors cursor-pointer"
                    >
                      Buy Me a Coffee
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('series');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-slate-200 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      Seasons / Series
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('about');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      About Us
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('terms');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      Terms &amp; Conditions
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('privacy');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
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
        className="fixed bottom-0 inset-x-0 z-40 flex min-h-[60px] items-center justify-around border-t border-white/[0.08] bg-[#090E16]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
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
                active ? 'text-[#22C3E6]' : 'text-slate-400 hover:text-white'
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
