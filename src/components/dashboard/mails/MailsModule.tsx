import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearAuthToken, hasAuthToken } from '@/lib/authToken';
import {
  Mail,
  Plus,
  RefreshCw,
  Eye,
  Copy,
  Trash2,
  Search,
  AlertCircle,
  CheckCircle2,
  Clock,
  Send,
  Inbox,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Server
} from 'lucide-react';
import { toast } from 'sonner';
import { mailApi, type MailAudience, type MailCampaign, type MailCampaignStatus, type MailStats } from '@/lib/mailApi';
import CampaignBuilder from './CampaignBuilder';
import CampaignDetail from './CampaignDetail';

type View = 'list' | 'builder' | 'detail';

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

const STATUS_OPTIONS = ['all', 'draft', 'queued', 'sending', 'sent', 'partial', 'failed'] as const;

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

export function StatusBadge({ status }: { status: MailCampaignStatus | string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10.5px] font-extrabold uppercase tracking-wider ${
        STATUS_STYLES[status] || STATUS_STYLES.draft
      }`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {String(status || 'draft').replace(/-/g, ' ')}
    </span>
  );
}

function StatCard({
  label,
  value,
  hint,
  icon
}: {
  label: string;
  value: number | string;
  hint: string;
  icon: React.ReactNode;
  tone: string;
}) {
  return (
    <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">{label}</p>
          <p className="mt-1.5 font-heading text-2xl font-semibold tracking-tight tabular-nums text-neutral-950">{value}</p>
          <p className="mt-1 text-[11px] text-neutral-500">{hint}</p>
        </div>
        <div className="text-neutral-400">{icon}</div>
      </div>
    </div>
  );
}

export default function MailsModule() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>('list');
  const [detailId, setDetailId] = useState<number | null>(null);
  const [editingCampaign, setEditingCampaign] = useState<MailCampaign | null>(null);
  const [stats, setStats] = useState<MailStats | null>(null);
  const [campaigns, setCampaigns] = useState<MailCampaign[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [providerConfigured, setProviderConfigured] = useState<boolean | null>(null);
  const [providerLabel, setProviderLabel] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadData = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const [statsRes, listRes] = await Promise.all([
          mailApi.getStats(),
          mailApi.listCampaigns({ status: statusFilter, search: debouncedSearch, page, pageSize })
        ]);
        setStats(statsRes.stats);
        setCampaigns(listRes.campaigns);
        setTotal(listRes.total);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to load email campaigns.';
        setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter, debouncedSearch, page, pageSize]
  );

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  useEffect(() => {
    const retryWhenAuthenticated = () => {
      if (hasAuthToken()) setRefreshKey((key) => key + 1);
    };
    window.addEventListener('atideto_auth_change', retryWhenAuthenticated);
    window.addEventListener('storage', retryWhenAuthenticated);
    return () => {
      window.removeEventListener('atideto_auth_change', retryWhenAuthenticated);
      window.removeEventListener('storage', retryWhenAuthenticated);
    };
  }, []);

  const handleReauthenticate = () => {
    clearAuthToken();
    try {
      localStorage.removeItem('atideto_sql_user');
      localStorage.removeItem('atideto_dashboard_mode');
    } catch { /* ignore */ }
    window.dispatchEvent(new Event('atideto_auth_change'));
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    let cancelled = false;
    mailApi
      .getProviderStatus()
      .then((res) => {
        if (cancelled) return;
        setProviderConfigured(res.provider.configured);
        setProviderLabel(res.provider.configured ? `${res.provider.host}:${res.provider.port}` : 'SMTP not configured');
      })
      .catch(() => {
        if (!cancelled) {
          setProviderConfigured(null);
          setProviderLabel('Provider status unavailable');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleDelete = async (campaign: MailCampaign) => {
    if (!window.confirm(`Delete "${campaign.campaignName}"? This cannot be undone.`)) return;
    try {
      await mailApi.deleteCampaign(campaign.id);
      toast.success('Campaign deleted.');
      setRefreshKey((key) => key + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete campaign.');
    }
  };

  const handleDuplicate = async (campaign: MailCampaign) => {
    try {
      const res = await mailApi.duplicateCampaign(campaign.id);
      toast.success('Campaign duplicated as a draft.');
      setEditingCampaign(res.campaign);
      setView('builder');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to duplicate campaign.');
    }
  };

  const handleSendToMore = async (campaign: MailCampaign) => {
    try {
      const res = await mailApi.duplicateCampaign(campaign.id);
      const resetAudience: MailAudience = {
        categories: campaign.audience?.categories?.length ? campaign.audience.categories : ['students'],
        filters: {},
        selectionMode: 'manual',
        includedEmails: [],
        excludedEmails: [],
        extraEmails: []
      };
      await mailApi.updateCampaign(res.campaign.id, { audience: resetAudience });
      toast.success('Campaign copied. Add the new email addresses, then send.');
      setEditingCampaign({ ...res.campaign, audience: resetAudience });
      setDetailId(null);
      setView('builder');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to prepare campaign for new recipients.');
    }
  };

  const openDetail = (campaign: MailCampaign) => {
    setDetailId(campaign.id);
    setView('detail');
  };

  const openBuilder = (campaign?: MailCampaign | null) => {
    setEditingCampaign(campaign || null);
    setView('builder');
  };

  const openDraftFromDetail = (campaign: MailCampaign) => {
    setDetailId(null);
    setEditingCampaign(campaign);
    setView('builder');
  };

  const statsCards = useMemo(
    () => [
      {
        label: 'Campaigns Sent',
        value: stats?.sentCampaigns || 0,
        hint: `${stats?.acceptedEmails || 0} accepted recipient emails`,
        icon: <Send size={18} className="text-emerald-600" />,
        tone: 'bg-emerald-50'
      },
      {
        label: 'Drafts',
        value: stats?.drafts || 0,
        hint: 'Saved and ready to edit',
        icon: <Pencil size={18} className="text-slate-600" />,
        tone: 'bg-slate-100'
      },
      {
        label: 'Active Queues',
        value: stats?.activeCampaigns || 0,
        hint: 'Queued or currently sending',
        icon: <Clock size={18} className="text-amber-600" />,
        tone: 'bg-amber-50'
      },
      {
        label: 'Needs Attention',
        value: stats?.failedCampaigns || 0,
        hint: 'Campaigns with zero accepted emails',
        icon: <AlertCircle size={18} className="text-red-600" />,
        tone: 'bg-red-50'
      }
    ],
    [stats]
  );

  if (view === 'builder') {
    return (
      <CampaignBuilder
        initialCampaign={editingCampaign}
        onCancel={() => {
          setEditingCampaign(null);
          setView('list');
          setRefreshKey((key) => key + 1);
        }}
        onSaved={(campaign) => {
          setEditingCampaign(campaign);
          setRefreshKey((key) => key + 1);
        }}
        onCompleted={(campaignId) => {
          setEditingCampaign(null);
          setDetailId(campaignId);
          setView('detail');
          setRefreshKey((key) => key + 1);
        }}
      />
    );
  }

  if (view === 'detail' && detailId) {
    return (
      <CampaignDetail
        campaignId={detailId}
        onBack={() => {
          setDetailId(null);
          setView('list');
          setRefreshKey((key) => key + 1);
        }}
        onEdit={openDraftFromDetail}
        onDuplicate={(campaign) => {
          setDetailId(null);
          handleDuplicate(campaign);
        }}
        onSendToMore={handleSendToMore}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-col justify-between gap-3 border-b border-neutral-200/80 pb-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="font-heading text-xl font-semibold tracking-tight text-neutral-950 sm:text-2xl">
            Email Campaigns
          </h1>
          <p className="mt-0.5 text-xs font-medium text-neutral-500">
            Zoho bulk mail dispatch &amp; tracking
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium ${
              providerConfigured === true
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : providerConfigured === false
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-neutral-200 bg-white text-neutral-600'
            }`}
            title={providerLabel}
          >
            <Server size={13} />
            <span>
              {providerConfigured === true
                ? 'Zoho Connected'
                : providerConfigured === false
                  ? 'Zoho Unconfigured'
                  : 'Checking Zoho'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => openBuilder(null)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            <Plus size={14} />
            <span>Create Campaign</span>
          </button>
        </div>
      </div>

      {providerConfigured === false && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          <AlertCircle size={17} className="shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Zoho Mail sending is not configured.</p>
            <p className="mt-0.5 text-amber-700">
              Add your Zoho Mail <code className="font-mono bg-amber-100 px-1 rounded">SMTP_USER</code>,{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">SMTP_PASS</code>, and{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">SMTP_HOST</code> to the server environment. Drafts and previews still work.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          <AlertCircle size={17} className="shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Unable to load mail data</p>
            <p className="mt-0.5 text-red-700">{error}</p>
            {error.toLowerCase().includes('session') || error.toLowerCase().includes('authoriz') ? (
              <p className="mt-1 text-red-700">
                Your mail session is missing or expired. Sign in again to create a secure mail session.
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => loadData()}
                className="px-3 py-1.5 rounded-lg border border-red-300 bg-white text-[11px] font-bold text-red-700 hover:bg-red-100"
              >
                Retry
              </button>
              {error.toLowerCase().includes('session') || error.toLowerCase().includes('authoriz') ? (
                <button
                  type="button"
                  onClick={handleReauthenticate}
                  className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-[11px] font-bold hover:bg-red-800"
                >
                  Sign in again
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {statsCards.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="flex flex-col justify-between gap-3 border-b border-neutral-200/80 px-4 py-3.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Inbox size={15} className="text-neutral-500" />
            <h2 className="font-heading text-sm font-semibold text-neutral-950">Campaigns</h2>
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-neutral-600">{total}</span>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search campaigns..."
                className="h-8 w-full rounded-lg border border-neutral-200 bg-white pl-9 pr-3 text-xs font-medium text-neutral-950 outline-none focus:border-neutral-950 sm:w-56"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-8 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 outline-none focus:border-neutral-950 cursor-pointer"
            >
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status === 'all' ? 'All statuses' : status.charAt(0).toUpperCase() + status.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs font-medium text-neutral-500">
            <RefreshCw size={18} className="mx-auto mb-3 animate-spin text-neutral-500" />
            Loading campaigns...
          </div>
        ) : campaigns.length === 0 ? (
          <div className="p-12 text-center">
            <Mail size={20} className="mx-auto text-neutral-400" />
            <p className="mt-2.5 text-sm font-semibold text-neutral-950">No campaigns yet</p>
            <button
              type="button"
              onClick={() => openBuilder(null)}
              className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              <Plus size={14} /> Create Campaign
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-neutral-200/80 bg-neutral-50/70 text-[11px] uppercase tracking-[0.06em] text-neutral-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Campaign</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Recipients</th>
                  <th className="px-4 py-2.5 font-medium">Created</th>
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {campaigns.map((campaign) => (
                  <tr key={campaign.id} className="transition-colors hover:bg-neutral-50/70">
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => openDetail(campaign)}
                        className="group text-left cursor-pointer"
                      >
                        <span className="block font-semibold text-neutral-950 transition-colors group-hover:underline">
                          {campaign.campaignName}
                        </span>
                        <span className="mt-0.5 block max-w-[360px] truncate text-[11px] text-neutral-500">
                          {campaign.subject || 'No subject'}
                        </span>
                        <span className="mt-0.5 block font-mono text-[10px] text-neutral-400">{campaign.campaignCode}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={campaign.status} />
                      {campaign.lastError ? (
                        <p className="mt-1 max-w-[180px] truncate text-[10px] text-rose-600" title={campaign.lastError}>
                          {campaign.lastError}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-semibold tabular-nums text-neutral-950">{campaign.recipientCount}</span>
                      <span className="block text-[10px] text-neutral-500">
                        {campaign.selectedCategories?.length ? campaign.selectedCategories.join(', ') : 'No audience'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[11px] font-medium text-neutral-500 tabular-nums">{formatDate(campaign.createdAt)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(campaign)}
                          title="View campaign"
                          className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                        >
                          <Eye size={14} />
                        </button>
                        {campaign.status === 'draft' ? (
                          <button
                            type="button"
                            onClick={() => openBuilder(campaign)}
                            title="Edit draft"
                            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                          >
                            <Pencil size={14} />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleDuplicate(campaign)}
                          title="Duplicate campaign"
                          className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(campaign)}
                          title="Delete campaign"
                          className="rounded-lg p-1.5 text-neutral-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {total > pageSize && (
          <div className="flex items-center justify-between gap-3 border-t border-neutral-200/80 px-4 py-3">
            <p className="text-[11px] font-medium text-neutral-500 tabular-nums">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {stats?.recentSent && stats.recentSent.length > 0 && (
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="mb-3 flex items-center gap-2">
            <CheckCircle2 size={15} className="text-emerald-600" />
            <h2 className="font-heading text-sm font-semibold text-neutral-950">Recently Sent</h2>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            {stats.recentSent.map((campaign) => (
              <button
                key={campaign.id}
                type="button"
                onClick={() => openDetail(campaign)}
                className="rounded-lg border border-neutral-200/80 bg-neutral-50/50 p-3 text-left transition hover:border-neutral-300 hover:bg-white cursor-pointer"
              >
                <p className="truncate text-xs font-semibold text-neutral-950">{campaign.campaignName}</p>
                <p className="mb-1.5 mt-0.5 text-[11px] text-neutral-500 tabular-nums">{campaign.recipientCount} recipients</p>
                <StatusBadge status={campaign.status} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

