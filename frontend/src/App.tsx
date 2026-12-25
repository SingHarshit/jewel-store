import { createBrowserRouter, RouterProvider, Navigate, useParams } from 'react-router-dom';
import RootLayout from './components/layout/RootLayout';
import HomePage from './pages/HomePage';
import CollectionPage from './pages/CollectionPage';
import ConfiguratorPage from './pages/ConfiguratorPage';
import AccountPage from './pages/AccountPage';
import BespokePage from './pages/BespokePage';
import StandardsPage from './pages/StandardsPage';
import AuthPage from './pages/AuthPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import { RequireAuth, RequireAdmin } from './components/auth/ProtectedRoute';

function ConfigureRedirect() {
  const { slug = '' } = useParams<{ slug: string }>();
  return <Navigate to={slug ? `/products/${slug}` : '/collections/all'} replace />;
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'collections/:category', element: <CollectionPage /> },
      { path: 'products/:slug', element: <ConfiguratorPage /> },
      { path: 'configure/:slug', element: <ConfigureRedirect /> },

      // ── Protected: customer account ──
      {
        path: 'account',
        element: (
          <RequireAuth>
            <AccountPage />
          </RequireAuth>
        ),
      },

      { path: 'sizing-kit', element: <Navigate to="/collections/all" replace /> },
      { path: 'bespoke', element: <BespokePage /> },
      { path: 'our-standards', element: <StandardsPage /> },

      // ── Auth routes ──
      { path: 'login', element: <AuthPage /> },
      { path: 'register', element: <AuthPage /> },
      { path: 'forgot-password', element: <AuthPage /> },

      // ── Protected: Admin Dashboard ──
      {
        path: 'admin',
        element: (
          <RequireAdmin>
            <AdminDashboardPage />
          </RequireAdmin>
        ),
      },

      // ── Convenience redirects ──
      { path: 'sign-in',   element: <Navigate to="/login"    replace /> },
      { path: 'sign-up',   element: <Navigate to="/register" replace /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
