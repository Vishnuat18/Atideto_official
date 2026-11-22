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
  Server,
  Sparkles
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
  icon,
  tone
}: {
  label: string;
  value: number | string;
  hint: string;
  icon: React.ReactNode;
  tone: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#64748B]">{label}</p>
          <p className="mt-2 text-2xl font-black tracking-tight text-[#0F172A]">{value}</p>
          <p className="mt-1 text-[11px] font-medium text-[#94A3B8]">{hint}</p>
        </div>
        <div className={`p-2.5 rounded-xl ${tone}`}>{icon}</div>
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
    <div className="space-y-5 max-w-7xl mx-auto animate-in fade-in duration-200">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#0066FF]">
            <Sparkles size={14} />
            Events
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight mt-1">Email Campaigns</h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1.5 font-medium">
            Build branded HTML emails, select recipients from MySQL, and track every send.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-bold ${
              providerConfigured === true
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : providerConfigured === false
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
            }`}
            title={providerLabel}
          >
            <Server size={14} />
            {providerConfigured === true ? 'SMTP Connected' : providerConfigured === false ? 'SMTP Not Configured' : 'Checking SMTP'}
            {providerLabel ? <span className="hidden xl:inline text-[10px] opacity-70">{providerLabel}</span> : null}
          </div>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[11px] font-bold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => openBuilder(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0052FF] text-white text-xs font-extrabold hover:bg-[#0043D6] shadow-sm"
          >
            <Plus size={16} />
            Create Campaign
          </button>
        </div>
      </div>

      {providerConfigured === false && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          <AlertCircle size={17} className="shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Email sending is not configured.</p>
            <p className="mt-0.5 text-amber-700">
              Add <code className="font-mono bg-amber-100 px-1 rounded">SMTP_USER</code> and{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">SMTP_PASS</code> to the server environment. Drafts and previews still work.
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

      <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
        <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Inbox size={17} className="text-[#0066FF]" />
            <h2 className="text-sm font-extrabold text-[#0F172A]">Campaign History</h2>
            <span className="px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[10px] font-bold text-[#64748B]">{total}</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search campaigns..."
                className="w-full sm:w-56 rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/10"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#475569] outline-none focus:border-[#0066FF]"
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
          <div className="p-12 text-center text-xs font-medium text-[#64748B]">
            <RefreshCw size={18} className="animate-spin mx-auto mb-3 text-[#0066FF]" />
            Loading campaigns...
          </div>
        ) : campaigns.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#0052FF] flex items-center justify-center mx-auto">
              <Mail size={22} />
            </div>
            <p className="mt-3 text-sm font-extrabold text-[#0F172A]">No campaigns yet</p>
            <p className="mt-1 text-xs text-[#64748B]">Create your first branded email campaign for students or your team.</p>
            <button
              type="button"
              onClick={() => openBuilder(null)}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0052FF] text-white text-xs font-extrabold hover:bg-[#0043D6]"
            >
              <Plus size={15} /> Create Campaign
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[10px] uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-3 font-extrabold">Campaign</th>
                  <th className="px-4 py-3 font-extrabold">Status</th>
                  <th className="px-4 py-3 font-extrabold">Recipients</th>
                  <th className="px-4 py-3 font-extrabold">Created</th>
                  <th className="px-4 py-3 font-extrabold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {campaigns.map((campaign) => (
                  <tr key={campaign.id} className="hover:bg-[#F8FAFC]/70 transition-colors">
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => openDetail(campaign)}
                        className="text-left group"
                      >
                        <span className="block font-extrabold text-[#0F172A] group-hover:text-[#0052FF] transition-colors">
                          {campaign.campaignName}
                        </span>
                        <span className="block text-[11px] text-[#64748B] mt-0.5 max-w-[360px] truncate">
                          {campaign.subject || 'No subject'}
                        </span>
                        <span className="block text-[10px] font-mono text-[#94A3B8] mt-0.5">{campaign.campaignCode}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={campaign.status} />
                      {campaign.lastError ? (
                        <p className="mt-1 text-[10px] text-red-600 max-w-[180px] truncate" title={campaign.lastError}>
                          {campaign.lastError}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-black text-[#0F172A]">{campaign.recipientCount}</span>
                      <span className="block text-[10px] text-[#94A3B8]">
                        {campaign.selectedCategories?.length ? campaign.selectedCategories.join(', ') : 'audience not selected'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[11px] font-medium text-[#64748B]">{formatDate(campaign.createdAt)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(campaign)}
                          title="View campaign"
                          className="p-2 rounded-lg text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#0052FF]"
                        >
                          <Eye size={15} />
                        </button>
                        {campaign.status === 'draft' ? (
                          <button
                            type="button"
                            onClick={() => openBuilder(campaign)}
                            title="Edit draft"
                            className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                          >
                            <Pencil size={15} />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleDuplicate(campaign)}
                          title="Duplicate campaign"
                          className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                        >
                          <Copy size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(campaign)}
                          title="Delete campaign"
                          className="p-2 rounded-lg text-[#64748B] hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={15} />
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
          <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] px-4 py-3">
            <p className="text-[11px] font-medium text-[#64748B]">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className="p-2 rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40 hover:bg-[#F8FAFC]"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                className="p-2 rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40 hover:bg-[#F8FAFC]"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {stats?.recentSent && stats.recentSent.length > 0 && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle2 size={16} className="text-emerald-600" />
            <h2 className="text-sm font-extrabold text-[#0F172A]">Recently Sent</h2>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-2">
            {stats.recentSent.map((campaign) => (
              <button
                key={campaign.id}
                type="button"
                onClick={() => openDetail(campaign)}
                className="text-left rounded-xl border border-[#F1F5F9] bg-[#F8FAFC]/60 p-3 hover:border-[#BFDBFE] hover:bg-[#EFF6FF] transition"
              >
                <p className="text-[11px] font-extrabold text-[#0F172A] truncate">{campaign.campaignName}</p>
                <p className="text-[10px] text-[#64748B] mt-0.5">{campaign.recipientCount} recipients</p>
                <StatusBadge status={campaign.status} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

