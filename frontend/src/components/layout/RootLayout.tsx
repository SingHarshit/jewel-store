import { Outlet } from 'react-router-dom';
import { useEffect } from 'react';
import AnnouncementBar from './AnnouncementBar';
import Navbar from './Navbar';
import CartDrawer from './CartDrawer';
import SearchDrawer from './SearchDrawer';
import AuthDrawer from '../auth/AuthDrawer';
import CheckoutModal from '../checkout/CheckoutModal';
import Footer from './Footer';
import { useJewelryStore } from '../../store/useJewelryStore';
import { AUTH_EXPIRED_EVENT } from '../../services/api';

export default function RootLayout() {
  const { hydrateAuth, expireSession, fetchCategories, fetchCatalog, fetchCmsSettings } = useJewelryStore();

  // Re-hydrate auth and load live categories, catalog & CMS settings on app load
  useEffect(() => {
    hydrateAuth();
    void fetchCategories();
    void fetchCatalog();
    void fetchCmsSettings();
  }, [hydrateAuth, fetchCategories, fetchCatalog, fetchCmsSettings]);

  // Listen for 401 expired/invalid token responses from the API client
  useEffect(() => {
    const handleAuthExpired = () => expireSession(true);
    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, [expireSession]);

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--color-alabaster)' }}>
      <AnnouncementBar />
      <Navbar />
      <SearchDrawer />
      <CartDrawer />
      <CheckoutModal />
      <AuthDrawer />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
