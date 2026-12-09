import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Building2,
  Check,
  Eye,
  EyeOff,
  FileSliders,
  ImagePlus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { changePasswordApi, updateBusinessApi } from '../api/auth';
import {
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassInput,
  GlassSelect,
  GlassTabs,
  GlassTextarea,
  useToast,
} from '../components/glass';
import { PageTransition } from '../components/StateViews';
import { useAuth } from '../context/AuthContext';
import { GSTIN_REGEX, INDIAN_STATES } from '../utils/format';

type SettingsTab = 'profile' | 'defaults' | 'security';

const STATE_OPTIONS = INDIAN_STATES.map((s) => ({ value: s, label: s }));

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  businessName: z.string().trim().min(2, 'Business name is required'),
  gstin: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || GSTIN_REGEX.test(v.toUpperCase()), {
      message: 'Enter a valid 15-character Indian GSTIN (e.g. 09AAHCP4821K1Z8)',
    }),
  state: z.string().min(1, 'Select your business state'),
  address: z.string().trim().max(300, 'Address is too long').optional(),
});

const defaultsSchema = z.object({
  invoicePrefix: z
    .string()
    .trim()
    .min(2, 'Prefix must be 2–8 characters')
    .max(8, 'Prefix must be 2–8 characters')
    .regex(/^[A-Za-z0-9-]+$/, 'Use letters, numbers, or hyphens only'),
  defaultDueDays: z.coerce.number().int().min(0, 'Min 0 days').max(180, 'Max 180 days'),
  defaultNotes: z.string().trim().max(500, 'Notes are too long').optional(),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(4, 'Enter your current password'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ProfileFormValues = z.infer<typeof profileSchema>;
type DefaultsFormValues = z.infer<typeof defaultsSchema>;
type PasswordFormValues = z.infer<typeof passwordSchema>;

export function SettingsPage() {
  const { user, setUser } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [logoPreview, setLogoPreview] = useState<string | null>(user?.logoUrl ?? null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name ?? '',
      businessName: user?.businessName ?? '',
      gstin: user?.gstin ?? '',
      state: user?.state ?? 'Uttar Pradesh',
      address: user?.address ?? '',
    },
  });

  const defaultsForm = useForm<DefaultsFormValues>({
    resolver: zodResolver(defaultsSchema),
    defaultValues: {
      invoicePrefix: user?.invoicePrefix ?? 'INV',
      defaultDueDays: user?.defaultDueDays ?? 15,
      defaultNotes: user?.defaultNotes ?? '',
    },
  });

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  useEffect(() => {
    if (!user) return;
    profileForm.reset({
      name: user.name,
      businessName: user.businessName ?? '',
      gstin: user.gstin ?? '',
      state: user.state ?? 'Uttar Pradesh',
      address: user.address ?? '',
    });
    defaultsForm.reset({
      invoicePrefix: user.invoicePrefix,
      defaultDueDays: user.defaultDueDays,
      defaultNotes: user.defaultNotes ?? '',
    });
    setLogoPreview(user.logoUrl ?? null);
  }, [user, profileForm, defaultsForm]);

  const liveProfile = profileForm.watch();
  const liveDefaults = defaultsForm.watch();

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast({
        tone: 'error',
        title: 'Logo file too large',
        description: 'Please choose an image smaller than 2 MB.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const onSaveProfile = async (values: ProfileFormValues) => {
    setSavingProfile(true);
    try {
      const updated = await updateBusinessApi({
        name: values.name,
        businessName: values.businessName,
        gstin: values.gstin?.trim() ? values.gstin.trim().toUpperCase() : null,
        state: values.state,
        address: values.address?.trim() || null,
        logoUrl: logoPreview,
      });
      setUser(updated);
      toast({
        tone: 'success',
        title: 'Business profile saved',
        description: 'All future invoices will use your updated branding and GST details.',
      });
    } catch (err) {
      toast({
        tone: 'error',
        title: 'Failed to save profile',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const onSaveDefaults = async (values: DefaultsFormValues) => {
    setSavingDefaults(true);
    try {
      const updated = await updateBusinessApi({
        invoicePrefix: values.invoicePrefix.toUpperCase(),
        defaultDueDays: values.defaultDueDays,
        defaultNotes: values.defaultNotes?.trim() || null,
      });
      setUser(updated);
      toast({
        tone: 'success',
        title: 'Invoice defaults updated',
        description: `New invoices will start with prefix ${updated.invoicePrefix}.`,
      });
    } catch (err) {
      toast({
        tone: 'error',
        title: 'Failed to save defaults',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSavingDefaults(false);
    }
  };

  const onChangePassword = async (values: PasswordFormValues) => {
    setSavingPassword(true);
    try {
      await changePasswordApi({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      passwordForm.reset();
      toast({
        tone: 'success',
        title: 'Password updated',
        description: 'Your account password has been changed securely.',
      });
    } catch (err) {
      toast({
        tone: 'error',
        title: 'Password update failed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const previewPrefix = (liveDefaults.invoicePrefix || user?.invoicePrefix || 'INV').toUpperCase();
  const previewSeq = String(user?.nextInvoiceSeq ?? 19).padStart(4, '0');

  return (
    <PageTransition className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure your GST business identity, invoice defaults, and account security.
          </p>
        </div>

        <GlassTabs<SettingsTab>
          layoutId="settings-tabs"
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Settings sections"
          items={[
            {
              value: 'profile',
              label: 'Business profile',
              icon: <Building2 className="h-3.5 w-3.5" />,
            },
            {
              value: 'defaults',
              label: 'Invoice defaults',
              icon: <FileSliders className="h-3.5 w-3.5" />,
            },
            {
              value: 'security',
              label: 'Account & Security',
              icon: <ShieldCheck className="h-3.5 w-3.5" />,
            },
          ]}
        />
      </div>

      {/* Main Grid: Form + Live Invoice Header Mini-Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {activeTab === 'profile' ? (
            <GlassCard variant="glass" padding="lg">
              <form
                onSubmit={profileForm.handleSubmit(onSaveProfile)}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Business identity &amp; GSTIN
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Shown at the top of every PDF invoice and client payment page.
                  </p>
                </div>

                {/* Logo Upload */}
                <div className="flex flex-col gap-4 rounded-glass-sm border border-white/85 bg-white/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5">
                    {logoPreview ? (
                      <img
                        src={logoPreview}
                        alt="Business logo preview"
                        className="h-14 w-14 rounded-glass-sm border border-slate-200/80 bg-white object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-glass-sm border border-dashed border-slate-300 bg-white/80 text-sm font-bold text-accent-700">
                        {(liveProfile.businessName || 'IF').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Business logo</p>
                      <p className="text-xs text-slate-500">
                        PNG, JPG, or SVG up to 2 MB. Rendered crisply on PDFs.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileChange}
                      className="hidden"
                    />
                    <GlassButton
                      variant="secondary"
                      size="sm"
                      leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {logoPreview ? 'Replace' : 'Upload logo'}
                    </GlassButton>
                    {logoPreview ? (
                      <GlassButton
                        variant="ghost"
                        size="sm"
                        aria-label="Remove logo"
                        onClick={() => {
                          setLogoPreview(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="text-rosemuted-700 hover:text-rosemuted-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </GlassButton>
                    ) : null}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <GlassInput
                    label="Your full name"
                    error={profileForm.formState.errors.name?.message}
                    {...profileForm.register('name')}
                  />
                  <GlassInput
                    label="Registered business name"
                    error={profileForm.formState.errors.businessName?.message}
                    {...profileForm.register('businessName')}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <GlassInput
                    label="Business GSTIN"
                    placeholder="09AAHCP4821K1Z8"
                    maxLength={15}
                    className="font-mono uppercase"
                    hint="15-character GSTIN for tax invoices"
                    error={profileForm.formState.errors.gstin?.message}
                    {...profileForm.register('gstin')}
                  />
                  <GlassSelect
                    label="Place of supply (State)"
                    options={STATE_OPTIONS}
                    hint="Determines CGST+SGST vs IGST"
                    error={profileForm.formState.errors.state?.message}
                    {...profileForm.register('state')}
                  />
                </div>

                <GlassTextarea
                  label="Registered office address"
                  rows={3}
                  placeholder="Floor, building, city, state, PIN code"
                  error={profileForm.formState.errors.address?.message}
                  {...profileForm.register('address')}
                />

                <div className="flex justify-end border-t border-white/70 pt-4">
                  <GlassButton
                    variant="primary"
                    type="submit"
                    loading={savingProfile}
                    leftIcon={<Check className="h-4 w-4" />}
                  >
                    Save business profile
                  </GlassButton>
                </div>
              </form>
            </GlassCard>
          ) : activeTab === 'defaults' ? (
            <GlassCard variant="glass" padding="lg">
              <form
                onSubmit={defaultsForm.handleSubmit(onSaveDefaults)}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Invoice numbering &amp; defaults
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Pre-fill new invoices with consistent numbering, payment terms, and bank details.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <GlassInput
                    label="Invoice number prefix"
                    placeholder="INV"
                    maxLength={8}
                    className="font-mono uppercase"
                    hint={`Next invoice will be ${previewPrefix}-2026-${previewSeq}`}
                    error={defaultsForm.formState.errors.invoicePrefix?.message}
                    {...defaultsForm.register('invoicePrefix')}
                  />
                  <GlassInput
                    label="Default payment terms (days)"
                    type="number"
                    min={0}
                    max={180}
                    hint="Automatically sets due date on new invoices"
                    error={defaultsForm.formState.errors.defaultDueDays?.message}
                    {...defaultsForm.register('defaultDueDays')}
                  />
                </div>

                <GlassTextarea
                  label="Default notes & bank transfer details"
                  rows={4}
                  placeholder="Include NEFT/IMPS account details, UPI ID, or thank-you message..."
                  error={defaultsForm.formState.errors.defaultNotes?.message}
                  {...defaultsForm.register('defaultNotes')}
                />

                <div className="flex justify-end border-t border-white/70 pt-4">
                  <GlassButton
                    variant="primary"
                    type="submit"
                    loading={savingDefaults}
                    leftIcon={<Check className="h-4 w-4" />}
                  >
                    Save invoice defaults
                  </GlassButton>
                </div>
              </form>
            </GlassCard>
          ) : (
            <GlassCard variant="glass" padding="lg" className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Account email</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Used for signing in and receiving payment alerts.
                </p>
                <div className="mt-3 flex items-center justify-between rounded-glass-sm border border-white/85 bg-white/65 px-4 py-3">
                  <span className="text-sm font-medium text-slate-900">{user?.email}</span>
                  <GlassBadge tone="sage">Verified</GlassBadge>
                </div>
              </div>

              <form
                onSubmit={passwordForm.handleSubmit(onChangePassword)}
                className="space-y-4 border-t border-white/70 pt-5"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Change password</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Use at least 8 characters with a mix of letters and numbers.
                  </p>
                </div>

                <GlassInput
                  label="Current password"
                  type={showCurrentPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  error={passwordForm.formState.errors.currentPassword?.message}
                  rightSlot={
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw((v) => !v)}
                      aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                      className="rounded p-1 text-slate-400 hover:text-slate-600"
                    >
                      {showCurrentPw ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  }
                  {...passwordForm.register('currentPassword')}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <GlassInput
                    label="New password"
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    error={passwordForm.formState.errors.newPassword?.message}
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                        className="rounded p-1 text-slate-400 hover:text-slate-600"
                      >
                        {showNewPw ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    }
                    {...passwordForm.register('newPassword')}
                  />
                  <GlassInput
                    label="Confirm new password"
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    error={passwordForm.formState.errors.confirmPassword?.message}
                    {...passwordForm.register('confirmPassword')}
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <GlassButton
                    variant="primary"
                    type="submit"
                    loading={savingPassword}
                  >
                    Update password
                  </GlassButton>
                </div>
              </form>
            </GlassCard>
          )}
        </div>

        {/* Sticky Live Invoice Header Mini-Preview */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Live invoice header preview
              </span>
              <GlassBadge tone="accent">Updates live</GlassBadge>
            </div>

            <div className="glass-paper rounded-glass p-6">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 pb-5">
                <div className="flex items-start gap-3 min-w-0">
                  {logoPreview ? (
                    <img
                      src={logoPreview}
                      alt="Preview logo"
                      className="h-11 w-11 shrink-0 rounded-lg border border-slate-200/80 bg-white object-contain p-1"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent-600 text-xs font-bold text-white shadow-sm">
                      {(liveProfile.businessName || user?.businessName || 'IF')
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {liveProfile.businessName || 'Your Business Name'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {liveProfile.address || 'Registered business address'}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-600">
                      GSTIN: {(liveProfile.gstin || 'UNREGISTERED').toUpperCase()}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-accent-700">
                    Tax Invoice
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-slate-900">
                    {previewPrefix}-2026-{previewSeq}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Due in {Number(liveDefaults.defaultDueDays) || 0} days
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Place of supply
                  </p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {liveProfile.state || 'Select state'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Tax regime
                  </p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    GST (CGST/SGST · IGST)
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-lg bg-slate-50/90 p-3 text-[11px] text-slate-600 border border-slate-200/70">
                <p className="font-semibold text-slate-700">Default invoice notes</p>
                <p className="mt-1 line-clamp-3 leading-relaxed">
                  {liveDefaults.defaultNotes || 'No default notes configured yet.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
