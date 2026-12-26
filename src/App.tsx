import React, { useEffect, useState } from 'react';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Storefront } from './components/store/Storefront';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';

type RouteMode = 'store' | 'admin';

function readRouteFromHash(): RouteMode {
  return window.location.hash.startsWith('#/admin') ? 'admin' : 'store';
}

export default function App() {
  const [route, setRoute] = useState<RouteMode>(readRouteFromHash);

  useEffect(() => {
    const onHashChange = () => setRoute(readRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const goToAdmin = () => {
    window.location.hash = '#/admin';
    setRoute('admin');
    window.scrollTo({ top: 0 });
  };

  const goToStore = () => {
    window.location.hash = '#/';
    setRoute('store');
    window.scrollTo({ top: 0 });
  };

  return (
    <ErrorBoundary>
      <AuthProvider>
        <CartProvider>
          {route === 'admin' ? (
            <AdminDashboard onBackToStore={goToStore} />
          ) : (
            <Storefront onNavigateAdmin={goToAdmin} />
          )}
        </CartProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
