import { Moon, Sun } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { AboutView, CategoriesView } from './components/AboutView.tsx';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';
import { AuthView } from './components/AuthView.tsx';
import { BrowseView } from './components/BrowseView.tsx';
import { HomeView } from './components/HomeView.tsx';
import { Navbar } from './components/Navbar.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { SellProductView } from './components/SellProductView.tsx';
import { StudentDashboardView } from './components/StudentDashboardView.tsx';
import { apiRequest } from './lib/api.ts';
import type { AppRoute, Category, User } from './types.ts';

export default function App() {
  const [route, setRoute] = useState<AppRoute>({ name: 'home' });
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4000);
  };

  const loadCategories = () => {
    apiRequest<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  };

  useEffect(() => {
    loadCategories();
  }, []);

  // Sync .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Connect Socket.IO when authenticated
  useEffect(() => {
    if (!token) {
      socket?.disconnect();
      setSocket(null);
      return;
    }

    const s = io({
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    s.on('notification:new', (notif: { title: string; body: string }) => {
      showToast(`${notif.title}: ${notif.body}`, 'success');
    });

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [token]);

  const handleNavigate = (next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleWishlist = async (productId: string, currentlyWishlisted: boolean) => {
    if (!token || !user) {
      handleNavigate({ name: 'auth', mode: 'login' });
      return;
    }
    try {
      await apiRequest(`/api/wishlist/${productId}`, {
        method: currentlyWishlisted ? 'DELETE' : 'POST',
        token,
      });
      showToast(currentlyWishlisted ? 'Removed from wishlist.' : 'Saved to wishlist.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Wishlist update failed', 'error');
    }
  };

  const handleLogout = () => {
    socket?.disconnect();
    setToken(null);
    setUser(null);
    handleNavigate({ name: 'home' });
    showToast('Signed out of UIT CampusMart.', 'success');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0A1220] text-slate-900 dark:text-slate-100">
      <Navbar route={route} user={user} onNavigate={handleNavigate} />

      <main className="flex-1">
        {route.name === 'home' && (
          <HomeView
            user={user}
            token={token}
            categories={categories}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onNavigate={handleNavigate}
            onToggleWishlist={handleToggleWishlist}
          />
        )}

        {route.name === 'browse' && (
          <BrowseView
            user={user}
            token={token}
            categories={categories}
            initialQuery={route.query}
            initialCategory={route.category}
            initialProductType={route.productType}
            onNavigate={handleNavigate}
            onToggleWishlist={handleToggleWishlist}
          />
        )}

        {route.name === 'categories' && (
          <CategoriesView categories={categories} onNavigate={handleNavigate} />
        )}

        {route.name === 'about' && <AboutView onNavigate={handleNavigate} />}

        {route.name === 'product' && (
          <ProductDetailView
            productId={route.id}
            user={user}
            token={token}
            onNavigate={handleNavigate}
            onToggleWishlist={handleToggleWishlist}
            onToast={showToast}
          />
        )}

        {route.name === 'sell' && (
          <SellProductView
            user={user}
            token={token}
            categories={categories}
            editId={route.editId}
            onNavigate={handleNavigate}
            onToast={showToast}
          />
        )}

        {route.name === 'auth' && (
          <AuthView
            initialMode={route.mode}
            currentUser={user}
            token={token}
            onAuthSuccess={(newToken, newUser) => {
              setToken(newToken);
              setUser(newUser);
            }}
            onUserUpdated={setUser}
            onNavigate={handleNavigate}
            onToast={showToast}
          />
        )}

        {route.name === 'dashboard' && user && token && (
          <StudentDashboardView
            user={user}
            token={token}
            socket={socket}
            initialTab={route.tab}
            initialConversationId={route.conversationId}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onUserUpdated={setUser}
            onLogout={handleLogout}
            onNavigate={handleNavigate}
            onToggleWishlist={handleToggleWishlist}
            onToast={showToast}
          />
        )}

        {route.name === 'dashboard' && (!user || !token) && (
          <AuthView
            initialMode="login"
            currentUser={null}
            token={null}
            onAuthSuccess={(newToken, newUser) => {
              setToken(newToken);
              setUser(newUser);
            }}
            onUserUpdated={setUser}
            onNavigate={handleNavigate}
            onToast={showToast}
          />
        )}

        {route.name === 'admin' &&
          user &&
          token &&
          (user.role === 'admin' || user.role === 'super_admin') && (
            <AdminDashboardView
              user={user}
              token={token}
              categories={categories}
              onRefreshCategories={loadCategories}
              onToast={showToast}
            />
          )}
      </main>

      {/* Clean Footer */}
      <footer className="bg-white dark:bg-[#0D1729] border-t border-slate-200 dark:border-[#1E2D45] py-8 pb-20 md:pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            <p className="font-semibold text-[#0F1E36] dark:text-white">
              UIT CampusMart — Your Campus. Your Marketplace.
            </p>
            <p className="mt-1">
              Independent student community marketplace for UIT RGPV, Bhopal, Madhya Pradesh.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => handleNavigate({ name: 'about' })} className="hover:underline">
              About & Privacy
            </button>
            <button type="button" onClick={() => handleNavigate({ name: 'browse' })} className="hover:underline">
              Browse Catalog
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="inline-flex items-center gap-1 hover:text-[#0F1E36] dark:hover:text-white"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-16 md:bottom-6 right-4 sm:right-6 z-50 max-w-sm px-4 py-3 rounded-xl shadow-lg border text-xs font-medium ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white border-rose-700'
              : 'bg-[#0F1E36] text-white border-slate-700'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
