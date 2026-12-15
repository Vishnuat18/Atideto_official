import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Play, RefreshCw } from 'lucide-react';
import { useAdminErp } from '../AdminErpContext';
import { ErpPageHeader, ErpStatTile } from '../ErpSharedUi';

const OVERVIEW_PRESETS = [
  { label: 'Students', table: 'students' },
  { label: 'Staff', table: 'staff' },
  { label: 'Clients', table: 'clients' },
  { label: 'Registrations', table: 'registrations' },
  { label: 'Payments Ledger', table: 'payments' },
  { label: 'Company Expenses', table: 'company_expenses' },
  { label: 'QR Campaigns', table: 'qr_campaigns' },
];

export function DatabaseTab() {
  const {
    dbStatus,
    sqlResult,
    sqlLoading,
    handleLoadTableOverview,
    refreshDbStatus,
  } = useAdminErp();

  const [selectedTable, setSelectedTable] = useState('students');
  const didInitRef = useRef(false);

  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    void refreshDbStatus();
    void handleLoadTableOverview('students');
  }, [handleLoadTableOverview, refreshDbStatus]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ErpPageHeader
        title="Database Console"
        point="MySQL telemetry & scoped read-only table inspector"
        actions={
          <button
            type="button"
            onClick={() => {
              void refreshDbStatus();
              void handleLoadTableOverview(selectedTable);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ErpStatTile
          label="Connection"
          value={dbStatus?.connected ? 'Connected' : 'Offline'}
          tone={dbStatus?.connected ? 'emerald' : 'amber'}
        />
        <ErpStatTile label="Schema" value={dbStatus?.database || 'atideto'} />
        <ErpStatTile
          label="Tables"
          value={dbStatus?.tablesCount ?? dbStatus?.tables?.length ?? '—'}
        />
        <ErpStatTile
          label="Mode"
          value={dbStatus?.host || (dbStatus?.live ? 'Live Pool' : 'Cloud Fallback')}
        />
      </div>

      <div className="space-y-3 rounded-xl border border-neutral-200/80 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {OVERVIEW_PRESETS.map((preset) => (
              <button
                key={preset.table}
                type="button"
                onClick={() => {
                  setSelectedTable(preset.table);
                  void handleLoadTableOverview(preset.table);
                }}
                className={`h-7 rounded-md border px-2.5 text-xs font-medium transition cursor-pointer ${
                  selectedTable === preset.table
                    ? 'border-neutral-950 bg-neutral-950 text-white'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-950 hover:text-neutral-950'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={sqlLoading}
            onClick={() => handleLoadTableOverview(selectedTable)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            <Play size={12} />
            <span>{sqlLoading ? 'Loading...' : 'Inspect Table'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between text-xs text-neutral-500">
          <span>
            {sqlResult?.success
              ? `${sqlResult.rowCount ?? sqlResult.rows?.length ?? 0} rows from \`${selectedTable}\``
              : sqlResult?.error || 'Select a table above to inspect MySQL state safely'}
          </span>
          <span className="font-mono text-[11px] text-emerald-700">
            Arbitrary write SQL disabled (Phase 1 Security Policy)
          </span>
        </div>
      </div>

      {sqlResult?.rows && sqlResult.rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
          <div className="max-h-[420px] overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-100 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  {Object.keys(sqlResult.rows[0]).map((col) => (
                    <th key={col} className="whitespace-nowrap py-2.5 px-3">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {sqlResult.rows.map((row: any, rIdx: number) => (
                  <tr key={rIdx} className="hover:bg-neutral-50/70">
                    {Object.keys(sqlResult.rows![0]).map((col) => (
                      <td key={col} className="whitespace-nowrap py-2 px-3 font-mono text-[11px] text-neutral-800">
                        {row[col] === null || row[col] === undefined ? 'NULL' : String(row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function SettingsTab() {
  const navigate = useNavigate();
  const { students, handleSaveAllErpContents, isSavingAll } = useAdminErp();

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <ErpPageHeader title="Settings" point="Authentication & backup policies" />

      <div className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200/80 bg-white text-xs">
        <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-neutral-950">
                Google Authenticator (2FA)
              </span>
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                Enforced
              </span>
            </div>
            <p className="mt-0.5 text-neutral-500">
              RFC 6238 TOTP &amp; recovery codes for administrator sign-ins
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            <span>Configure</span>
            <ExternalLink size={12} />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 p-4">
          <div>
            <div className="font-semibold text-neutral-900">Registration Auth Gate</div>
            <div className="text-neutral-500">Enforce sign-in before course enrollment</div>
          </div>
          <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
            Active
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 p-4">
          <div>
            <div className="font-semibold text-neutral-900">Cohort Registry</div>
            <div className="text-neutral-500 tabular-nums">{students.length} enrolled candidates</div>
          </div>
          <button
            type="button"
            disabled={isSavingAll}
            onClick={handleSaveAllErpContents}
            className="h-8 rounded-lg border border-neutral-200 bg-white px-3 font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
          >
            {isSavingAll ? 'Backing up...' : 'Snapshot Backup'}
          </button>
        </div>
      </div>
    </div>
  );
}
