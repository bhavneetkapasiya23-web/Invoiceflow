import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { GlassBackdrop, GlassButton, GlassCard } from './glass';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(error: Error): void {
    console.error('InvoiceFlow ErrorBoundary caught:', error);
  }

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="relative flex min-h-screen items-center justify-center p-6">
        <GlassBackdrop />
        <GlassCard variant="strong" padding="lg" className="w-full max-w-md text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-glass bg-rosemuted-50 text-rosemuted-700 border border-rosemuted-200">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">Something went wrong</h1>
          <p className="mt-2 text-sm text-slate-600">{this.state.message}</p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <GlassButton
              variant="primary"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/dashboard';
              }}
            >
              Reload workspace
            </GlassButton>
          </div>
        </GlassCard>
      </div>
    );
  }
}
