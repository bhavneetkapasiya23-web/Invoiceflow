import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Eye, EyeOff } from 'lucide-react';
import { z } from 'zod';
import { getApiErrorMessage } from '../api/http';
import {
  GlassBackdrop,
  GlassButton,
  GlassCard,
  GlassInput,
  GlassSelect,
  useToast,
} from '../components/glass';
import { PageTransition } from '../components/StateViews';
import { useAuth } from '../context/AuthContext';
import { INDIAN_STATES } from '../utils/format';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name'),
  businessName: z.string().trim().min(2, 'Enter your studio or company name'),
  email: z.string().trim().email('Enter a valid email address'),
  state: z.string().min(1, 'Select your business state'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Include at least one uppercase letter')
    .regex(/[0-9]/, 'Include at least one number'),
});

type RegisterValues = z.infer<typeof registerSchema>;

const STATE_OPTIONS = INDIAN_STATES.map((s) => ({ value: s, label: s }));

export function RegisterPage() {
  const { user, register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      businessName: '',
      email: '',
      state: 'Uttar Pradesh',
      password: '',
    },
  });

  if (user) return <Navigate to="/dashboard" replace />;

  const onSubmit = async (values: RegisterValues) => {
    setError(null);
    try {
      await registerAccount(values);
      toast({ title: 'Workspace created', description: 'Welcome to InvoiceFlow.' });
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create account'));
    }
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center px-4 py-10 sm:px-6 lg:px-10">
      <GlassBackdrop />

      <PageTransition className="grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left Brand Story */}
        <div className="space-y-6 lg:col-span-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-glass-sm bg-accent-600 text-sm font-bold text-white shadow-[0_8px_20px_rgba(59,75,168,0.28)]">
              IF
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight text-slate-900">InvoiceFlow</p>
              <p className="text-xs font-medium text-slate-500">GST billing for Indian teams</p>
            </div>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
            Set up GST-ready billing in under two minutes.
          </h1>

          <ul className="space-y-3 text-sm text-slate-600">
            {[
              'Auto-detect intra-state CGST/SGST vs inter-state IGST',
              'Sequential invoice numbers with custom prefixes',
              'Shareable client payment links with live status tracking',
              'Recurring retainer schedules and overdue follow-up drafts',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage-50 text-sage-700 border border-sage-200">
                  <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Right Glass Card */}
        <div className="lg:col-span-7">
          <GlassCard variant="strong" refract padding="lg" className="mx-auto w-full max-w-lg">
            <h2 className="text-xl font-bold text-slate-900">Create your account</h2>
            <p className="mt-1 text-sm text-slate-600">
              Start sending clean Indian GST invoices right away.
            </p>

            {error ? (
              <div
                role="alert"
                className="mt-4 rounded-glass-sm border border-rosemuted-200 bg-rosemuted-50 px-3.5 py-2.5 text-xs font-medium text-rosemuted-700"
              >
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <GlassInput
                  label="Your name"
                  placeholder="Bhavneet Singh"
                  error={errors.name?.message}
                  {...register('name')}
                />
                <GlassInput
                  label="Business name"
                  placeholder="PixelCraft Digital Studio"
                  error={errors.businessName?.message}
                  {...register('businessName')}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <GlassInput
                  label="Work email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@studio.in"
                  error={errors.email?.message}
                  {...register('email')}
                />
                <GlassSelect
                  label="Business state"
                  options={STATE_OPTIONS}
                  error={errors.state?.message}
                  {...register('state')}
                />
              </div>

              <GlassInput
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Min 8 chars, 1 uppercase, 1 number"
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
                Create workspace
              </GlassButton>
            </form>

            <p className="mt-5 text-center text-sm text-slate-600">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-accent-600 hover:text-accent-700">
                Sign in
              </Link>
            </p>
          </GlassCard>
        </div>
      </PageTransition>
    </div>
  );
}
