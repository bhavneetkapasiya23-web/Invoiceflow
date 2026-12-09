import { Link } from 'react-router-dom';
import { ArrowLeft, FileSearch } from 'lucide-react';
import { GlassBackdrop, GlassButton, GlassCard } from '../components/glass';
import { PageTransition } from '../components/StateViews';

export function NotFoundPage() {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center px-4 py-12">
      <GlassBackdrop />
      <PageTransition className="relative z-10 w-full max-w-md">
        <GlassCard variant="glass" refract padding="lg" className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-glass bg-accent-50 text-accent-700 border border-accent-200/80">
            <FileSearch className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="mt-5 font-mono text-xs font-semibold uppercase tracking-widest text-accent-700">
            404 · Page not found
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            We couldn&apos;t find that page
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            The invoice, client, or link you tried to open may have moved or no longer exists.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
            <Link to="/dashboard">
              <GlassButton
                variant="primary"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
                className="w-full sm:w-auto"
              >
                Back to dashboard
              </GlassButton>
            </Link>
            <Link to="/invoices">
              <GlassButton variant="secondary" className="w-full sm:w-auto">
                View invoices
              </GlassButton>
            </Link>
          </div>
        </GlassCard>
      </PageTransition>
    </div>
  );
}
