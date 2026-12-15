import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Search,
  Filter,
  X,
  Plus,
  Download,
  ChevronDown,
  ExternalLink,
  Trash2,
  Edit2,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Building2,
} from 'lucide-react';
import type { RevenueRecord } from '@/lib/financeTypes';
import { formatCurrency, DATE_PRESETS } from '@/lib/financeCalculations';
import { REVENUE_SOURCES, REVENUE_STATUS_OPTIONS } from '@/lib/financeTypes';
import { generateRevenueReport, downloadBlob } from '@/lib/financeReports';
import {
  recordServiceRevenueApi,
  recordStudentPaymentApi,
  reversePaymentApi,
} from '@/lib/financeApi';
import { hasAuthToken } from '@/lib/authToken';
import { toast } from 'sonner';

interface RevenueTabProps {
  revenueList: RevenueRecord[];
  setRevenueList: React.Dispatch<React.SetStateAction<RevenueRecord[]>>;
  period: { start: string; end: string; label: string };
  students: any[];
  crmClients: any[];
  currentUserEmail: string;
  initialViewMode?: 'all' | 'client-payments';
  onViewModeChange?: (mode: 'all' | 'client-payments') => void;
}

export function RevenueTab({
  revenueList,
  setRevenueList,
  period,
  students,
  crmClients,
  currentUserEmail,
  initialViewMode = 'all',
  onViewModeChange,
}: RevenueTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'all' | 'client-payments'>(initialViewMode);
  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [editingRevenue, setEditingRevenue] = useState<RevenueRecord | null>(null);
  const [formData, setFormData] = useState({
    id: `REV-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
    date: new Date().toISOString().split('T')[0],
    source: 'internship' as 'internship' | 'service',
    referenceId: '',
    payer: '',
    amount: '',
    method: 'Wire Transfer',
    status: 'confirmed' as 'confirmed' | 'pending' | 'failed' | 'refunded',
    txnRef: '',
    notes: '',
  });

  // Sync local viewMode when parent prop updates (e.g. sidebar shortcut click)
  useEffect(() => {
    setViewMode(initialViewMode);
    if (initialViewMode === 'client-payments') {
      setSourceFilter('service');
    }
  }, [initialViewMode]);

  // Sync view mode with parent
  useEffect(() => {
    if (onViewModeChange) {
      onViewModeChange(viewMode);
    }
  }, [viewMode, onViewModeChange]);

  // Sync CRM client payments to revenue records only in offline demo mode (never fabricate SQL revenue)
  const syncClientPayments = useCallback(() => {
    if (hasAuthToken() || revenueList.length > 0) return 0;
    const now = Date.now();
    const newRevenue: RevenueRecord[] = [];

    crmClients.forEach(client => {
      const received = client.receivedAmount || 0;
      if (received > 0) {
        newRevenue.push({
          id: `REV-CLT-${client.id}`,
          date: client.paymentDate || '',
          source: 'service',
          referenceId: client.id,
          payer: client.name,
          amount: received,
          method: 'Client Payment',
          status: 'confirmed',
          txnRef: `CLT-${client.id}`,
          notes: `Client payment: ${client.project || ''}`,
          createdBy: currentUserEmail,
          createdAt: now,
        });
      }
    });

    if (newRevenue.length > 0) {
      setRevenueList(prev => [...newRevenue, ...prev]);
    }
    return newRevenue.length;
  }, [crmClients, revenueList.length, setRevenueList, currentUserEmail]);

  // Auto-sync on mount and when crmClients change
  useEffect(() => {
    syncClientPayments();
  }, [syncClientPayments]);

  const filteredRevenue = useMemo(() => {
    let result = revenueList.filter(r => {
      const matchesSearch = !searchQuery || 
        r.payer.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.txnRef?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesSource = sourceFilter === 'all' || r.source === sourceFilter;
      const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
      
      return matchesSearch && matchesSource && matchesStatus;
    });

    // Client payments view: show service revenue with client context
    if (viewMode === 'client-payments') {
      result = result.filter(r => r.source === 'service');
    }

    return result;
  }, [revenueList, searchQuery, sourceFilter, statusFilter, viewMode]);

  const revenueTotals = useMemo(() => {
    const confirmed = filteredRevenue.filter(r => r.status === 'confirmed');
    return {
      total: confirmed.reduce((sum, r) => sum + r.amount, 0),
      count: confirmed.length,
      internship: confirmed.filter(r => r.source === 'internship').reduce((sum, r) => sum + r.amount, 0),
      service: confirmed.filter(r => r.source === 'service').reduce((sum, r) => sum + r.amount, 0),
    };
  }, [filteredRevenue]);

  const internshipOptions = useMemo(() => [
    { value: '', label: 'Select Student / Batch' },
    ...students.map(s => ({
      value: s.id,
      label: `${s.name} (${s.id}) - ${s.domain || 'Internship'} - ${s.feePaid || '₹0'}`,
    })),
  ], [students]);

  const clientOptions = useMemo(() => [
    { value: '', label: 'Select Client / Project' },
    ...crmClients.map(c => ({
      value: c.id,
      label: `${c.name} - ${c.project} - Quoted: ₹${c.quotationAmount?.toLocaleString() || '0'} / Received: ₹${c.receivedAmount?.toLocaleString() || '0'}`,
    })),
  ], [crmClients]);

  const handleOpenAdd = () => {
    const isClientView = viewMode === 'client-payments';
    setFormData({
      id: `REV-${new Date().getFullYear()}-${String(revenueList.length + 1).padStart(4, '0')}`,
      date: new Date().toISOString().split('T')[0],
      source: isClientView ? 'service' : 'internship',
      referenceId: '',
      payer: '',
      amount: '',
      method: isClientView ? 'Client Payment' : 'Wire Transfer',
      status: 'confirmed',
      txnRef: '',
      notes: '',
    });
    setEditingRevenue(null);
    setShowAddDrawer(true);
  };

  const handleEdit = (rev: RevenueRecord) => {
    setFormData({
      id: rev.id,
      date: rev.date,
      source: rev.source,
      referenceId: rev.referenceId || '',
      payer: rev.payer,
      amount: rev.amount.toString(),
      method: rev.method,
      status: rev.status,
      txnRef: rev.txnRef || '',
      notes: rev.notes || '',
    });
    setEditingRevenue(rev);
    setShowAddDrawer(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(formData.amount) || 0;

    if (amount <= 0) {
      toast.error('Amount must be greater than zero');
      return;
    }
    if (!formData.payer.trim()) {
      toast.error('Payer name is required');
      return;
    }

    try {
      if (formData.source === 'internship') {
        if (!formData.referenceId) {
          toast.error('Please select the student for internship fee payments.');
          return;
        }
        const res = await recordStudentPaymentApi({
          studentId: formData.referenceId,
          amountInr: amount,
          method: formData.method,
          paymentDate: formData.date,
          referenceNo: formData.txnRef,
          notes: formData.notes,
        });
        const created: RevenueRecord = {
          id: res.transaction.txnId,
          date: res.transaction.paymentDate,
          source: 'internship',
          referenceId: res.transaction.studentId || formData.referenceId,
          payer: res.transaction.payerName || formData.payer,
          amount: res.transaction.amountInr,
          method: res.transaction.method,
          status: 'confirmed',
          txnRef: res.transaction.referenceNo,
          notes: res.transaction.notes,
          createdBy: currentUserEmail,
          createdAt: Date.now(),
        };
        setRevenueList(prev => [created, ...prev.filter(item => item.id !== created.id)]);
        window.dispatchEvent(new Event('atideto_payment_update'));
        toast.success(`Student payment ${created.id} recorded cleanly!`);
      } else {
        const res = await recordServiceRevenueApi({
          sourceType: 'client_service',
          clientId: formData.referenceId || undefined,
          payerName: formData.payer.trim(),
          amountInr: amount,
          method: formData.method,
          status: formData.status === 'pending' ? 'pending' : 'confirmed',
          paymentDate: formData.date,
          referenceNo: formData.txnRef,
          notes: formData.notes,
        });
        const created: RevenueRecord = {
          id: res.transaction.txnId,
          date: res.transaction.paymentDate,
          source: 'service',
          referenceId: res.transaction.clientId || undefined,
          payer: res.transaction.payerName,
          amount: res.transaction.amountInr,
          method: res.transaction.method,
          status: res.transaction.status === 'pending' ? 'pending' : 'confirmed',
          txnRef: res.transaction.referenceNo,
          notes: res.transaction.notes,
          createdBy: currentUserEmail,
          createdAt: Date.now(),
        };
        setRevenueList(prev => [created, ...prev.filter(item => item.id !== created.id)]);
        toast.success(`Service revenue ${created.id} persisted cleanly!`);
      }
      setShowAddDrawer(false);
      setEditingRevenue(null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record revenue entry.');
    }
  };

  const handleDelete = (id: string) => {
    toast.info('Financial ledger entries are immutable. Use Refund / Reversal status action instead.');
  };

  const handleStatusChange = async (id: string, newStatus: RevenueRecord['status']) => {
    if (newStatus === 'refunded') {
      const reason = prompt('Enter reason for payment reversal / refund:');
      if (!reason || reason.trim().length < 3) {
        toast.error('A reversal reason (min 3 characters) is required.');
        return;
      }
      try {
        await reversePaymentApi(id, { reason: reason.trim() });
        setRevenueList(prev => prev.map(r => (r.id === id ? { ...r, status: 'refunded' } : r)));
        window.dispatchEvent(new Event('atideto_payment_update'));
        toast.success('Transaction reversed and student ledger recomputed.');
      } catch (err: any) {
        toast.error(err?.message || 'Could not reverse transaction.');
      }
      return;
    }
    setRevenueList(prev => prev.map(r => r.id === id ? { ...r, status: newStatus } : r));
    toast.success(`Status updated to ${newStatus}`);
  };

  const handleExport = async () => {
    try {
      const { pdfBlob, csvBlob } = await generateRevenueReport(revenueList, {
        source: sourceFilter === 'all' ? undefined : sourceFilter,
        status: statusFilter === 'all' ? undefined : statusFilter,
        start: period.start,
        end: period.end,
      });
      downloadBlob(pdfBlob, `revenue-report-${period.start}-to-${period.end}.pdf`);
      downloadBlob(csvBlob, `revenue-report-${period.start}-to-${period.end}.csv`);
      toast.success('Revenue report downloaded');
    } catch (err) {
      console.error('Export error:', err);
      toast.error('Failed to generate report');
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-xl border border-neutral-200/80 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={14} />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search revenue..."
              className="h-9 w-full rounded-lg border border-neutral-200 bg-white pl-9 pr-7 text-xs font-medium text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-neutral-400 hover:text-neutral-700">
                <X size={12} />
              </button>
            )}
          </div>

          <select
            value={sourceFilter}
            onChange={e => setSourceFilter(e.target.value)}
            className="h-9 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-800 focus:border-neutral-950 focus:outline-none cursor-pointer"
          >
            <option value="all">All Sources</option>
            {REVENUE_SOURCES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-800 focus:border-neutral-950 focus:outline-none cursor-pointer"
          >
            <option value="all">All Statuses</option>
            {REVENUE_STATUS_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>

          {(searchQuery || sourceFilter !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => { setSearchQuery(''); setSourceFilter('all'); setStatusFilter('all'); }}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-neutral-200 px-3 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 cursor-pointer"
            >
              <RefreshCw size={12} />
              <span>Reset</span>
            </button>
          )}

          <div className="inline-flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 ml-auto">
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`h-8 rounded-md px-3 text-xs transition cursor-pointer ${
                viewMode === 'all'
                  ? 'bg-white font-medium text-neutral-950 shadow-2xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              All Revenue
            </button>
            <button
              type="button"
              onClick={() => { setViewMode('client-payments'); setSourceFilter('service'); }}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs transition cursor-pointer ${
                viewMode === 'client-payments'
                  ? 'bg-white font-medium text-neutral-950 shadow-2xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              <Building2 size={12} />
              <span>Client Payments</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-neutral-100 pt-2.5 text-xs text-neutral-500 tabular-nums">
          <span>Showing <strong className="font-medium text-neutral-900">{filteredRevenue.length}</strong> of {revenueList.length} · Confirmed <strong className="font-medium text-neutral-900">{formatCurrency(revenueTotals.total)}</strong></span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Total Confirmed</span>
          <div className="mt-1.5 font-heading text-2xl font-semibold tabular-nums text-neutral-950">{formatCurrency(revenueTotals.total)}</div>
          <p className="mt-1 text-xs text-neutral-500 tabular-nums">{revenueTotals.count} entries</p>
        </div>
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Internship Revenue</span>
          <div className="mt-1.5 font-heading text-2xl font-semibold tabular-nums text-emerald-700">{formatCurrency(revenueTotals.internship)}</div>
        </div>
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Service Revenue</span>
          <div className="mt-1.5 font-heading text-2xl font-semibold tabular-nums text-sky-700">{formatCurrency(revenueTotals.service)}</div>
        </div>
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Pending / Failed</span>
          <div className="mt-1.5 font-heading text-2xl font-semibold tabular-nums text-amber-700">
            {formatCurrency(filteredRevenue.filter(r => r.status === 'pending' || r.status === 'failed').reduce((s, r) => s + r.amount, 0))}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-200/80 bg-neutral-50/70 text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Payer</th>
                {viewMode === 'client-payments' ? (
                  <>
                    <th className="py-3 px-4">Project</th>
                    <th className="py-3 px-4">Quoted</th>
                    <th className="py-3 px-4">Received</th>
                    <th className="py-3 px-4">Balance</th>
                  </>
                ) : (
                  <>
                    <th className="py-3 px-4">Reference</th>
                  </>
                )}
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Txn Ref</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredRevenue.length === 0 ? (
                <tr>
                  <td colSpan={viewMode === 'client-payments' ? 12 : 10} className="py-10 text-center text-[#64748B]">
                    <p className="font-bold text-sm text-[#0F172A]">No revenue records match your filters</p>
                  </td>
                </tr>
              ) : (
                filteredRevenue.map((rev, idx) => {
                  const client = crmClients.find(c => c.id === rev.referenceId);
                  return (
                    <tr key={idx} className="hover:bg-[#F8FAFC] transition">
                      <td className="py-3.5 px-4 font-mono text-slate-500">{rev.date}</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-800">{rev.id}</td>
                      <td className="py-3.5 px-4">
                        <span className={`border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] px-2 py-0.5 rounded text-[11.5px] font-bold tracking-wider uppercase inline-block`}>
                          {rev.source === 'internship' ? 'Internship' : 'Service'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#0F172A]">{rev.payer}</td>
                      {viewMode === 'client-payments' ? (
                        <>
                          <td className="py-3.5 px-4 text-slate-700">{client?.project || rev.referenceId || '-'}</td>
                          <td className="py-3.5 px-4 font-mono text-slate-600">{client?.quotationAmount ? formatCurrency(client.quotationAmount) : '-'}</td>
                          <td className="py-3.5 px-4 font-bold text-emerald-700">{client?.receivedAmount ? formatCurrency(client.receivedAmount) : formatCurrency(rev.amount)}</td>
                          <td className="py-3.5 px-4 font-bold text-red-700">
                            {client && client.quotationAmount && client.receivedAmount !== undefined
                              ? formatCurrency(Math.max(0, client.quotationAmount - client.receivedAmount))
                              : '-'}
                          </td>
                        </>
                      ) : (
                        <td className="py-3.5 px-4 text-slate-600">{rev.referenceId || '-'}</td>
                      )}
                      <td className="py-3.5 px-4 font-bold text-sm text-emerald-700">+{formatCurrency(rev.amount)}</td>
                      <td className="py-3.5 px-4 text-slate-600">{rev.method}</td>
                      <td className="py-3.5 px-4">
                        <select
                          value={rev.status}
                          onChange={e => handleStatusChange(rev.id, e.target.value as RevenueRecord['status'])}
                          className={`px-2 py-0.5 rounded text-[11.5px] font-bold border ${
                            REVENUE_STATUS_OPTIONS.find(o => o.value === rev.status)?.color
                          }`}
                        >
                          {REVENUE_STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{rev.txnRef || '-'}</td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleEdit(rev)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(rev.id)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 text-slate-500 hover:text-red-600 transition cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAddDrawer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 md:p-0">
          <div className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-300 flex flex-col">
            <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between bg-gradient-to-r from-slate-50 to-white">
              <h3 className="font-bold text-sm text-[#0F172A]">{editingRevenue ? 'Edit Revenue' : 'Add Revenue'}</h3>
              <button
                type="button"
                onClick={() => { setShowAddDrawer(false); setEditingRevenue(null); }}
                className="p-1.5 rounded-lg hover:bg-[#E2E8F0] text-slate-500 transition"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">Revenue ID *</label>
                  <input
                    type="text"
                    required
                    value={formData.id}
                    onChange={e => setFormData({ ...formData, id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] font-mono text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0066FF]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={e => setFormData({ ...formData, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0066FF]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">Source *</label>
                <select
                  value={formData.source}
                  onChange={e => setFormData({ ...formData, source: e.target.value as 'internship' | 'service', referenceId: '', payer: '' })}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0066FF]"
                >
                  <option value="internship">Internship Revenue</option>
                  <option value="service">Service Revenue</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">
                  {formData.source === 'internship' ? 'Student / Batch' : 'Client / Project'} *
                </label>
                <select
                  value={formData.referenceId}
                  onChange={e => {
                    const val = e.target.value;
                    const selected = formData.source === 'internship' 
                      ? students.find(s => s.id === val)
                      : crmClients.find(c => c.id === val);
                    const updates: typeof formData = { 
                      ...formData, 
                      referenceId: val,
                      payer: selected ? selected.name : '',
                    };
                    // Auto-fill for client selection
                    if (formData.source === 'service' && selected) {
                      updates.amount = selected.receivedAmount?.toString() || '';
                      updates.notes = `Client: ${selected.name} - Project: ${selected.project}`;
                    }
                    if (formData.source === 'internship' && selected) {
                      updates.amount = selected.feePaid?.replace(/[^0-9]/g, '') || '';
                      updates.notes = `Student: ${selected.name} - Batch: ${selected.id}`;
                    }
                    setFormData(updates);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0066FF]"
                >
                  <option value="">Select {formData.source === 'internship' ? 'Student/Batch' : 'Client/Project'}</option>
                  {formData.source === 'internship' ? internshipOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>) : clientOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">Payer *</label>
                  <input
                    type="text"
                    required
                    value={formData.payer}
                    onChange={e => setFormData({ ...formData, payer: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0066FF]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">Amount (INR) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={formData.amount}
                    onChange={e => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-bold text-emerald-600 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">Payment Method</label>
                  <select
                    value={formData.method}
                    onChange={e => setFormData({ ...formData, method: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0066FF]"
                  >
                    <option value="Wire Transfer">Wire Transfer</option>
                    <option value="Direct Bank">Direct Bank</option>
                    <option value="UPI / Razorpay">UPI / Razorpay</option>
                    <option value="Institutional NEFT">Institutional NEFT</option>
                    <option value="Corporate Cheque">Corporate Cheque</option>
                    <option value="Cash">Cash</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">Status</label>
                  <select
                    value={formData.status}
                    onChange={e => setFormData({ ...formData, status: e.target.value as RevenueRecord['status'] })}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0066FF]"
                  >
                    {REVENUE_STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">Transaction Reference</label>
                <input
                  type="text"
                  value={formData.txnRef}
                  onChange={e => setFormData({ ...formData, txnRef: e.target.value })}
                  placeholder="Optional: Bank ref, UPI ID, etc."
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0066FF]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12.5px] font-extrabold uppercase text-[#64748B]">Notes</label>
                <textarea
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-medium text-[#0F172A] focus:outline-none focus:border-[#0066FF] resize-none"
                />
              </div>

              <div className="pt-4 flex items-center gap-2 border-t border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => { setShowAddDrawer(false); setEditingRevenue(null); }}
                  className="flex-1 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#64748B] hover:bg-[#F1F5F9] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-2 py-2.5 rounded-xl bg-[#000000] hover:bg-[#0066FF] text-white font-bold text-xs transition cursor-pointer shadow-sm flex items-center justify-center gap-1.5"
                >
                  <Plus size={14} />
                  <span>{editingRevenue ? 'Update Revenue' : 'Record Revenue'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}