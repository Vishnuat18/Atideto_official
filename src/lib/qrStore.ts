// QR Campaign & Submission Store
// Backed by Firebase Realtime Database (same tree as the rest of the ERP) with
// an offline localStorage mirror so the admin and public form keep working
// when the network is briefly unavailable.

import { getAuthHeaders, hasAuthToken } from './authToken';
import { broadcastFinanceMutation } from './financeApi';

const RTDB_BASE = ((import.meta.env?.VITE_FIREBASE_DATABASE_URL as string)
  || 'https://nitha-8f9f4-default-rtdb.firebaseio.com').replace(/\/+$/, '') + '/erp_live';

const API_BASE = ((import.meta.env?.VITE_API_BASE_URL as string) || (import.meta.env?.VITE_API_URL as string) || '/api').replace(/\/+$/, '');

const CAMPAIGNS_KEY = 'atideto_qr_campaigns';
const SUBMISSIONS_PREFIX = 'atideto_qr_submissions_';

export interface QrCampaign {
  id: string;
  collegeName: string;
  label?: string;
  amount?: number;
  startDate?: string;
  endDate?: string;
  duration?: string;
  createdAt: string;
  createdBy?: string;
  submissionCount: number;
  active: boolean;
}

export interface QrSubmission {
  id: string;
  qrId: string;
  fullName: string;
  gender: string;
  email: string;
  countryCode: string;
  phone: string;
  collegeName: string;
  degree: string;
  department: string;
  registerNo: string;
  academicBatch: string;
  domain: string;
  mode: string;
  startDate: string;
  endDate: string;
  duration: string;
  attendancePct: number;
  amount?: number;
  submittedAt: string;
  studentId?: string;
  imported?: boolean;
  offerNo?: string;
  offerLetterSent?: boolean;
  offerLetterSentAt?: string;
}

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const writeJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be full or blocked — cloud remains the source of truth */
  }
};

async function cloudGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${RTDB_BASE}${path}.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T | null;
  } catch {
    return null;
  }
}

async function cloudPut(path: string, value: unknown): Promise<boolean> {
  try {
    const res = await fetch(`${RTDB_BASE}${path}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value)
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function cloudDelete(path: string): Promise<boolean> {
  try {
    const res = await fetch(`${RTDB_BASE}${path}.json`, { method: 'DELETE' });
    return res.ok;
  } catch {
    return false;
  }
}

const asList = <T,>(data: unknown): T[] => {
  if (!data) return [];
  if (Array.isArray(data)) return data.filter(Boolean) as T[];
  if (typeof data === 'object') return Object.values(data as Record<string, T>).filter(Boolean);
  return [];
};

const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function generateQrId(collegeName?: string): string {
  const slug = String(collegeName || 'campaign')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'campaign';
  return `${slug}-${newId('q').replace(/^q-/, '')}`;
}

export function getQrFormUrl(qrId: string): string {
  if (typeof window === 'undefined') return `/join/${qrId}`;
  return `${window.location.origin}/join/${qrId}`;
}

/* ------------------------------------------------------------------ */
/* Seed Campaigns & Submissions (Offline & Default Mirror)             */
/* ------------------------------------------------------------------ */

export const CSE_CAMPAIGN_ID = 'mahendra-college-of-engineer-mw2bjeet-822pw';

export const SEED_QR_CAMPAIGNS: QrCampaign[] = [
  {
    id: CSE_CAMPAIGN_ID,
    collegeName: 'Mahendra College of Engineering',
    label: "CSE Department Intern's",
    amount: 1000,
    startDate: '2026-09-28',
    endDate: '2026-10-28',
    duration: '30 Days',
    createdAt: '2026-09-28T09:00:00.000Z',
    submissionCount: 6,
    active: true
  }
];

export const SEED_CSE_SUBMISSIONS: QrSubmission[] = [
  {
    id: 'sub-621523104143',
    studentId: '621523104143',
    qrId: CSE_CAMPAIGN_ID,
    fullName: 'SARAVANAN M',
    gender: 'Male',
    email: 'saravananmanigandan8@gmail.com',
    countryCode: '+91',
    phone: '+91 8124852751',
    collegeName: 'Mahendra College of Engineering',
    degree: 'B.E',
    department: 'Computer Science and Engineering',
    registerNo: '621523104143',
    academicBatch: '2023 - 2027',
    domain: 'Full Stack Development (Python)',
    mode: 'Industrial Hybrid',
    startDate: '2026-09-28',
    endDate: '2026-10-28',
    duration: '30 Days',
    amount: 1000,
    attendancePct: 100,
    submittedAt: '2026-09-28T10:05:00.000Z',
    imported: false
  },
  {
    id: 'sub-621523104129',
    studentId: '621523104129',
    qrId: CSE_CAMPAIGN_ID,
    fullName: 'RITHICK S',
    gender: 'Male',
    email: 'rithickroshan2005s@gmail.com',
    countryCode: '+91',
    phone: '+91 7200691128',
    collegeName: 'Mahendra College of Engineering',
    degree: 'B.E',
    department: 'Computer Science and Engineering',
    registerNo: '621523104129',
    academicBatch: '2023 - 2027',
    domain: 'Full Stack Development (MERN Stack)',
    mode: 'Industrial Hybrid',
    startDate: '2026-09-28',
    endDate: '2026-10-28',
    duration: '30 Days',
    amount: 1000,
    attendancePct: 100,
    submittedAt: '2026-09-28T10:06:00.000Z',
    imported: false
  },
  {
    id: 'sub-621523104157',
    studentId: '621523104157',
    qrId: CSE_CAMPAIGN_ID,
    fullName: 'SRISANTH M',
    gender: 'Male',
    email: 'srisathabi@gmail.com',
    countryCode: '+91',
    phone: '+91 7339443932',
    collegeName: 'Mahendra College of Engineering',
    degree: 'B.E',
    department: 'Computer Science and Engineering',
    registerNo: '621523104157',
    academicBatch: '2023 - 2027',
    domain: 'Cyber Security',
    mode: 'Industrial Hybrid',
    startDate: '2026-09-28',
    endDate: '2026-10-28',
    duration: '30 Days',
    amount: 1000,
    attendancePct: 100,
    submittedAt: '2026-09-28T10:07:00.000Z',
    imported: false
  },
  {
    id: 'sub-621523104147',
    studentId: '621523104147',
    qrId: CSE_CAMPAIGN_ID,
    fullName: 'SIVA K',
    gender: 'Male',
    email: 'sivasiva90574@gmail.com',
    countryCode: '+91',
    phone: '+91 6380965886',
    collegeName: 'Mahendra College of Engineering',
    degree: 'B.E',
    department: 'Computer Science and Engineering',
    registerNo: '621523104147',
    academicBatch: '2023 - 2027',
    domain: 'Cyber Security',
    mode: 'Industrial Hybrid',
    startDate: '2026-09-28',
    endDate: '2026-10-28',
    duration: '30 Days',
    amount: 1000,
    attendancePct: 100,
    submittedAt: '2026-09-28T10:08:00.000Z',
    imported: false
  },
  {
    id: 'sub-621523104125',
    studentId: '621523104125',
    qrId: CSE_CAMPAIGN_ID,
    fullName: 'RAJESH D',
    gender: 'Male',
    email: 'drajesh20061@gmail.com',
    countryCode: '+91',
    phone: '+91 6379911479',
    collegeName: 'Mahendra College of Engineering',
    degree: 'B.E',
    department: 'Computer Science and Engineering',
    registerNo: '621523104125',
    academicBatch: '2023 - 2027',
    domain: 'Cyber Security',
    mode: 'Industrial Hybrid',
    startDate: '2026-09-28',
    endDate: '2026-10-28',
    duration: '30 Days',
    amount: 1000,
    attendancePct: 100,
    submittedAt: '2026-09-28T10:09:00.000Z',
    imported: false
  },
  {
    id: 'sub-621523104165',
    studentId: '621523104165',
    qrId: CSE_CAMPAIGN_ID,
    fullName: 'THAMARAI KANNAN S',
    gender: 'Male',
    email: 'kannanthamarai699@gmail.com',
    countryCode: '+91',
    phone: '+91 9500432154',
    collegeName: 'Mahendra College of Engineering',
    degree: 'B.E',
    department: 'Computer Science and Engineering',
    registerNo: '621523104165',
    academicBatch: '2023 - 2027',
    domain: 'Cyber Security',
    mode: 'Industrial Hybrid',
    startDate: '2026-09-28',
    endDate: '2026-10-28',
    duration: '30 Days',
    amount: 1000,
    attendancePct: 100,
    submittedAt: '2026-09-28T10:10:00.000Z',
    imported: false
  }
];

/* ------------------------------------------------------------------ */
/* Campaigns                                                           */
/* ------------------------------------------------------------------ */

export function listLocalCampaigns(): QrCampaign[] {
  const stored = readJson<QrCampaign[]>(CAMPAIGNS_KEY, []).filter(Boolean);
  const map = new Map<string, QrCampaign>();
  SEED_QR_CAMPAIGNS.forEach(c => map.set(c.id, c));
  stored.forEach(c => {
    if (c?.id) {
      map.set(c.id, {
        ...c,
        submissionCount: c.id === CSE_CAMPAIGN_ID ? Math.max(c.submissionCount || 0, 6) : c.submissionCount
      });
    }
  });
  return sortCampaigns([...map.values()]);
}

function writeLocalCampaigns(list: QrCampaign[]) {
  writeJson(CAMPAIGNS_KEY, list);
}

function upsertLocalCampaign(campaign: QrCampaign) {
  const list = listLocalCampaigns();
  const idx = list.findIndex(c => c.id === campaign.id);
  if (idx >= 0) list[idx] = { ...list[idx], ...campaign };
  else list.unshift(campaign);
  writeLocalCampaigns(list);
}

function sortCampaigns(list: QrCampaign[]): QrCampaign[] {
  return [...list].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export async function fetchQrCampaigns(): Promise<QrCampaign[]> {
  const local = listLocalCampaigns();
  const merged = new Map<string, QrCampaign>();
  SEED_QR_CAMPAIGNS.forEach(c => merged.set(c.id, c));
  local.forEach(c => { if (c?.id) merged.set(c.id, c); });

  const sqlPromise = hasAuthToken()
    ? fetch(`${API_BASE}/qr-campaigns`, { headers: getAuthHeaders() })
        .then(res => (res.ok ? res.json() : null))
        .catch(() => null)
    : Promise.resolve(null);

  const cloudCampaignsPromise = cloudGet<Record<string, QrCampaign>>('/qrCampaigns').catch(() => null);
  const cloudSubmissionsPromise = cloudGet<Record<string, Record<string, QrSubmission>>>('/qrSubmissions').catch(() => null);

  const [sqlData, cloudCampaignsRaw, cloudSubmissionsRaw] = await Promise.all([
    sqlPromise,
    cloudCampaignsPromise,
    cloudSubmissionsPromise
  ]);

  // 1. Hydrate remote Firebase RTDB campaigns first
  asList<QrCampaign>(cloudCampaignsRaw).forEach(c => {
    if (!c?.id) return;
    merged.set(c.id, {
      ...c,
      submissionCount: Number(c.submissionCount) || 0,
      active: c.active !== false
    });
  });

  // 2. Hydrate remote Firebase RTDB submissions and ensure orphan submission buckets have a campaign entry
  if (cloudSubmissionsRaw && typeof cloudSubmissionsRaw === 'object') {
    for (const [qId, rawBucket] of Object.entries(cloudSubmissionsRaw)) {
      const subs = asList<QrSubmission>(rawBucket).map(s => ({ ...s, qrId: qId }));
      if (subs.length === 0) continue;
      const existingLocals = listLocalSubmissions(qId);
      const subMap = new Map<string, QrSubmission>();
      existingLocals.forEach(s => { if (s?.id) subMap.set(s.id, s); });
      subs.forEach(s => { if (s?.id) subMap.set(s.id, { ...(subMap.get(s.id) || {}), ...s, qrId: qId }); });
      writeLocalSubmissions(qId, sortSubmissions([...subMap.values()]));

      const curCamp = merged.get(qId);
      if (curCamp) {
        merged.set(qId, {
          ...curCamp,
          submissionCount: Math.max(Number(curCamp.submissionCount) || 0, subMap.size)
        });
      } else {
        const sample = subs[0];
        merged.set(qId, {
          id: qId,
          collegeName: sample.collegeName || 'Imported QR Batch',
          label: sample.academicBatch || '',
          amount: sample.amount,
          startDate: sample.startDate || '',
          endDate: sample.endDate || '',
          duration: sample.duration || '',
          createdAt: sample.submittedAt || new Date().toISOString(),
          submissionCount: subMap.size,
          active: true
        });
      }
    }
  }

  // 3. Merge authoritative local/SQL campaign configs on top while retaining all remote campaigns
  if (sqlData?.success && Array.isArray(sqlData.campaigns)) {
    sqlData.campaigns.forEach((c: QrCampaign) => {
      if (!c?.id) return;
      const prev = merged.get(c.id);
      merged.set(c.id, {
        ...(prev || {}),
        ...c,
        submissionCount: Math.max(Number(c.submissionCount) || 0, Number(prev?.submissionCount) || 0),
        active: c.active !== false
      });
    });
    if (Array.isArray(sqlData.submissions)) {
      const byQr = new Map<string, QrSubmission[]>();
      for (const s of sqlData.submissions) {
        const bucket = byQr.get(s.qrId) || [];
        bucket.push(s);
        byQr.set(s.qrId, bucket);
      }
      byQr.forEach((subs, qId) => {
        const curMap = new Map<string, QrSubmission>();
        listLocalSubmissions(qId).forEach(s => { if (s?.id) curMap.set(s.id, s); });
        subs.forEach(s => { if (s?.id) curMap.set(s.id, { ...(curMap.get(s.id) || {}), ...s }); });
        writeLocalSubmissions(qId, sortSubmissions([...curMap.values()]));
      });
    }
  }

  const cseCamp = merged.get(CSE_CAMPAIGN_ID);
  if (cseCamp) {
    cseCamp.submissionCount = Math.max(cseCamp.submissionCount || 0, 6);
  }

  const list = sortCampaigns([...merged.values()]);
  writeLocalCampaigns(list);
  return list;
}

export async function getQrCampaign(qrId: string): Promise<QrCampaign | null> {
  // Always check MySQL public campaign config FIRST so active/closed status and authoritative fee are fresh
  try {
    const res = await fetch(`${API_BASE}/qr-campaigns/${encodeURIComponent(qrId)}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.success && data.campaign?.id) {
        upsertLocalCampaign({ ...data.campaign, submissionCount: Number(data.campaign.submissionCount) || 0 });
        return data.campaign;
      }
    }
  } catch {
    /* offline fallback below */
  }

  const cloud = await cloudGet<QrCampaign>(`/qrCampaigns/${qrId}`);
  if (cloud?.id) {
    upsertLocalCampaign({ ...cloud, submissionCount: Number(cloud.submissionCount) || 0 });
    return cloud;
  }

  const local = listLocalCampaigns().find(c => c.id === qrId);
  if (local) return local;
  const seed = SEED_QR_CAMPAIGNS.find(c => c.id === qrId);
  if (seed) return seed;
  return null;
}

export async function saveQrCampaign(campaign: QrCampaign): Promise<boolean> {
  upsertLocalCampaign(campaign);
  if (hasAuthToken()) {
    try {
      const res = await fetch(`${API_BASE}/qr-campaigns`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(campaign)
      });
      if (res.ok) {
        await cloudPut(`/qrCampaigns/${campaign.id}`, campaign).catch(() => false);
        return true;
      }
    } catch {
      /* fallback to cloudPut */
    }
  }
  return cloudPut(`/qrCampaigns/${campaign.id}`, campaign);
}

export async function toggleQrCampaignStatusApi(qrId: string, active: boolean): Promise<boolean> {
  const existing = listLocalCampaigns().find(c => c.id === qrId);
  if (existing) upsertLocalCampaign({ ...existing, active });
  if (hasAuthToken()) {
    try {
      const res = await fetch(`${API_BASE}/qr-campaigns/${encodeURIComponent(qrId)}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ active })
      });
      if (res.ok) {
        if (existing) await cloudPut(`/qrCampaigns/${qrId}`, { ...existing, active }).catch(() => false);
        return true;
      }
    } catch {
      /* fallback */
    }
  }
  return existing ? cloudPut(`/qrCampaigns/${qrId}`, { ...existing, active }) : false;
}

export async function importQrCampaignSubmissionsApi(
  qrId: string,
  submissionIds?: string[]
): Promise<{ success: boolean; importedCount?: number; preservedFinancialsCount?: number } | null> {
  if (!hasAuthToken()) return null;
  try {
    const res = await fetch(`${API_BASE}/qr-campaigns/${encodeURIComponent(qrId)}/import`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(submissionIds ? { submissionIds } : {})
    });
    if (res.ok) {
      const parsed = await res.json();
      broadcastFinanceMutation('qr_imported');
      return parsed;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export async function createQrCampaign(input: {
  collegeName: string;
  label?: string;
  amount?: number;
  startDate?: string;
  endDate?: string;
  duration?: string;
  createdBy?: string;
}): Promise<QrCampaign> {
  const amount = Number(input.amount);
  const campaign: QrCampaign = {
    id: generateQrId(input.collegeName),
    collegeName: input.collegeName.trim(),
    label: input.label?.trim() || '',
    amount: Number.isFinite(amount) && amount > 0 ? amount : undefined,
    startDate: input.startDate || '',
    endDate: input.endDate || '',
    duration: input.duration || '',
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy || '',
    submissionCount: 0,
    active: true
  };
  await saveQrCampaign(campaign);
  return campaign;
}

export async function deleteQrCampaign(qrId: string): Promise<void> {
  writeLocalCampaigns(listLocalCampaigns().filter(c => c.id !== qrId));
  try {
    localStorage.removeItem(`${SUBMISSIONS_PREFIX}${qrId}`);
  } catch {
    /* ignore */
  }
  await Promise.all([
    cloudDelete(`/qrCampaigns/${qrId}`),
    cloudDelete(`/qrSubmissions/${qrId}`)
  ]);
}

async function adjustCampaignCount(qrId: string, delta: number): Promise<void> {
  const campaign = await getQrCampaign(qrId);
  if (!campaign) return;
  const next: QrCampaign = {
    ...campaign,
    submissionCount: Math.max(0, (Number(campaign.submissionCount) || 0) + delta)
  };
  await saveQrCampaign(next);
}

/* ------------------------------------------------------------------ */
/* Submissions                                                         */
/* ------------------------------------------------------------------ */

export function listLocalSubmissions(qrId: string): QrSubmission[] {
  const stored = readJson<QrSubmission[]>(`${SUBMISSIONS_PREFIX}${qrId}`, []).filter(Boolean);
  if (qrId === CSE_CAMPAIGN_ID) {
    const map = new Map<string, QrSubmission>();
    SEED_CSE_SUBMISSIONS.forEach(s => map.set(s.id, s));
    stored.forEach(s => map.set(s.id, s));
    return sortSubmissions([...map.values()]);
  }
  return sortSubmissions(stored);
}

function writeLocalSubmissions(qrId: string, list: QrSubmission[]) {
  writeJson(`${SUBMISSIONS_PREFIX}${qrId}`, list);
}

function upsertLocalSubmission(submission: QrSubmission) {
  const list = listLocalSubmissions(submission.qrId);
  const idx = list.findIndex(s => s.id === submission.id);
  if (idx >= 0) list[idx] = { ...list[idx], ...submission };
  else list.unshift(submission);
  writeLocalSubmissions(submission.qrId, list);
}

export async function fetchQrSubmissions(qrId: string): Promise<QrSubmission[]> {
  const local = listLocalSubmissions(qrId);
  const cloud = await cloudGet<Record<string, QrSubmission>>(`/qrSubmissions/${qrId}`);
  const cloudList = asList<QrSubmission>(cloud);

  const merged = new Map<string, QrSubmission>();
  if (qrId === CSE_CAMPAIGN_ID) {
    SEED_CSE_SUBMISSIONS.forEach(s => merged.set(s.id, s));
  }
  local.forEach(s => { if (s?.id) merged.set(s.id, s); });
  cloudList.forEach(s => { if (s?.id) merged.set(s.id, { ...s, qrId }); });

  const list = sortSubmissions([...merged.values()]);
  writeLocalSubmissions(qrId, list);
  return list;
}

function sortSubmissions(list: QrSubmission[]): QrSubmission[] {
  return [...list].sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
}

export async function submitQrForm(
  input: Omit<QrSubmission, 'id' | 'submittedAt'> & { id?: string }
): Promise<QrSubmission> {
  const submission: QrSubmission = {
    ...input,
    id: input.id || newId('sub'),
    submittedAt: new Date().toISOString()
  };

  upsertLocalSubmission(submission);
  await cloudPut(`/qrSubmissions/${submission.qrId}/${submission.id}`, submission);
  // Keep the local counter in sync even when the cloud write is temporarily
  // offline — the submissions list remains the source of truth in the admin.
  await adjustCampaignCount(submission.qrId, 1);
  return submission;
}

export async function updateQrSubmission(submission: QrSubmission): Promise<boolean> {
  upsertLocalSubmission(submission);
  return cloudPut(`/qrSubmissions/${submission.qrId}/${submission.id}`, submission);
}

export async function markQrSubmissionImported(
  submission: QrSubmission,
  studentId: string
): Promise<void> {
  const next: QrSubmission = { ...submission, studentId, imported: true };
  upsertLocalSubmission(next);
  await cloudPut(`/qrSubmissions/${submission.qrId}/${submission.id}`, next);
}

export async function markQrSubmissionOfferSent(
  submission: QrSubmission,
  offerNo: string
): Promise<QrSubmission> {
  const next: QrSubmission = {
    ...submission,
    offerNo: offerNo || submission.offerNo,
    offerLetterSent: true,
    offerLetterSentAt: new Date().toISOString()
  };
  upsertLocalSubmission(next);
  await cloudPut(`/qrSubmissions/${submission.qrId}/${submission.id}`, next);
  return next;
}

export async function deleteQrSubmission(submission: QrSubmission): Promise<void> {
  const list = listLocalSubmissions(submission.qrId).filter(s => s.id !== submission.id);
  writeLocalSubmissions(submission.qrId, list);
  await cloudDelete(`/qrSubmissions/${submission.qrId}/${submission.id}`);
  await adjustCampaignCount(submission.qrId, -1);
}
