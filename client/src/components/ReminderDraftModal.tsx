import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, Copy, Send } from 'lucide-react';
import { generateAiReminderDraftApi } from '../api/ai';
import { getApiErrorMessage } from '../api/http';
import {
  GlassButton,
  GlassDialog,
  GlassSkeleton,
  GlassTabs,
  GlassTextarea,
  useToast,
} from './glass';

interface ReminderDraftModalProps {
  open: boolean;
  onClose: () => void;
  invoiceId: string | null;
  invoiceNumber?: string;
}

const TONE_TABS: Array<{ value: 'friendly' | 'firm'; label: string }> = [
  { value: 'friendly', label: 'Friendly' },
  { value: 'firm', label: 'Firm' },
];

export function ReminderDraftModal({
  open,
  onClose,
  invoiceId,
  invoiceNumber,
}: ReminderDraftModalProps) {
  const { toast } = useToast();
  const [tone, setTone] = useState<'friendly' | 'firm'>('friendly');
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);

  const mutation = useMutation({
    mutationFn: (vars: { id: string; nextTone: 'friendly' | 'firm' }) =>
      generateAiReminderDraftApi(vars.id, vars.nextTone),
    onSuccess: (res) => {
      setText(res.emailText);
    },
  });

  useEffect(() => {
    if (open && invoiceId) {
      setTone('friendly');
      setText('');
      mutation.mutate({ id: invoiceId, nextTone: 'friendly' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoiceId]);

  const handleToneChange = (nextTone: 'friendly' | 'firm') => {
    setTone(nextTone);
    if (invoiceId) {
      mutation.mutate({ id: invoiceId, nextTone });
    }
  };

  const handleCopy = async () => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    toast({ title: 'Reminder copied to clipboard' });
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleMarkSent = () => {
    toast({
      title: 'Reminder queued for delivery',
      description: invoiceNumber
        ? `Payment reminder for ${invoiceNumber} is ready.`
        : undefined,
    });
    onClose();
  };

  return (
    <GlassDialog
      open={open}
      onClose={onClose}
      title={invoiceNumber ? `Draft reminder · ${invoiceNumber}` : 'Draft payment reminder'}
      description="Customize the tone before copying or sending to your client."
      size="md"
      footer={
        <>
          <GlassButton variant="ghost" onClick={onClose}>
            Close
          </GlassButton>
          <GlassButton
            variant="secondary"
            leftIcon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            disabled={!text || mutation.isPending}
            onClick={handleCopy}
          >
            {copied ? 'Copied' : 'Copy text'}
          </GlassButton>
          <GlassButton
            variant="primary"
            leftIcon={<Send className="h-4 w-4" />}
            disabled={!text || mutation.isPending}
            onClick={handleMarkSent}
          >
            Send reminder
          </GlassButton>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-600">Message tone</span>
          <GlassTabs
            items={TONE_TABS}
            value={tone}
            onChange={handleToneChange}
            layoutId="reminder-tone-tabs"
            ariaLabel="Reminder tone"
            size="sm"
          />
        </div>

        {mutation.isError ? (
          <div
            role="alert"
            className="rounded-glass-sm border border-rosemuted-200 bg-rosemuted-50 px-3.5 py-2.5 text-xs font-medium text-rosemuted-700"
          >
            {getApiErrorMessage(mutation.error)}
          </div>
        ) : null}

        {mutation.isPending ? (
          <div className="space-y-2.5 py-2">
            <GlassSkeleton className="h-4 w-3/4" />
            <GlassSkeleton className="h-4 w-full" />
            <GlassSkeleton className="h-4 w-5/6" />
            <GlassSkeleton className="h-4 w-2/3" />
            <GlassSkeleton className="h-4 w-4/5" />
          </div>
        ) : (
          <GlassTextarea
            label="Email preview"
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="leading-relaxed"
          />
        )}
      </div>
    </GlassDialog>
  );
}
