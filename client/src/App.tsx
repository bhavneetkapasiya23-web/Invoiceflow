import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlassCard, GlassSkeleton, LiquidGlassFilter, ToastProvider } from './components/glass';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';

// Route-level code splitting
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const InvoicesPage = lazy(() =>
  import('./pages/InvoicesPage').then((m) => ({ default: m.InvoicesPage })),
);
const InvoiceEditorPage = lazy(() =>
  import('./pages/InvoiceEditorPage').then((m) => ({ default: m.InvoiceEditorPage })),
);
const InvoiceDetailPage = lazy(() =>
  import('./pages/InvoiceDetailPage').then((m) => ({ default: m.InvoiceDetailPage })),
);
const ClientsPage = lazy(() =>
  import('./pages/ClientsPage').then((m) => ({ default: m.ClientsPage })),
);
const RecurringPage = lazy(() =>
  import('./pages/RecurringPage').then((m) => ({ default: m.RecurringPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const PublicInvoicePage = lazy(() =>
  import('./pages/PublicInvoicePage').then((m) => ({ default: m.PublicInvoicePage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function RouteFallback() {
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      <GlassCard variant="glass" padding="lg" className="space-y-4">
        <GlassSkeleton className="h-7 w-48" />
        <GlassSkeleton className="h-4 w-72" />
        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
          <GlassSkeleton className="h-24 w-full" />
          <GlassSkeleton className="h-24 w-full" />
          <GlassSkeleton className="h-24 w-full" />
        </div>
      </GlassCard>
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <LiquidGlassFilter />
            <BrowserRouter>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/pay/:token" element={<PublicInvoicePage />} />

                  <Route element={<ProtectedRoute />}>
                    <Route element={<Layout />}>
                      <Route path="/dashboard" element={<DashboardPage />} />
                      <Route path="/invoices" element={<InvoicesPage />} />
                      <Route path="/invoices/new" element={<InvoiceEditorPage />} />
                      <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
                      <Route path="/invoices/:id/edit" element={<InvoiceEditorPage />} />
                      <Route path="/clients" element={<ClientsPage />} />
                      <Route path="/recurring" element={<RecurringPage />} />
                      <Route path="/settings" element={<SettingsPage />} />
                    </Route>
                  </Route>

                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
