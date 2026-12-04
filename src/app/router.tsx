import { createBrowserRouter, Link, Navigate, Outlet, ScrollRestoration } from 'react-router-dom'
import { ImportPage } from '../features/import/ImportPage'
import { Notices } from '../pwa/Notices'

function Layout() {
  return (
    <>
      <header className="top">
        <Link to="/"><span aria-hidden="true">♞</span> ChessReview</Link>
        <nav>
          <Link to="/statistics">Statistics</Link>
          <Link to="/settings">Settings</Link>
          <a href={`${import.meta.env.BASE_URL}licenses.txt`}>Licenses</a>
        </nav>
      </header>
      <Notices />
      <Outlet />
      <ScrollRestoration />
    </>
  )
}

export const router = createBrowserRouter([
  {
    element: <Layout />,
    HydrateFallback: () => null,
    children: [
      { path: '/', element: <ImportPage /> },
      // Loaded when first visited; the service worker already has the files offline.
      { path: '/review/:id', lazy: async () => ({ Component: (await import('../features/analysis/ReviewPage')).ReviewPage }) },
      { path: '/statistics', lazy: async () => ({ Component: (await import('../features/statistics/StatisticsPage')).StatisticsPage }) },
      { path: '/settings', lazy: async () => ({ Component: (await import('../features/settings/SettingsPage')).SettingsPage }) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
