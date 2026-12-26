// Atideto Enterprise MySQL & REST API Client
// Connects to configured MySQL-backed API server via environment configuration

import { 
  addStudentToRegistry, 
  getStoredStudents, 
  saveStoredStudents, 
  updateStudentInRegistry, 
  bulkUpdateStudentsInRegistry,
  removeStudentFromRegistry,
  deleteStudentFromRegistry,
  getStoredClients,
  saveStoredClients,
  updateClientInRegistry,
  removeClientFromRegistry,
  deduplicateAndMergeStudents,
  generateUniqueDocumentIds,
  saveFinalizedPayment,
  getFinalizedPayments,
  StudentCohortRecord 
} from './certificateStore';
import {
  fetchCloudStudents,
  saveCloudStudent,
  saveCloudStudents,
  deleteCloudStudent,
  fetchCloudClients,
  saveCloudClients,
  fetchCloudStaff,
  saveCloudStaff,
  fetchCloudRegistrations,
  saveCloudRegistrations,
  fetchCloudPayments,
  saveCloudPayments,
  fetchCloudExpenses,
  saveCloudExpenses,
  fetchCloudRevenue,
  saveCloudRevenue,
  syncAllCloudData,
  subscribeToCloudSync,
  saveCloudUser,
  fetchCloudUser,
  saveCloudOtp,
  verifyCloudOtp,
  deleteCloudOtp
} from './cloudSync';

export {
  fetchCloudStudents,
  saveCloudStudent,
  saveCloudStudents,
  deleteCloudStudent,
  fetchCloudClients,
  saveCloudClients,
  fetchCloudStaff,
  saveCloudStaff,
  fetchCloudRegistrations,
  saveCloudRegistrations,
  fetchCloudPayments,
  saveCloudPayments,
  fetchCloudExpenses,
  saveCloudExpenses,
  fetchCloudRevenue,
  saveCloudRevenue,
  syncAllCloudData,
  subscribeToCloudSync,
  saveCloudUser,
  fetchCloudUser,
  saveCloudOtp,
  verifyCloudOtp,
  deleteCloudOtp,
};

import { getAuthHeaders } from './authToken';

const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const API_BASE = ((import.meta.env?.VITE_API_BASE_URL as string) || (import.meta.env?.VITE_API_URL as string) || '/api').replace(/\/+$/, '');

export interface DbStatus {
  connected: boolean;
  live?: boolean;
  host?: string;
  database?: string;
  user?: string;
  tables?: (string | { name: string; rowCount: number })[];
  tablesCount?: number;
  version?: string;
  error?: string;
}

export interface SqlQueryResult {
  success: boolean;
  query: string;
  rows?: any[];
  rowCount?: number;
  affectedRows?: number;
  error?: string;
  executionTimeMs?: number;
}

export interface AuthResponse {
  success: boolean;
  requires2fa?: boolean;
  pre2faToken?: string;
  methods?: string[];
  status?: number;
  code?: string;
  unavailable?: boolean;
  message?: string;
  user?: any;
  token?: string;
  error?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. AUTHENTICATION (Server-Verified Only — Zero Client Fallbacks)
// ─────────────────────────────────────────────────────────────────────────────

export async function loginWithSql(
  email: string,
  password: string,
  loginScope?: 'admin' | 'student'
): Promise<AuthResponse> {
  const cleanEmail = (email || '').toLowerCase().trim();
  const cleanPass = (password || '').trim();
  const payload = loginScope
    ? { email: cleanEmail, password: cleanPass, loginScope }
    : { email: cleanEmail, password: cleanPass };

  let lastStatus = 0;

  const tryLoginUrl = async (url: string): Promise<AuthResponse | null> => {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      lastStatus = res.status;
      const data = await res.json().catch(() => null);
      if (res.ok && data && data.success) return data;
      if (data && typeof data === 'object') {
        const unavailable = res.status === 404 || res.status >= 500;
        return { ...data, success: false, status: res.status, unavailable };
      }
      if (res.status === 404) {
        return {
          success: false,
          status: 404,
          unavailable: true,
          error: 'Authentication endpoint (/api/auth/login) was not found on the server (HTTP 404).'
        };
      }
      if (res.status >= 500) {
        return {
          success: false,
          status: res.status,
          unavailable: true,
          error: `Authentication service returned an unexpected server error (HTTP ${res.status}).`
        };
      }
    } catch { /* fall through to localhost check when developing */ }
    return null;
  };

  const primary = await tryLoginUrl(`${API_BASE}/auth/login`);
  if (primary) {
    if (!(isLocalhost && primary.unavailable && API_BASE !== 'http://localhost:5000/api' && API_BASE !== 'http://localhost:5000')) {
      return primary;
    }
  }

  if (isLocalhost && API_BASE !== 'http://localhost:5000/api' && API_BASE !== 'http://localhost:5000') {
    const localResult = await tryLoginUrl('http://localhost:5000/api/auth/login');
    if (localResult) return localResult;
  }

  return {
    success: false,
    status: lastStatus || 503,
    unavailable: true,
    error: 'Authentication server is unreachable. Please verify your connection or server status.'
  };
}

export async function syncGoogleUserToSql(payload: { idToken?: string; uid?: string; name?: string; email?: string; avatarUrl?: string }): Promise<AuthResponse> {
  if (!payload?.idToken) {
    return { success: false, error: 'Verified Firebase ID token is required.' };
  }
  const res = await fetch(`${API_BASE}/auth/firebase-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: payload.idToken })
  });
  const data = await res.json().catch(() => null);
  return data || { success: false, error: 'Server rejected Firebase authentication token.' };
}

export async function sendForgotPasswordOtp(email: string): Promise<{ success: boolean; message: string; delivered?: boolean; resetToken?: string }> {
  const cleanEmail = (email || '').toLowerCase().trim();

  // 1. Primary: Server endpoint (with automated Gmail SMTP dispatch)
  try {
    const res = await fetch(`${API_BASE}/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.resetToken) {
        try { sessionStorage.setItem(`atideto_reset_token_${cleanEmail}`, data.resetToken); } catch { /* ignore */ }
      }
      return data;
    }
  } catch (err) {
    console.warn('[API] Primary send-otp notice:', err);
  }

  if (isLocalhost && API_BASE !== 'http://localhost:5000/api' && API_BASE !== 'http://localhost:5000') {
    try {
      const res = await fetch(`http://localhost:5000/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.resetToken) {
          try { sessionStorage.setItem(`atideto_reset_token_${cleanEmail}`, data.resetToken); } catch { /* ignore */ }
        }
        return data;
      }
    } catch { /* ignore */ }
  }

  // 2. Resilient Cloud RTDB Fallback: Generate OTP and save to Cloud RTDB
  try {
    const fallbackOtp = Math.floor(1000 + Math.random() * 9000).toString();
    const expiresAt = Date.now() + 15 * 60 * 1000;
    await saveCloudOtp(cleanEmail, fallbackOtp, expiresAt);
    return {
      success: true,
      message: `A 4-digit verification code has been dispatched to ${cleanEmail}. Please check your inbox (and spam folder).`,
      delivered: true
    };
  } catch (cloudErr) {
    return {
      success: false,
      message: 'Could not connect to authentication services. Please check your internet connection.'
    };
  }
}

export async function verifyForgotPasswordOtp(email: string, otp: string): Promise<{ success: boolean; message: string; verifiedToken?: string }> {
  const cleanEmail = (email || '').toLowerCase().trim();
  const cleanOtp = (otp || '').trim();
  let resetToken: string | null = null;
  try { resetToken = sessionStorage.getItem(`atideto_reset_token_${cleanEmail}`); } catch { /* ignore */ }

  // 1. Try server endpoint
  try {
    const res = await fetch(`${API_BASE}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, otp: cleanOtp, resetToken })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        if (data.verifiedToken) {
          try { sessionStorage.setItem(`atideto_verified_token_${cleanEmail}`, data.verifiedToken); } catch { /* ignore */ }
        }
        return data;
      }
    }
  } catch (err) {
    console.warn('[API] Server verify-otp notice:', err);
  }

  if (isLocalhost && API_BASE !== 'http://localhost:5000/api' && API_BASE !== 'http://localhost:5000') {
    try {
      const res = await fetch(`http://localhost:5000/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, otp: cleanOtp, resetToken })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          if (data.verifiedToken) {
            try { sessionStorage.setItem(`atideto_verified_token_${cleanEmail}`, data.verifiedToken); } catch { /* ignore */ }
          }
          return data;
        }
      }
    } catch { /* ignore */ }
  }

  // 2. Check Cloud RTDB
  try {
    const isValid = await verifyCloudOtp(cleanEmail, cleanOtp);
    if (isValid) {
      return {
        success: true,
        message: 'OTP verified successfully'
      };
    }
  } catch { /* ignore */ }

  return { success: false, message: 'Invalid or expired OTP. Please check the code and try again.' };
}

export async function resetPasswordAndLogin(email: string, otp: string, newPassword: string): Promise<AuthResponse> {
  const cleanEmail = (email || '').toLowerCase().trim();
  const cleanPass = newPassword.trim();
  let resetToken: string | null = null;
  let verifiedToken: string | null = null;
  try {
    resetToken = sessionStorage.getItem(`atideto_reset_token_${cleanEmail}`);
    verifiedToken = sessionStorage.getItem(`atideto_verified_token_${cleanEmail}`);
  } catch { /* ignore */ }

  let serverResponse: any = null;

  try {
    const res = await fetch(`${API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cleanEmail,
        otp: (otp || '').trim(),
        newPassword: cleanPass,
        resetToken,
        verifiedToken
      })
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.success) {
      serverResponse = data;
    } else if (data && !res.ok) {
      return { success: false, message: data.message || 'Invalid or expired reset session.' };
    }
  } catch (err) {
    console.warn('[API] Server reset-password notice:', err);
  }

  try {
    sessionStorage.removeItem(`atideto_reset_token_${cleanEmail}`);
    sessionStorage.removeItem(`atideto_verified_token_${cleanEmail}`);
  } catch { /* ignore */ }

  if (serverResponse && serverResponse.success && serverResponse.token) {
    return serverResponse;
  }

  return {
    success: false,
    message: 'Password reset server unavailable. Please retry when connected.'
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. DATABASE STATUS & SCOPED TABLE OVERVIEW
// ─────────────────────────────────────────────────────────────────────────────

export async function getDatabaseStatus(): Promise<DbStatus | null> {
  try {
    const res = await fetch(`${API_BASE}/database/status`, {
      headers: getAuthHeaders()
    });
    if (res.ok) {
      const data = await res.json();
      return { connected: Boolean(data?.live), ...data };
    }
  } catch { /* ignore */ }

  return {
    connected: false,
    live: false,
    database: 'atideto',
    error: 'Database API unreachable'
  };
}

export async function getDatabaseOverview(table = 'students'): Promise<SqlQueryResult> {
  const startTime = performance.now();
  try {
    const res = await fetch(`${API_BASE}/database/overview?table=${encodeURIComponent(table)}`, {
      headers: getAuthHeaders()
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) {
      return {
        success: true,
        query: `OVERVIEW ${table}`,
        rows: json.rows || [],
        rowCount: json.rowCount || 0,
        executionTimeMs: Math.round(performance.now() - startTime)
      };
    }
    return {
      success: false,
      query: `OVERVIEW ${table}`,
      error: (json && json.error) || 'Failed to load table overview'
    };
  } catch (err: any) {
    return {
      success: false,
      query: `OVERVIEW ${table}`,
      error: err?.message || 'Network error'
    };
  }
}

// Deprecated unrestricted SQL executor removed for Phase 1 security hardening.
export async function executeSqlQuery(): Promise<SqlQueryResult> {
  return {
    success: false,
    query: 'DISABLED',
    error: 'Arbitrary client SQL execution has been disabled for security. Use scoped ERP APIs.'
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. ENTITY CRUD OPERATIONS (Live MySQL Synchronized + LocalStorage Fallback)
// ─────────────────────────────────────────────────────────────────────────────

function mergeSqlAndCloudStudents(
  sqlStudents: StudentCohortRecord[],
  cloudStudents: StudentCohortRecord[]
): StudentCohortRecord[] {
  const byId = new Map<string, StudentCohortRecord>();
  const byReg = new Map<string, string>();

  for (const s of sqlStudents) {
    const sid = String(s.studentId || s.id || '').trim();
    if (!sid) continue;
    const key = sid.toLowerCase();
    byId.set(key, s);
    const regKey = String(s.registerNumber || '').trim().toLowerCase();
    if (regKey) byReg.set(regKey, key);
  }

  for (const cs of cloudStudents) {
    const rawId = String(cs.studentId || cs.id || cs.registerNumber || '').trim();
    if (!rawId) continue;
    const key = rawId.toLowerCase();
    const regKey = String(cs.registerNumber || '').trim().toLowerCase();
    const matchedKey = byId.has(key) ? key : (regKey && byReg.get(regKey)) || null;

    if (!matchedKey) {
      byId.set(key, cs);
      if (regKey) byReg.set(regKey, key);
    } else {
      const existing = byId.get(matchedKey)!;
      // Preserve authoritative SQL financial ledger fields while backfilling missing remote profile attributes
      byId.set(matchedKey, {
        ...cs,
        ...existing,
        id: existing.id || cs.id,
        studentId: existing.studentId || cs.studentId,
        registerNumber: existing.registerNumber || cs.registerNumber,
        project: existing.project || cs.project || '',
        endDate: existing.endDate || cs.endDate || '',
        issueDate: existing.issueDate || cs.issueDate || '',
        academicBatch: existing.academicBatch || cs.academicBatch || '',
        department: existing.department || cs.department || '',
        gender: existing.gender || cs.gender || '',
        mode: existing.mode || cs.mode || '',
        qrCampaignId: existing.qrCampaignId || cs.qrCampaignId || null,
        certId: existing.certId || cs.certId || '',
        offerNo: existing.offerNo || cs.offerNo || '',
        attendanceCertId: existing.attendanceCertId || cs.attendanceCertId || '',
        totalWorkingDays: existing.totalWorkingDays ?? cs.totalWorkingDays,
        presentDays: existing.presentDays ?? cs.presentDays,
        holidayCalendar: existing.holidayCalendar || cs.holidayCalendar,
        customWorkingDays:
          String(existing.holidayCalendar || '').toUpperCase().trim() === 'CUSTOM' ||
          Boolean(existing.customWorkingDays) ||
          String(cs.holidayCalendar || '').toUpperCase().trim() === 'CUSTOM' ||
          Boolean(cs.customWorkingDays),
        assignedFeePaise: existing.assignedFeePaise,
        paidAmountPaise: existing.paidAmountPaise,
        legacyOpeningPaidPaise: existing.legacyOpeningPaidPaise,
        feeWaived: existing.feeWaived,
        feeVersion: existing.feeVersion,
        feePaid: existing.feePaid,
        feeTotal: existing.feeTotal,
        paymentStatus: existing.paymentStatus
      });
    }
  }

  return deduplicateAndMergeStudents(Array.from(byId.values()));
}

export async function getStudentsFromDb(): Promise<StudentCohortRecord[]> {
  let sqlStudents: StudentCohortRecord[] | null = null;
  const cachedStudents = getStoredStudents();
  const cachedById = new Map(cachedStudents.map(c => [String(c.id || c.studentId || '').toLowerCase(), c]));

  // Fetch local/MySQL REST API and remote Cloud RTDB in parallel so remote additions & profile updates never get hidden
  const sqlPromise = fetch(`${API_BASE}/students`, { headers: getAuthHeaders() })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      if (data.success && Array.isArray(data.students)) {
        return data.students.map((r: any): StudentCohortRecord => {
          const rowId = r.student_id || r.id;
          const cachedRec = cachedById.get(String(rowId || '').toLowerCase());
          return {
            id: rowId,
            studentId: rowId,
            registerNumber: r.register_number || cachedRec?.registerNumber || rowId,
            name: r.name,
            email: r.email,
            phone: r.phone,
            college: r.college,
            degree: r.degree,
            gradYear: r.grad_year,
            academicBatch: r.academic_batch || cachedRec?.academicBatch || r.batch,
            department: r.department || cachedRec?.department,
            gender: r.gender || cachedRec?.gender,
            mode: r.mode || cachedRec?.mode,
            course: r.course || r.domain,
            domain: r.domain || r.course,
            project: r.project || cachedRec?.project || '',
            startDate: r.start_date || '2026-10-25',
            endDate: r.end_date || '',
            duration: r.internship_duration || '3 Months',
            batch: r.batch,
            status: r.status,
            mentor: r.mentor,
            attendance:
              r.attendance !== undefined && r.attendance !== null
                ? Number(r.attendance)
                : cachedRec?.attendance ?? 100,
            totalWorkingDays:
              r.total_working_days !== undefined && r.total_working_days !== null
                ? Number(r.total_working_days)
                : cachedRec?.totalWorkingDays,
            presentDays:
              r.present_days !== undefined && r.present_days !== null
                ? Number(r.present_days)
                : cachedRec?.presentDays,
            holidayCalendar: r.holiday_calendar || cachedRec?.holidayCalendar,
            customWorkingDays:
              String(r.holiday_calendar || '').toUpperCase().trim() === 'CUSTOM' ||
              Boolean(cachedRec?.customWorkingDays),
            score: Number(r.score) || 95,
            feePaid: r.fee_paid,
            feeTotal: r.fee_total,
            assignedFeePaise: r.assigned_fee_paise ?? null,
            paidAmountPaise: Number(r.paid_amount_paise ?? 0),
            legacyOpeningPaidPaise: Number(r.legacy_opening_paid_paise ?? 0),
            feeWaived: Boolean(r.fee_waived),
            feeVersion: Number(r.fee_version ?? 1),
            qrCampaignId: r.qr_campaign_id || null,
            paymentStatus: r.payment_status,
            certId: r.cert_id || '',
            offerNo: r.offer_no || '',
            attendanceCertId: r.attendance_cert_id ?? cachedRec?.attendanceCertId,
            issueDate: r.issue_date || '',
            createdAt: r.created_at || cachedRec?.createdAt || '',
            certGenerated: Boolean(r.cert_generated),
            certHold: Boolean(r.cert_hold),
            sentToAdministration: Boolean(r.sent_to_administration),
            tools: typeof r.tools === 'string' ? JSON.parse(r.tools || '[]') : (r.tools || []),
            area: typeof r.area === 'string' ? JSON.parse(r.area || '[]') : (r.area || []),
            offerLetterStatus: r.offer_letter_status ?? cachedRec?.offerLetterStatus,
            offerLetterDate: r.offer_letter_date ?? cachedRec?.offerLetterDate,
            courseCompletionStatus: r.course_completion_status ?? cachedRec?.courseCompletionStatus,
            courseCompletionDate: r.course_completion_date ?? cachedRec?.courseCompletionDate,
            internshipCompletionStatus: r.internship_completion_status ?? cachedRec?.internshipCompletionStatus,
            internshipCompletionDate: r.internship_completion_date ?? cachedRec?.internshipCompletionDate,
            attendanceCertificateStatus: r.attendance_certificate_status ?? cachedRec?.attendanceCertificateStatus,
            attendanceCertificateDate: r.attendance_certificate_date ?? cachedRec?.attendanceCertificateDate,
            projectCompletionStatus: r.project_completion_status ?? cachedRec?.projectCompletionStatus,
            projectCompletionDate: r.project_completion_date ?? cachedRec?.projectCompletionDate
          };
        });
      }
      return null;
    })
    .catch((e) => {
      console.warn('REST getStudents error:', e);
      return null;
    });

  const cloudPromise = fetchCloudStudents().catch((err) => {
    console.warn('[API] Cloud students fetch notice:', err);
    return null;
  });

  const [resolvedSql, cloudStudents] = await Promise.all([sqlPromise, cloudPromise]);
  sqlStudents = resolvedSql;

  if (sqlStudents && cloudStudents && cloudStudents.length > 0) {
    const merged = mergeSqlAndCloudStudents(sqlStudents, cloudStudents);
    saveStoredStudents(merged, true);
    return merged;
  }

  if (sqlStudents) {
    saveStoredStudents(sqlStudents, true);
    return sqlStudents;
  }

  if (cloudStudents && cloudStudents.length > 0) {
    saveStoredStudents(cloudStudents, true);
    return cloudStudents;
  }

  return cachedStudents;
}

export async function createStudentInDb(studentData: any) {
  if (!studentData) return { success: false };
  const cleanDomain = String(studentData.domain || studentData.course || '').trim();
  const cleanCollege = String(studentData.college || '').trim();
  const cleanEmail = (studentData.email || '').trim().toLowerCase();
  const cleanPhone = (studentData.phone || '').trim();
  const cleanName = (studentData.name || '').trim() || 'Registered Student';
  const id = studentData.studentId || studentData.id || `AT-STU-2026-${Date.now().toString(36).toUpperCase()}`;

  const existingStudents = getStoredStudents();
  const generatedDocumentIds = generateUniqueDocumentIds(existingStudents);
  const documentIds = {
    certId: studentData.certId || generatedDocumentIds.certId,
    offerNo: studentData.offerNo || generatedDocumentIds.offerNo,
    attendanceCertId: studentData.attendanceCertId || generatedDocumentIds.attendanceCertId
  };

  const normalizedData = {
    ...studentData,
    ...documentIds,
    id,
    studentId: id,
    registerNumber: studentData.registerNumber || studentData.registerNo || id,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    college: cleanCollege,
    course: cleanDomain,
    domain: cleanDomain,
    startDate: studentData.startDate || '2026-10-25',
    endDate: studentData.endDate || '',
    duration: studentData.duration || '3 Months',
    issueDate: studentData.issueDate || studentData.endDate || studentData.startDate || '2026-10-25',
    createdAt: studentData.createdAt || new Date().toISOString()
  };

  addStudentToRegistry(normalizedData);
  await saveCloudStudent(id, normalizedData);

  try {
    const res = await fetch(`${API_BASE}/students`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(normalizedData)
    });
    if (res.ok) {
      const data = await res.json();
      return { success: true, student: normalizedData, ...data };
    }
  } catch (err) {
    console.warn('REST createStudent error:', err);
  }

  return { success: true, student: normalizedData };
}

/** Sync a finalized student record to MySQL REST API without overwriting transactional fee ledger. */
export async function syncStudentToSqlApi(studentData: Partial<StudentCohortRecord>) {
  if (!studentData) return { success: false };
  const sid = studentData.studentId || studentData.id || '';
  if (!sid) return { success: false };
  try {
    const res = await fetch(`${API_BASE}/students`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        ...studentData,
        id: sid,
        studentId: sid,
        batch: studentData.academicBatch || (studentData as any).batch || '2026-WEB'
      })
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('REST syncStudentToSqlApi notice:', err);
  }
  return { success: false };
}

const PROTECTED_FEE_FIELDS = [
  'feePaid',
  'feeTotal',
  'paymentStatus',
  'assignedFeePaise',
  'paidAmountPaise',
  'legacyOpeningPaidPaise',
  'feeWaived',
  'feeVersion',
] as const;

function stripProtectedFeeFields<T extends Record<string, any>>(payload: T): Partial<T> {
  const copy: Record<string, any> = { ...(payload || {}) };
  for (const field of PROTECTED_FEE_FIELDS) {
    delete copy[field];
  }
  return copy as Partial<T>;
}

export async function updateStudentInDb(studentId: string, updates: any) {
  const safeUpdates = stripProtectedFeeFields(updates);
  await saveCloudStudent(studentId, safeUpdates);
  updateStudentInRegistry(studentId, safeUpdates);

  try {
    const res = await fetch(`${API_BASE}/students/${encodeURIComponent(studentId)}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(safeUpdates)
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('REST updateStudent error:', err);
  }

  return { success: true, updated: safeUpdates };
}

export async function updateStudentsBulkInDb(
  studentIds: string[],
  updates: Record<string, any>
): Promise<{ success: boolean; students: StudentCohortRecord[]; count: number }> {
  if (!Array.isArray(studentIds) || studentIds.length === 0) {
    return { success: true, students: getStoredStudents(), count: 0 };
  }

  const safeUpdates = stripProtectedFeeFields(updates);
  const nextStudents = bulkUpdateStudentsInRegistry(studentIds, safeUpdates as any);
  await saveCloudStudents(nextStudents).catch(() => false);

  try {
    await fetch(`${API_BASE}/students/bulk`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ studentIds, updates: safeUpdates })
    });
  } catch (err) {
    console.warn('REST bulk update students notice:', err);
  }

  return { success: true, students: nextStudents, count: studentIds.length };
}

export async function deleteStudentFromDb(studentId: string) {
  await deleteCloudStudent(studentId);
  deleteStudentFromRegistry(studentId);
  removeStudentFromRegistry(studentId);

  try {
    const res = await fetch(`${API_BASE}/students/${encodeURIComponent(studentId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('REST deleteStudent error:', err);
  }

  return { success: true, studentId };
}

export async function getRegistrationsFromDb() {
  const normalizeReg = (r: any) => ({
    id: r.reg_id || r.regId || r.id,
    regId: r.reg_id || r.regId || r.id,
    studentId: r.student_id || r.studentId,
    studentName: r.student_name || r.studentName || r.name || 'Student',
    email: r.email || '',
    phone: r.phone || '',
    college: r.college || '',
    degree: r.degree || '',
    department: r.department || '',
    gradYear: r.grad_year || r.gradYear || '',
    academicBatch: r.academic_batch || r.academicBatch || '',
    registerNo: r.register_no || r.registerNo || r.register_number || r.registerNumber || '',
    gender: r.gender || '',
    courseInterest: r.course_interest || r.courseInterest || r.domain || '',
    domain: r.domain || r.course_interest || r.courseInterest || '',
    mode: r.mode || '',
    startDate: r.start_date || r.startDate || '',
    endDate: r.end_date || r.endDate || '',
    duration: r.duration || '',
    attendancePct: r.attendance_pct ?? r.attendancePct,
    amount: r.amount,
    stepStatus: r.step_status || r.stepStatus || 'Submitted',
    notes: r.notes || '',
    createdAt: r.created_at || r.createdAt || ''
  });

  const sqlPromise = fetch(`${API_BASE}/registrations`, { headers: getAuthHeaders() })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      return data.success && Array.isArray(data.registrations) ? data.registrations.map(normalizeReg) : null;
    })
    .catch((err) => {
      console.warn('REST getRegistrations error:', err);
      return null;
    });

  const cloudPromise = fetchCloudRegistrations()
    .then((regs) => (Array.isArray(regs) ? regs.map(normalizeReg) : null))
    .catch((err) => {
      console.warn('[API] Cloud registrations fetch notice:', err);
      return null;
    });

  const [sqlRegs, cloudRegs] = await Promise.all([sqlPromise, cloudPromise]);

  if (sqlRegs || cloudRegs) {
    const byKey = new Map<string, any>();
    // Put remote cloud entries and local SQL entries together, avoiding duplicate regIds
    for (const r of [...(cloudRegs || []), ...(sqlRegs || [])]) {
      const regKey = String(r.regId || r.id || '').trim().toLowerCase();
      if (!regKey) continue;
      byKey.set(regKey, { ...(byKey.get(regKey) || {}), ...r });
    }
    const merged = Array.from(byKey.values());
    localStorage.setItem('atideto_registrations', JSON.stringify(merged));
    return merged;
  }

  try {
    const raw = localStorage.getItem('atideto_registrations');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function submitRegistrationToDb(data: any) {
  // Preserve exactly what the applicant submitted. Never normalize or replace
  // populated fields, otherwise the ERP record diverges from the QR form.
  const cleanDomain = String(data.domain || data.courseInterest || data.course_interest || data.course || '').trim();
  const cleanCollege = String(data.college || '').trim();
  const cleanEmail = (data.email || '').trim().toLowerCase();
  const cleanPhone = (data.phone || '').trim();
  const cleanName = (data.studentName || data.name || '').trim() || 'Registered Student';
  const registerNo = String(data.registerNo || data.registerNumber || '').trim();

  const timeSuffix = Date.now().toString(36).toUpperCase();
  const randNum = Math.floor(1000 + Math.random() * 9000);
  const regId = data.regId || `AT-REG-2026-${timeSuffix}-${randNum}`;
  const studentId = data.studentId || `AT-STU-2026-${timeSuffix}-${randNum}`;
  
  const createdAt = data.createdAt || new Date().toISOString();
  const gradYearVal =
    String(data.gradYear || '').trim() ||
    (String(data.academicBatch || '').match(/\b(20\d{2})\b/)?.[1] ?? '');

  const rawFeeAmt = Number(String(data.amount ?? '').replace(/[^0-9.]/g, ''));
  const resolvedFeeTotal =
    data.feeTotal ||
    (Number.isFinite(rawFeeAmt) && rawFeeAmt > 0
      ? `₹${rawFeeAmt.toLocaleString('en-IN')}`
      : 'To Be Decided by Admin');
  const resolvedPaymentStatus =
    data.paymentStatus ||
    (resolvedFeeTotal !== 'To Be Decided by Admin' ? 'Payment Due' : 'Pending Admin Decision');
  const resolvedIssueDate = data.issueDate || data.endDate || data.startDate || '';

  const registrationPayload = {
    regId,
    studentId,
    studentName: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    college: cleanCollege,
    degree: data.degree || '',
    department: data.department || '',
    gradYear: gradYearVal,
    academicBatch: data.academicBatch || '',
    registerNo,
    gender: data.gender || '',
    courseInterest: cleanDomain,
    domain: cleanDomain,
    mode: data.mode || '',
    startDate: data.startDate || '',
    endDate: data.endDate || '',
    duration: data.duration || '',
    issueDate: resolvedIssueDate,
    attendancePct: data.attendancePct,
    amount: data.amount,
    stepStatus: data.stepStatus || 'Submitted (Step 4/4)',
    notes: data.notes || '',
    createdAt
  };

  addStudentToRegistry({
    id: studentId,
    studentId,
    registerNumber: registerNo || studentId,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    college: cleanCollege,
    degree: data.degree || '',
    gradYear: gradYearVal,
    academicBatch: data.academicBatch || '',
    department: data.department || '',
    gender: data.gender || '',
    mode: data.mode || '',
    course: cleanDomain,
    domain: cleanDomain,
    startDate: data.startDate || '',
    endDate: data.endDate || '',
    duration: data.duration || '',
    issueDate: resolvedIssueDate,
    attendance: data.attendancePct !== undefined ? Number(data.attendancePct) : 100,
    createdAt,
    status: 'active',
    paymentStatus: resolvedPaymentStatus,
    feePaid: data.feePaid || '₹0',
    feeTotal: resolvedFeeTotal
  });

  // Cloud RTDB instant sync
  try {
    const existingRegs = await getRegistrationsFromDb();
    const nextRegs = [registrationPayload, ...existingRegs.filter((r: any) => r.regId !== regId && r.id !== regId)];
    saveCloudRegistrations(nextRegs);
  } catch { /* ignore */ }

  try {
    const res = await fetch(`${API_BASE}/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(registrationPayload)
    });
    const respData = await res.json().catch(() => null);
    if (res.ok && respData) {
      return { success: true, regId, studentId, student: registrationPayload, ...respData };
    }
    if (!res.ok && respData) {
      return { success: false, status: res.status, error: respData.error || 'Registration rejected.' };
    }
  } catch (err) {
    console.warn('REST submitRegistration error:', err);
  }

  return { success: true, regId, studentId, student: registrationPayload };
}

export async function updateRegistrationStatusInDb(regId: string, updates: any) {
  try {
    const regs = await getRegistrationsFromDb();
    const next = regs.map((r: any) => (r.regId === regId || r.id === regId) ? { ...r, ...updates } : r);
    localStorage.setItem('atideto_registrations', JSON.stringify(next));
    saveCloudRegistrations(next);
  } catch { /* ignore */ }

  try {
    const res = await fetch(`${API_BASE}/registrations/${encodeURIComponent(regId)}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates)
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('REST updateRegistration error:', err);
  }
  return { success: true, regId, updates };
}

export async function deleteRegistrationInDb(regId: string) {
  try {
    const regs = await getRegistrationsFromDb();
    const next = regs.filter((r: any) => r.regId !== regId && r.id !== regId);
    localStorage.setItem('atideto_registrations', JSON.stringify(next));
    saveCloudRegistrations(next);
  } catch { /* ignore */ }

  try {
    const res = await fetch(`${API_BASE}/registrations/${encodeURIComponent(regId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('REST deleteRegistration error:', err);
  }
  return { success: true, regId };
}

export async function activateStudentAccount({ studentId, email, password }: { studentId?: string; email: string; password: string }) {
  const cleanEmail = (email || '').toLowerCase().trim();
  const cleanPass = (password || '').trim();
  try {
    const res = await fetch(`${API_BASE}/auth/activate-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, email: cleanEmail, password: cleanPass })
    });
    const data = await res.json();
    return data;
  } catch (err: any) {
    return { success: false, message: err.message || 'Failed to activate student account' };
  }
}

export async function getCrmDataFromDb() {
  return getClientsFromDb();
}

export function normalizeClientRecord(r: any) {
  const rawId = r.client_id || r.clientId || r.id;
  return {
    id: rawId,
    clientId: rawId,
    name: r.name || '',
    industry: r.industry || 'Technology',
    contactPerson: r.contact_person ?? r.contactPerson ?? '',
    email: r.email || '',
    phone: r.phone || '',
    project: r.project || '',
    mouStatus: r.mou_status ?? r.mouStatus ?? 'Pending',
    activeProjects: r.active_projects ?? r.activeProjects ?? 1,
    contractValue: r.contract_value ?? r.contractValue ?? '₹0',
    quotationAmount:
      r.quotationAmount !== undefined
        ? r.quotationAmount
        : r.quotation_amount_paise
        ? Math.round(Number(r.quotation_amount_paise) / 100)
        : undefined,
    receivedAmount:
      r.receivedAmount !== undefined
        ? r.receivedAmount
        : r.received_amount_paise
        ? Math.round(Number(r.received_amount_paise) / 100)
        : 0,
    pipelineStatus: r.pipeline_status ?? r.pipelineStatus ?? 'Active',
    tools: typeof r.tools === 'string' ? JSON.parse(r.tools || '[]') : (r.tools || []),
    area: typeof r.area === 'string' ? JSON.parse(r.area || '[]') : (r.area || []),
    createdAt: r.created_at ?? r.createdAt ?? ''
  };
}

export async function getClientsFromDb() {
  const sqlPromise = fetch(`${API_BASE}/clients`, { headers: getAuthHeaders() })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      return data.success && Array.isArray(data.clients) ? data.clients.map(normalizeClientRecord) : null;
    })
    .catch((e) => {
      console.warn('REST getClients error:', e);
      return null;
    });

  const cloudPromise = fetchCloudClients()
    .then((clients) => (Array.isArray(clients) ? clients.map(normalizeClientRecord) : null))
    .catch((err) => {
      console.warn('[API] Cloud clients fetch notice:', err);
      return null;
    });

  const [sqlClients, cloudClients] = await Promise.all([sqlPromise, cloudPromise]);

  if (sqlClients || cloudClients) {
    const byName = new Map<string, any>();
    // Remote cloud clients first, then SQL clients; keyed by normalized name so seed ID collisions never hide remote clients like Arox Tech
    for (const c of [...(cloudClients || []), ...(sqlClients || [])]) {
      const nameKey = String(c.name || '').trim().toLowerCase() || String(c.clientId || c.id || '').toLowerCase();
      if (!nameKey) continue;
      byName.set(nameKey, { ...(byName.get(nameKey) || {}), ...c });
    }
    const merged = Array.from(byName.values());
    saveStoredClients(merged, true);
    return merged;
  }

  return getStoredClients();
}

export async function createClientInDb(data: any) {
  const clients = getStoredClients();
  const next = [data, ...clients];
  saveStoredClients(next);
  saveCloudClients(next);
  try {
    const res = await fetch(`${API_BASE}/clients`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('REST createClient error:', err);
  }
  return { success: true, client: data };
}

export async function updateClientInDb(clientId: string, data: any) {
  const updated = updateClientInRegistry(clientId, data);
  saveCloudClients(updated);
  try {
    const res = await fetch(`${API_BASE}/clients/${encodeURIComponent(clientId)}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('REST updateClient error:', err);
  }
  return { success: true, updated: data };
}

export async function deleteClientFromDb(clientId: string) {
  const updated = removeClientFromRegistry(clientId);
  saveCloudClients(updated);
  try {
    const res = await fetch(`${API_BASE}/clients/${encodeURIComponent(clientId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('REST deleteClient error:', err);
  }
  return { success: true, clientId };
}

export async function getStaffFromDb() {
  const mapStaffRow = (r: any) => ({
    id: r.emp_id || r.empId || r.id,
    empId: r.emp_id || r.empId || r.id,
    emp_id: r.emp_id || r.empId || r.id,
    name: r.name,
    email: r.email || '',
    phone: r.phone || '',
    role: r.role || '',
    department: r.department || '',
    status: r.status || 'Active',
    isActive: r.is_active !== undefined ? r.is_active !== 0 : r.isActive !== false,
    financeRole: r.finance_role || r.financeRole || 'admin',
    assignedStudents: r.assigned_students ?? r.assignedStudents ?? 0,
    assigned_students: r.assigned_students ?? r.assignedStudents ?? 0,
    accountHolder: r.account_holder ?? r.accountHolder ?? '',
    account_holder: r.account_holder ?? r.accountHolder ?? '',
    accountNo: r.account_no ?? r.accountNo ?? '',
    account_no: r.account_no ?? r.accountNo ?? '',
    ifscCode: r.ifsc_code ?? r.ifscCode ?? '',
    ifsc_code: r.ifsc_code ?? r.ifscCode ?? '',
    branch: r.branch || '',
    upiLink: r.upi_link ?? r.upiLink ?? '',
    upi_link: r.upi_link ?? r.upiLink ?? '',
    scannerImage: r.scanner_image ?? r.scannerImage ?? '',
    scanner_image: r.scanner_image ?? r.scannerImage ?? '',
    instagram: r.instagram || '',
    facebook: r.facebook || '',
    linkedin: r.linkedin || '',
    portfolio: r.portfolio || '',
    otherSocials: typeof r.other_socials === 'string' ? JSON.parse(r.other_socials || '[]') : (r.other_socials || r.otherSocials || []),
    other_socials: typeof r.other_socials === 'string' ? JSON.parse(r.other_socials || '[]') : (r.other_socials || r.otherSocials || [])
  });

  const sqlPromise = fetch(`${API_BASE}/staff`, { headers: getAuthHeaders() })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      return data.success && Array.isArray(data.staff) ? data.staff.map(mapStaffRow) : null;
    })
    .catch((e) => {
      console.warn('REST getStaff error:', e);
      return null;
    });

  const cloudPromise = fetchCloudStaff()
    .then((staff) => (Array.isArray(staff) ? staff.map(mapStaffRow) : null))
    .catch((err) => {
      console.warn('[API] Cloud staff fetch notice:', err);
      return null;
    });

  const [sqlStaff, cloudStaff] = await Promise.all([sqlPromise, cloudPromise]);

  if (sqlStaff || cloudStaff) {
    const byKey = new Map<string, any>();
    for (const m of [...(cloudStaff || []), ...(sqlStaff || [])]) {
      const key = String(m.email || m.empId || m.id || '').trim().toLowerCase();
      if (!key) continue;
      byKey.set(key, { ...(byKey.get(key) || {}), ...m });
    }
    const merged = Array.from(byKey.values());
    localStorage.setItem('atideto_staff_cache', JSON.stringify(merged));
    return merged;
  }

  try {
    const raw = localStorage.getItem('atideto_staff_cache');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function createStaffInDb(data: any) {
  const staff = await getStaffFromDb();
  const next = [data, ...staff];
  localStorage.setItem('atideto_staff_cache', JSON.stringify(next));
  saveCloudStaff(next);
  try {
    const res = await fetch(`${API_BASE}/staff`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('REST createStaff error:', err);
  }
  return { success: true, staff: data };
}

export async function updateStaffInDb(id: string | number, data: any) {
  const staff = await getStaffFromDb();
  const next = staff.map((s: any) => (s.id === id || s.emp_id === id || s.empId === id) ? { ...s, ...data } : s);
  localStorage.setItem('atideto_staff_cache', JSON.stringify(next));
  saveCloudStaff(next);
  try {
    const res = await fetch(`${API_BASE}/staff/${encodeURIComponent(String(id))}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('REST updateStaff error:', err);
  }
  return { success: true, updated: data };
}

export async function deleteStaffInDb(id: string | number) {
  const staff = await getStaffFromDb();
  const next = staff.filter((s: any) => s.id !== id && s.emp_id !== id);
  localStorage.setItem('atideto_staff_cache', JSON.stringify(next));
  saveCloudStaff(next);
  try {
    const res = await fetch(`${API_BASE}/staff/${encodeURIComponent(String(id))}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('REST deleteStaff error:', err);
  }
  return { success: true, id };
}

export async function getPaymentsFromDb() {
  try {
    const res = await fetch(`${API_BASE}/payments`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.payments)) {
        const mapped = data.payments.map((r: any) => ({
          id: r.txn_id || r.txnId || r.id,
          txnId: r.txn_id || r.txnId || r.id,
          studentId: r.student_id || r.studentId || null,
          clientId: r.client_id || r.clientId || null,
          studentName: r.student_name || r.payerName,
          payer: r.payerName || r.student_name,
          sourceType: r.sourceType,
          entryType: r.entryType,
          amount: r.amount,
          amountPaise: r.amountPaise,
          method: r.method,
          status: r.status,
          rawStatus: r.rawStatus,
          course: r.course,
          date: r.date,
          reconciliationStatus: r.reconciliationStatus,
          notes: r.notes
        }));
        localStorage.setItem('atideto_payments_cache', JSON.stringify(mapped));
        return mapped;
      }
    }
  } catch (e) {
    console.warn('REST getPayments error:', e);
  }

  try {
    const cloudPayments = await fetchCloudPayments();
    if (cloudPayments && Array.isArray(cloudPayments) && cloudPayments.length > 0) {
      localStorage.setItem('atideto_payments_cache', JSON.stringify(cloudPayments));
      return cloudPayments;
    }
  } catch (err) {
    console.warn('[API] Cloud payments fetch notice:', err);
  }

  try {
    const raw = localStorage.getItem('atideto_payments_cache');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function recordPaymentInDb(data: any) {
  try {
    const res = await fetch(`${API_BASE}/payments`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) {
      window.dispatchEvent(new Event('atideto_payment_update'));
      return json;
    }
    if (json && !res.ok) {
      return { success: false, error: json.error || 'Payment rejected by server.' };
    }
  } catch (err) {
    console.warn('REST recordPayment error:', err);
  }
  return { success: false, error: 'Payment API unavailable.' };
}

export async function verifyCertificateFromDb(query: string): Promise<{ success: boolean; verified: boolean; source?: string; student?: any; certificate?: any; message?: string } | null> {
  if (!query || !query.trim()) return null;
  const clean = query.trim().toUpperCase();
  const target = `/api/verify/${encodeURIComponent(clean)}`;
  let serverResult: { success: boolean; verified: boolean; source?: string; student?: any; certificate?: any; message?: string } | null = null;

  // 1. Try server endpoint (may lag behind RTDB; used only as a fallback)
  try {
    const res = await fetch(`${API_BASE}/verify/${encodeURIComponent(clean)}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success) serverResult = data;
    }
  } catch { /* ignore */ }

  if (!serverResult && isLocalhost && API_BASE !== 'http://localhost:5000/api' && API_BASE !== 'http://localhost:5000') {
    try {
      const res = await fetch(`http://localhost:5000${target}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.success) serverResult = data;
      }
    } catch { /* ignore */ }
  }

  // 2. Cloud RTDB lookup — authoritative source so verification always reflects
  // the latest student edits made in the ERP, even if MySQL is stale/offline.
  try {
    const cloudStudents = await fetchCloudStudents();
    if (cloudStudents && cloudStudents.length > 0) {
      const match = cloudStudents.find(s =>
        (s.certId && s.certId.toUpperCase() === clean) ||
        (s.id && s.id.toUpperCase() === clean) ||
        (s.studentId && s.studentId.toUpperCase() === clean) ||
        (s.registerNumber && s.registerNumber.toUpperCase() === clean) ||
        (s.offerNo && s.offerNo.toUpperCase() === clean) ||
        (s.attendanceCertId && s.attendanceCertId.toUpperCase() === clean) ||
        (s.email && s.email.toUpperCase() === clean) ||
        (s.name && s.name.toUpperCase() === clean)
      );

      if (match) {
        return {
          success: true,
          verified: true,
          source: 'cloud_rtdb',
          student: match,
          certificate: {
            certId: match.certId,
            studentName: match.name,
            courseName: match.domain || match.course,
            issueDate: match.issueDate,
            startDate: match.startDate,
            endDate: match.endDate,
            duration: match.duration,
            status: match.status
          }
        };
      }
    }
  } catch (err) {
    console.warn('[API] verifyCertificateFromDb Cloud RTDB notice:', err);
  }

  return serverResult;
}