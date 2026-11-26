import { Compass, Home, LayoutDashboard, PlusCircle, ShieldCheck } from 'lucide-react';
import React from 'react';
import type { AppRoute, User } from '../types.ts';
import { BrandMark } from './Logo.tsx';

interface NavbarProps {
  route: AppRoute;
  user: User | null;
  onNavigate: (route: AppRoute) => void;
}

export function Navbar({ route, user, onNavigate }: NavbarProps) {
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const linkClass = (active: boolean) =>
    `text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
      active
        ? 'border-emerald-700 text-[#0F1E36] dark:border-emerald-400 dark:text-white'
        : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-[#0F1E36] dark:hover:text-white'
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0A1220]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#1E2D45]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-[#0F1E36] dark:text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-md"
          >
            <BrandMark className="w-7 h-7 shrink-0" />
            <span>UIT CampusMart</span>
          </button>

          {/* Zone 2: 4-5 concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
            <button type="button" onClick={() => onNavigate({ name: 'home' })} className={linkClass(route.name === 'home')}>
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'browse' })}
              className={linkClass(route.name === 'browse')}
            >
              Browse Products
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'categories' })}
              className={linkClass(route.name === 'categories')}
            >
              Categories
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'dashboard' })}
                className={linkClass(route.name === 'dashboard')}
              >
                Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'about' })}
                className={linkClass(route.name === 'about')}
              >
                About
              </button>
            )}
            {isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'admin' })}
                className={linkClass(route.name === 'admin')}
              >
                Admin
              </button>
            ) : !user ? (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'auth', mode: 'login' })}
                className={linkClass(route.name === 'auth')}
              >
                Login / Register
              </button>
            ) : null}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() =>
                user ? onNavigate({ name: 'sell' }) : onNavigate({ name: 'auth', mode: 'login' })
              }
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sell Product
            </button>
          </div>
        </div>
      </header>

      {/* Compact Mobile Bottom Navigation Bar (<= 15% mobile viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white dark:bg-[#0F1E36] border-t border-slate-200 dark:border-[#1E2D45] grid grid-cols-4"
      >
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home' })}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            route.name === 'home' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'browse' })}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            route.name === 'browse' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Compass className="w-4 h-4" />
          <span>Browse</span>
        </button>
        <button
          type="button"
          onClick={() => (user ? onNavigate({ name: 'sell' }) : onNavigate({ name: 'auth', mode: 'login' }))}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            route.name === 'sell' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <PlusCircle className="w-4 h-4" />
          <span>Sell</span>
        </button>
        <button
          type="button"
          onClick={() =>
            isAdmin
              ? onNavigate({ name: 'admin' })
              : user
              ? onNavigate({ name: 'dashboard' })
              : onNavigate({ name: 'auth', mode: 'login' })
          }
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            route.name === 'dashboard' || route.name === 'admin' || route.name === 'auth'
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {isAdmin ? <ShieldCheck className="w-4 h-4" /> : <LayoutDashboard className="w-4 h-4" />}
          <span>{isAdmin ? 'Admin' : user ? 'Account' : 'Sign In'}</span>
        </button>
      </nav>
    </>
  );
}
