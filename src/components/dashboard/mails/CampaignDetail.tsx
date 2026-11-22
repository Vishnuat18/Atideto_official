import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Mail,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Users,
  XCircle,
  Ban,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import {
  mailApi,
  type MailCampaign,
  type MailCampaignStatus,
  type MailRecipient,
  type MailStatusCounts
} from '@/lib/mailApi';
import emailLogo from '@/assets/atideto/email-logo.png';

function resolvePreviewLogo(html: string) {
  return String(html || '').replace(/cid:atideto-logo/g, emailLogo);
}

interface CampaignDetailProps {
  campaignId: number;
  onBack: () => void;
  onEdit: (campaign: MailCampaign) => void;
  onDuplicate: (campaign: MailCampaign) => void;
  onSendToMore: (campaign: MailCampaign) => void;
}

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  queued: 'bg-amber-50 text-amber-700 border-amber-200',
  sending: 'bg-blue-50 text-blue-700 border-blue-200',
  sent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-orange-50 text-orange-700 border-orange-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  scheduled: 'bg-violet-50 text-violet-700 border-violet-200',
  cancelled: 'bg-slate-100 text-slate-500 border-slate-200'
};

const RECIPIENT_STATUS_STYLES: Record<string, string> = {
  queued: 'bg-amber-50 text-amber-700',
  sending: 'bg-blue-50 text-blue-700',
  accepted: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-red-50 text-red-700',
  skipped: 'bg-slate-100 text-slate-600',
  unsubscribed: 'bg-violet-50 text-violet-700',
  pending: 'bg-slate-100 text-slate-600'
};

const EMPTY_COUNTS: MailStatusCounts = {
  pending: 0,
  queued: 0,
  sending: 0,
  accepted: 0,
  failed: 0,
  skipped: 0,
  unsubscribed: 0,
  retryableFailed: 0
};

function formatDate(value: string | null | undefined) {
  if (!value) return '-';
  try {
    return new Date(value).toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '-';
  }
}

function formatCategory(value: string) {
  return String(value || '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10.5px] font-extrabold uppercase tracking-wider ${STATUS_STYLES[status] || STATUS_STYLES.draft}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {status.replace(/-/g, ' ')}
    </span>
  );
}

function CountCard({
  label,
  value,
  icon,
  tone
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  tone: string;
}) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
      <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${tone}`}>{icon}</div>
      <p className="mt-2 text-lg font-black text-[#0F172A]">{value}</p>
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">{label}</p>
    </div>
  );
}

export default function CampaignDetail({ campaignId, onBack, onEdit, onDuplicate, onSendToMore }: CampaignDetailProps) {
  const [campaign, setCampaign] = useState<MailCampaign | null>(null);
  const [counts, setCounts] = useState<MailStatusCounts>(EMPTY_COUNTS);
  const [total, setTotal] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [recipients, setRecipients] = useState<MailRecipient[]>([]);
  const [recipientTotal, setRecipientTotal] = useState(0);
  const [recipientPage, setRecipientPage] = useState(1);
  const [recipientPageSize] = useState(20);
  const [recipientStatus, setRecipientStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');
  const [showText, setShowText] = useState(false);

  const loadCampaign = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await mailApi.getCampaign(campaignId);
        setCampaign(res.campaign);
        setCounts(res.status.counts || EMPTY_COUNTS);
        setTotal(res.status.total || res.campaign.recipientCount || 0);
        setRemaining(res.status.remaining || 0);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load campaign.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [campaignId]
  );

  const loadRecipients = useCallback(async () => {
    setRecipientsLoading(true);
    try {
      const res = await mailApi.getCampaignRecipients(campaignId, {
        status: recipientStatus,
        page: recipientPage,
        pageSize: recipientPageSize
      });
      setRecipients(res.recipients);
      setRecipientTotal(res.total);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load campaign recipients.');
    } finally {
      setRecipientsLoading(false);
    }
  }, [campaignId, recipientStatus, recipientPage, recipientPageSize]);

  useEffect(() => {
    loadCampaign();
  }, [loadCampaign]);

  useEffect(() => {
    loadRecipients();
  }, [loadRecipients]);

  const campaignStatus = campaign?.status;

  useEffect(() => {
    if (!campaignStatus || !['queued', 'sending'].includes(campaignStatus)) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await mailApi.getCampaignStatus(campaignId);
        setCounts(res.counts);
        setTotal(res.total);
        setRemaining(res.remaining);
        setCampaign((current) => (current ? { ...current, status: res.campaignStatus } : current));
        if (!['queued', 'sending'].includes(res.campaignStatus)) {
          loadCampaign(true);
          loadRecipients();
        }
      } catch {
        /* keep polling silently */
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [campaignStatus, campaignId, loadCampaign, loadRecipients]);

  useEffect(() => {
    setRecipientPage(1);
  }, [recipientStatus]);

  const processed = counts.accepted + counts.failed + counts.skipped + counts.unsubscribed;
  const progress = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 0;
  const recipientPages = Math.max(1, Math.ceil(recipientTotal / recipientPageSize));

  const canRetry = counts.failed > 0 && ['partial', 'failed', 'sent'].includes(campaign?.status || '');

  const retryFailed = async () => {
    if (!campaign) return;
    if (!window.confirm(`Retry ${counts.failed} failed recipient(s)?`)) return;
    setRetrying(true);
    try {
      const res = await mailApi.retryFailed(campaign.id);
      toast.success(res.queued > 0 ? `${res.queued} recipient(s) re-queued.` : 'No retryable recipients were found.');
      await loadCampaign(true);
      await loadRecipients();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to retry failed recipients.');
    } finally {
      setRetrying(false);
    }
  };

  const recipientCounts = useMemo(
    () => [
      { label: 'Accepted', value: counts.accepted, icon: <CheckCircle2 size={14} className="text-emerald-600" />, tone: 'bg-emerald-50' },
      { label: 'Failed', value: counts.failed, icon: <XCircle size={14} className="text-red-600" />, tone: 'bg-red-50' },
      { label: 'Queued', value: counts.queued + counts.pending, icon: <Clock size={14} className="text-amber-600" />, tone: 'bg-amber-50' },
      { label: 'Sending', value: counts.sending, icon: <Send size={14} className="text-blue-600" />, tone: 'bg-blue-50' },
      { label: 'Unsubscribed', value: counts.unsubscribed + counts.skipped, icon: <Ban size={14} className="text-violet-600" />, tone: 'bg-violet-50' },
      { label: 'Retryable', value: counts.retryableFailed, icon: <RotateCcw size={14} className="text-orange-600" />, tone: 'bg-orange-50' }
    ],
    [counts]
  );

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto rounded-2xl border border-[#E2E8F0] bg-white p-12 text-center text-xs font-medium text-[#64748B]">
        <RefreshCw size={18} className="animate-spin mx-auto mb-3 text-[#0056FF]" />
        Loading campaign...
      </div>
    );
  }

  if (error || !campaign) {
    return (
      <div className="max-w-7xl mx-auto space-y-4">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-xs font-bold text-[#475569] hover:text-[#0F172A]">
          <ArrowLeft size={14} /> Back to campaigns
        </button>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-xs text-red-700">
          <p className="font-extrabold">Campaign could not be loaded</p>
          <p className="mt-1">{error || 'Campaign not found.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto animate-in fade-in duration-200">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <button type="button" onClick={onBack} className="p-2 rounded-xl border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]" title="Back to campaigns">
            <ArrowLeft size={16} />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={campaign.status} />
              <span className="text-[10px] font-mono font-bold text-[#94A3B8]">{campaign.campaignCode}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight mt-1.5">{campaign.campaignName}</h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1 max-w-2xl">{campaign.subject || 'No subject'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:pl-12">
          <button type="button" onClick={() => loadCampaign(true)} disabled={refreshing} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[11px] font-bold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60">
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
          {campaign.status === 'draft' && (
            <button type="button" onClick={() => onEdit(campaign)} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0052FF] text-white text-[11px] font-extrabold hover:bg-[#0043D6]">
              <Pencil size={13} /> Edit Draft
            </button>
          )}
          {canRetry && (
            <button type="button" onClick={retryFailed} disabled={retrying} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-orange-200 bg-orange-50 text-orange-700 text-[11px] font-extrabold hover:bg-orange-100 disabled:opacity-60">
              <RotateCcw size={13} className={retrying ? 'animate-spin' : ''} /> Retry Failed
            </button>
          )}
          <button type="button" onClick={() => onSendToMore(campaign)} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0A1938] text-white text-[11px] font-extrabold hover:bg-[#122A52]" title="Copy this campaign and send it to different email addresses">
            <Send size={13} /> Send to more
          </button>
          <button type="button" onClick={() => onDuplicate(campaign)} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[11px] font-bold text-[#475569] hover:bg-[#F8FAFC]">
            <Copy size={13} /> Duplicate
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[0.85fr_1.15fr] gap-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm font-extrabold text-[#0F172A]">Campaign overview</h2>
            <p className="text-[11px] text-[#64748B] mt-0.5">Snapshot of this email and its delivery state.</p>
          </div>
          <div className="space-y-2">
            {[
              ['Category', formatCategory(campaign.category)],
              ['Created by', campaign.createdBy || '-'],
              ['Created', formatDate(campaign.createdAt)],
              ['Queued', formatDate(campaign.queuedAt)],
              ['Completed', formatDate(campaign.sentAt)],
              ['Audience', (campaign.selectedCategories || []).join(', ') || '-'],
              ['Recipients', String(campaign.recipientCount || total)]
            ].map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-3 rounded-xl bg-[#F8FAFC] px-3 py-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">{label}</span>
                <span className="text-[11px] font-bold text-[#0F172A] text-right break-words">{value}</span>
              </div>
            ))}
          </div>
          {campaign.lastError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[11px] text-red-700">
              <p className="font-extrabold">Last error</p>
              <p className="mt-0.5 break-words">{campaign.lastError}</p>
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A]">Delivery progress</h2>
              <p className="text-[11px] text-[#64748B] mt-0.5">Accepted means the SMTP provider accepted the message.</p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#0056FF] flex items-center justify-center">
              <Mail size={17} />
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-end justify-between">
              <p className="text-3xl font-black text-[#0F172A]">{counts.accepted}</p>
              <p className="text-[11px] font-bold text-[#64748B]">of {total} recipients</p>
            </div>
            <div className="mt-2 h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-[#0052FF] to-[#38BDF8] transition-all" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] font-medium text-[#94A3B8]">
              <span>{progress}% processed</span>
              <span>{remaining} remaining</span>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 sm:grid-cols-6 gap-2">
            {recipientCounts.map((item) => (
              <CountCard key={item.label} {...item} />
            ))}
          </div>
          {campaign.status === 'draft' && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] p-3 text-[11px] text-[#1D4ED8]">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <p>This campaign is still a draft. Open the builder to choose recipients and queue delivery.</p>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <Users size={16} className="text-[#0056FF]" />
            <h2 className="text-sm font-extrabold text-[#0F172A]">Recipients</h2>
            <span className="px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[10px] font-bold text-[#64748B]">{recipientTotal}</span>
          </div>
          <select value={recipientStatus} onChange={(event) => setRecipientStatus(event.target.value)} className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] font-bold text-[#475569] outline-none focus:border-[#0056FF]">
            <option value="all">All statuses</option>
            <option value="accepted">Accepted</option>
            <option value="queued">Queued</option>
            <option value="sending">Sending</option>
            <option value="failed">Failed</option>
            <option value="unsubscribed">Unsubscribed</option>
          </select>
        </div>

        {recipientsLoading ? (
          <div className="p-8 text-center text-[11px] text-[#64748B]"><RefreshCw size={15} className="animate-spin inline mr-2" />Loading recipients...</div>
        ) : recipients.length === 0 ? (
          <div className="p-8 text-center text-[11px] text-[#64748B]">No recipients recorded for this campaign yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[10px] uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5 font-extrabold">Recipient</th>
                  <th className="px-4 py-2.5 font-extrabold">Type</th>
                  <th className="px-4 py-2.5 font-extrabold">Status</th>
                  <th className="px-4 py-2.5 font-extrabold">Attempts</th>
                  <th className="px-4 py-2.5 font-extrabold">Message ID / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {recipients.map((recipient) => (
                  <tr key={`${recipient.email}-${recipient.id}`} className="hover:bg-[#F8FAFC]/70">
                    <td className="px-4 py-3">
                      <p className="font-extrabold text-[#0F172A]">{recipient.name || '-'}</p>
                      <p className="text-[10px] text-[#64748B]">{recipient.email}</p>
                    </td>
                    <td className="px-4 py-3 text-[10.5px] font-bold capitalize text-[#475569]">{recipient.recipientType}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-[9.5px] font-extrabold uppercase tracking-wider ${RECIPIENT_STATUS_STYLES[recipient.status || 'queued'] || RECIPIENT_STATUS_STYLES.queued}`}>
                        {String(recipient.status || 'queued').replace(/-/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[10.5px] font-bold text-[#475569]">{recipient.attempts || 0}</td>
                    <td className="px-4 py-3">
                      <p className={`text-[10px] max-w-[260px] truncate ${recipient.errorMessage ? 'text-red-600' : 'text-[#64748B]'}`} title={recipient.errorMessage || recipient.providerMessageId || ''}>
                        {recipient.errorMessage || recipient.providerMessageId || '-'}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {recipientTotal > recipientPageSize && (
          <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 py-2.5">
            <span className="text-[10px] font-medium text-[#64748B]">Page {recipientPage} of {recipientPages}</span>
            <div className="flex gap-1">
              <button type="button" disabled={recipientPage <= 1} onClick={() => setRecipientPage((value) => value - 1)} className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40"><ChevronLeft size={12} /></button>
              <button type="button" disabled={recipientPage >= recipientPages} onClick={() => setRecipientPage((value) => value + 1)} className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40"><ChevronRight size={12} /></button>
            </div>
          </div>
        )}
      </div>

      {campaign.generatedHtml && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye size={15} className="text-[#0056FF]" />
              <h2 className="text-sm font-extrabold text-[#0F172A]">Stored email snapshot</h2>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setShowText((value) => !value)} className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[10.5px] font-bold text-[#475569] hover:bg-[#F8FAFC]">
                {showText ? 'Show HTML' : 'Show Text'}
              </button>
              <a href={`data:text/html;charset=utf-8,${encodeURIComponent(resolvePreviewLogo(campaign.generatedHtml))}`} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[10.5px] font-bold text-[#475569] hover:bg-[#F8FAFC]">
                Open Full Preview
              </a>
            </div>
          </div>
          {showText ? (
            <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-[#F8FAFC] p-3 text-[10px] leading-relaxed text-[#475569] font-mono">{campaign.generatedText || 'No plain-text snapshot.'}</pre>
          ) : (
            <iframe title="Stored email preview" srcDoc={resolvePreviewLogo(campaign.generatedHtml)} sandbox="" className="mt-3 w-full h-[520px] rounded-xl border border-[#E2E8F0] bg-white" />
          )}
        </div>
      )}
    </div>
  );
}

