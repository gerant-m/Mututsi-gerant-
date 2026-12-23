import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Crown,
  Film,
  Home,
  Menu,
  Mic,
  Search,
  Tv,
  User,
  Users,
  X,
} from 'lucide-react';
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
  isDetailPage?: boolean;
  onBackFromDetail?: () => void;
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
  isDetailPage = false,
  onBackFromDetail,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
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

  const navItems: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'account', label: 'Saved Watchlist', icon: Bookmark },
    { id: 'interpreters', label: 'Interpreters', icon: Mic },
    { id: 'series', label: 'Series', icon: Tv },
    { id: 'movies', label: 'Movies', icon: Film },
  ];

  const userInitials = user?.name
    ? user.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('')
    : '';

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-colors duration-200 border-b border-white/[0.08] ${
          scrolled ? 'bg-[#0C121E]/95 backdrop-blur-md' : 'bg-[#0E1522]/95 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex h-14 sm:h-16 max-w-[1440px] items-center justify-between gap-2 sm:gap-5 px-3 sm:px-6 lg:px-10">
          {/* Left: KEGAFILMS wordmark + circular Back button when on Watch/Detail page */}
          <div className={`${searchOpen ? 'hidden sm:flex' : 'flex'} items-center gap-2.5 shrink-0`}>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center font-display text-xl sm:text-2xl font-extrabold tracking-tight whitespace-nowrap cursor-pointer"
            >
              <span className="text-[#22C3E6]">KEGA</span>
              <span className="text-[#F5C518]">FILMS</span>
            </button>

            {isDetailPage && onBackFromDetail && (
              <button
                type="button"
                onClick={onBackFromDetail}
                aria-label="Go back"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-[#1A2436] text-slate-200 hover:border-[#22C3E6]/60 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Center-Left: Sleek Desktop Navigation matching Mockup 1 & 2 */}
          <nav className="hidden md:flex items-center gap-4 lg:gap-6" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = !isDetailPage && activeView === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative inline-flex items-center gap-1.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#22C3E6]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isDetailPage && <Icon className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />}
                  <span>{item.label}</span>
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[11px] sm:-bottom-[15px] h-[2px] bg-[#22C3E6] rounded-full shadow-[0_0_8px_rgba(34,195,230,0.8)]" />
                  )}
                </button>
              );
            })}

            {!isDetailPage && (
              <button
                type="button"
                onClick={() => onNavigate('community')}
                className={`relative inline-flex items-center py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'community' ? 'text-[#22C3E6]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Community
                {activeView === 'community' && (
                  <span className="absolute inset-x-0 -bottom-[11px] sm:-bottom-[15px] h-[2px] bg-[#22C3E6] rounded-full shadow-[0_0_8px_rgba(34,195,230,0.8)]" />
                )}
              </button>
            )}
          </nav>

          {/* Right: Gold CTA + Search + Avatar + Quick Menu */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {!isDetailPage && (
              <button
                type="button"
                onClick={onOpenVip}
                className={`${searchOpen ? 'hidden sm:inline-flex' : 'hidden sm:inline-flex'} h-8 sm:h-9 items-center gap-1.5 rounded-md bg-[#F5C518] px-3 sm:px-3.5 text-xs font-extrabold text-[#090E16] hover:bg-[#ffd23f] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[0_4px_14px_rgba(245,197,24,0.22)]`}
              >
                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{user?.vipStatus === 'active' ? 'VIP Active' : 'Gura VIP'}</span>
              </button>
            )}

            {/* Desktop Inline Search matching Mockup 1 */}
            <div className="hidden lg:flex items-center gap-2 rounded-md border border-white/10 bg-[#172133] px-3 py-1.5 focus-within:border-[#22C3E6]/65 transition-colors">
              <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search"
                aria-label="Search movies or interpreters"
                className="w-36 xl:w-44 bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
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
              <div className="flex lg:hidden items-center gap-2 rounded-full border border-[#22C3E6]/60 bg-[#172133] px-3 py-1.5">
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
                className="flex lg:hidden h-9 w-9 items-center justify-center rounded-full text-slate-200 hover:bg-white/[0.08] hover:text-[#22C3E6] transition-colors cursor-pointer"
              >
                <Search className="h-4 w-4" />
              </button>
            )}

            {/* Circular User Avatar matching Mockup 1 & 2 */}
            <button
              type="button"
              onClick={() => onNavigate('account')}
              aria-label={user ? 'My Account' : 'Sign In'}
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-[#22C3E6]/45 bg-[#1B263B] text-xs font-extrabold text-[#22C3E6] hover:border-[#22C3E6] hover:bg-[#22C3E6] hover:text-[#090E16] transition-colors shrink-0 cursor-pointer"
            >
              {userInitials || <User className="h-4 w-4" aria-hidden="true" />}
            </button>

            {/* Quick Genres & More Menu */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label={menuOpen ? 'Close menu' : 'Open categories menu'}
                aria-expanded={menuOpen}
                className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                  menuOpen
                    ? 'border-[#22C3E6] bg-[#22C3E6] text-[#090E16]'
                    : 'border-white/10 bg-[#172133] text-slate-200 hover:border-[#22C3E6]/50 hover:text-white'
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
                        onOpenVip();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg bg-[#F5C518]/15 px-3.5 py-2 text-left text-sm font-bold text-[#F5C518] hover:bg-[#F5C518]/25 transition-colors cursor-pointer sm:hidden"
                    >
                      <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{user?.vipStatus === 'active' ? 'VIP Active' : 'Gura VIP'}</span>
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
                        onNavigate('community');
                      }}
                      className="flex w-full items-center rounded-lg px-3.5 py-2 text-left text-sm font-medium text-slate-200 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      Community &amp; Requests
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
