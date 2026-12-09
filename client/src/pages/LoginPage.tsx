import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { z } from 'zod';
import { getApiErrorMessage } from '../api/http';
import {
  GlassBackdrop,
  GlassButton,
  GlassCard,
  GlassInput,
  InvoiceStatusBadge,
  useToast,
} from '../components/glass';
import { PageTransition } from '../components/StateViews';
import { useAuth } from '../context/AuthContext';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  if (user) return <Navigate to="/dashboard" replace />;

  const onSubmit = async (values: LoginValues) => {
    setError(null);
    try {
      await login(values.email, values.password);
      toast({ title: 'Welcome back to InvoiceFlow' });
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password'));
    }
  };

  const fillDemo = () => {
    setValue('email', 'demo@invoiceflow.in', { shouldValidate: true });
    setValue('password', 'Demo@1234', { shouldValidate: true });
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center px-4 py-10 sm:px-6 lg:px-10">
      <GlassBackdrop />

      <PageTransition className="grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left Brand Story */}
        <div className="space-y-6 lg:col-span-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-glass-sm bg-accent-600 text-sm font-bold text-white shadow-[0_8px_20px_rgba(59,75,168,0.28)]">
              IF
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight text-slate-900">InvoiceFlow</p>
              <p className="text-xs font-medium text-slate-500">GST billing for Indian teams</p>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="max-w-lg text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              Calm, GST-accurate invoicing built for Indian studios.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-slate-600">
              Automatic CGST, SGST, and IGST splits based on client state, recurring retainers,
              one-click payment links, and clean tax-ready PDFs.
            </p>
          </div>

          {/* Grounded Product Preview Card */}
          <GlassCard variant="glass" padding="md" className="hidden sm:block max-w-md">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-3">
              <div>
                <p className="font-mono text-xs font-semibold text-slate-900">INV-2026-0017</p>
                <p className="text-xs text-slate-500">Sabarmati Logistics Co. · Gujarat</p>
              </div>
              <InvoiceStatusBadge status="SENT" />
            </div>
            <div className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Taxable value</span>
                <span className="tabular-money font-medium text-slate-800">₹32,000.00</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>IGST (Inter-state · UP → GJ)</span>
                <span className="tabular-money font-medium text-slate-800">₹5,040.00</span>
              </div>
              <div className="flex justify-between border-t border-slate-200/70 pt-2 text-sm font-semibold text-slate-900">
                <span>Total due</span>
                <span className="tabular-money text-accent-700">₹37,040.00</span>
              </div>
            </div>
          </GlassCard>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-sage-700 shrink-0" aria-hidden="true" />
            <span>Indian paise-precision ledger · 0%, 5%, 12%, 18%, and 28% GST slabs</span>
          </div>
        </div>

        {/* Right Glass Auth Card */}
        <div className="lg:col-span-6">
          <GlassCard variant="strong" refract padding="lg" className="mx-auto w-full max-w-md">
            <h2 className="text-xl font-bold text-slate-900">Sign in</h2>
            <p className="mt-1 text-sm text-slate-600">
              Access your invoices, GST summaries, and client ledger.
            </p>

            {error ? (
              <div
                role="alert"
                className="mt-4 rounded-glass-sm border border-rosemuted-200 bg-rosemuted-50 px-3.5 py-2.5 text-xs font-medium text-rosemuted-700"
              >
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
              <GlassInput
                label="Work email"
                type="email"
                autoComplete="email"
                placeholder="demo@invoiceflow.in"
                error={errors.email?.message}
                {...register('email')}
              />

              <GlassInput
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                error={errors.password?.message}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-white/70 hover:text-slate-800"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
                {...register('password')}
              />

              <GlassButton
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={isSubmitting}
              >
                Sign in
              </GlassButton>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-glass-sm border border-slate-200/70 bg-white/60 px-3.5 py-2.5 text-xs text-slate-600">
              <span>
                Demo: <strong className="font-mono text-slate-800">demo@invoiceflow.in</strong>
              </span>
              <button
                type="button"
                onClick={fillDemo}
                className="font-semibold text-accent-600 hover:text-accent-700"
              >
                Autofill
              </button>
            </div>

            <p className="mt-6 text-center text-sm text-slate-600">
              New to InvoiceFlow?{' '}
              <Link to="/register" className="font-semibold text-accent-600 hover:text-accent-700">
                Create an account
              </Link>
            </p>
          </GlassCard>
        </div>
      </PageTransition>
    </div>
  );
}
