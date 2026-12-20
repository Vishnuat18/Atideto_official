// Atideto Cloud Database Synchronization Engine
// Uses Firebase Realtime Database for cross-mobile, multi-device, and Vercel cloud synchronization.
// Guarantees real-time synchronization across mobile phones, tablets, and desktop browsers.

import {
  StudentCohortRecord,
  saveStoredStudents,
  getStoredStudents,
  deduplicateAndMergeStudents,
  generateUniqueDocumentIds
} from './certificateStore';
import type { ExpenseRecord, RevenueRecord } from './financeTypes';

const RTDB_BASE = ((import.meta.env?.VITE_FIREBASE_DATABASE_URL as string) || 'https://nitha-8f9f4-default-rtdb.firebaseio.com').replace(/\/+$/, '') + '/erp_live';

const CLIENT_SESSION_ID =
  typeof window !== 'undefined'
    ? `tab-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`
    : 'ssr';

interface CloudMeta {
  lastSync: number;
  lastUpdatedEntity?: string;
  syncOrigin?: string;
  syncedBy?: string;
  version?: number;
}

/**
 * Fetch all students from the authoritative Cloud Realtime Database.
 */
export async function fetchCloudStudents(): Promise<StudentCohortRecord[] | null> {
  try {
    const res = await fetch(`${RTDB_BASE}/students.json?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data) return null;

    let list: StudentCohortRecord[] = [];
    if (Array.isArray(data)) {
      list = data.filter(Boolean);
    } else if (typeof data === 'object') {
      list = Object.values(data);
    }

    if (list.length > 0) {
      // Cloud is the authoritative source of truth. Never replace it with a
      // local/canonical snapshot — doing so reverts edits made on any device
      // (previously new students using the default 2026-10-25 dates triggered
      // a full overwrite with the 21 canonical records).
      // Never swap the stable internal ID with the register/roll number. Doing so
      // broke updates and created duplicate records (the same student appeared
      // under two different IDs after a QR import).
      const cleaned = list.map(s => ({
        ...s,
        id: s.id || s.studentId || s.registerNumber,
        studentId: s.studentId || s.id || s.registerNumber,
        registerNumber: s.registerNumber || s.id || s.studentId,
        college: s.college !== undefined && s.college !== null ? String(s.college).trim() : '',
        degree: s.degree || 'B.Tech Information Technology',
        tools: Array.isArray(s.tools) ? s.tools : ['React', 'Node.js', 'Express', 'MongoDB'],
        area: Array.isArray(s.area) ? s.area : ['Full Stack', 'Web Development'],
        startDate: s.startDate || '2026-09-14',
        endDate: s.endDate || '2026-10-14',
        duration: s.duration || '30 Days'
      }));

      // Merge local/canonical records additively, preferring fresh cloud profile
      // values while protecting newer feeVersion / authoritative paise fee fields
      // already confirmed locally from MySQL so stale RTDB snapshots never revert fees.
      const localStored = getStoredStudents();
      const localById = new Map(
        localStored.map(record => [String(record.id || record.studentId || '').toLowerCase(), record])
      );
      const mergedRaw = deduplicateAndMergeStudents([...cleaned, ...localStored]);
      const merged = mergedRaw.map((record) => {
        const key = String(record.id || record.studentId || '').toLowerCase();
        const localRec = localById.get(key);
        if (!localRec) return record;
        const localHasPaise =
          localRec.paidAmountPaise !== undefined || localRec.assignedFeePaise !== undefined;
        const cloudHasPaise =
          record.paidAmountPaise !== undefined || record.assignedFeePaise !== undefined;
        const localVer = Number(localRec.feeVersion ?? 0);
        const cloudVer = Number(record.feeVersion ?? 0);
        const keepLocalFees =
          (localHasPaise && !cloudHasPaise) ||
          (localHasPaise && localVer > cloudVer);
        if (!keepLocalFees) return record;
        return {
          ...record,
          feeTotal: localRec.feeTotal,
          feePaid: localRec.feePaid,
          assignedFeePaise: localRec.assignedFeePaise,
          paidAmountPaise: localRec.paidAmountPaise,
          legacyOpeningPaidPaise: localRec.legacyOpeningPaidPaise,
          feeWaived: localRec.feeWaived,
          feeVersion: localRec.feeVersion,
          paymentStatus: localRec.paymentStatus,
        };
      });
      saveStoredStudents(merged, true);

      // If conflict repair reassigned any internship / offer letter / attendance
      // ID, persist the corrected records so the database stays conflict-free.
      const mergedById = new Map(
        merged.map(record => [String(record.id || record.studentId || '').toLowerCase(), record])
      );
      const idsChanged = cleaned.some(record => {
        const repaired = mergedById.get(String(record.id || record.studentId || '').toLowerCase());
        if (!repaired) return false;
        return (
          (record.certId || '') !== (repaired.certId || '') ||
          (record.offerNo || '') !== (repaired.offerNo || '') ||
          (record.attendanceCertId || '') !== (repaired.attendanceCertId || '')
        );
      });
      if (idsChanged) {
        await saveCloudStudents(merged);
      }

      return merged;
    }
  } catch (err) {
    console.warn('[CloudSync] fetchCloudStudents error:', err);
  }
  return null;
}

/**
 * Persist the entire student list to the Cloud Realtime Database.
 */
export async function saveCloudStudents(students: StudentCohortRecord[]): Promise<boolean> {
  if (!Array.isArray(students) || students.length === 0) return false;
  try {
    const res = await fetch(`${RTDB_BASE}/students.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(students)
    });
    if (res.ok) {
      touchCloudMeta('students');
      saveStoredStudents(students);
      return true;
    }
  } catch (err) {
    console.warn('[CloudSync] saveCloudStudents error:', err);
  }
  return false;
}

/**
 * Update a specific student record in Cloud Realtime Database via record-level PATCH.
 * Never overwrites the whole students array or clobbers authoritative fee ledger fields.
 */
export async function saveCloudStudent(studentId: string, updates: Partial<StudentCohortRecord>): Promise<boolean> {
  if (!studentId || !updates) return false;
  try {
    // Strip protected fee fields so profile/schedule/certificate updates never revert fees in RTDB
    const safeUpdates: Record<string, any> = { ...updates };
    for (const feeKey of [
      'feePaid',
      'feeTotal',
      'paymentStatus',
      'assignedFeePaise',
      'paidAmountPaise',
      'legacyOpeningPaidPaise',
      'feeWaived',
      'feeVersion',
    ]) {
      delete safeUpdates[feeKey];
    }

    const rawRes = await fetch(`${RTDB_BASE}/students.json?_t=${Date.now()}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });
    const rawData = rawRes.ok ? await rawRes.json() : null;
    const entries: Array<[string, StudentCohortRecord]> = rawData && typeof rawData === 'object'
      ? Object.entries(rawData).filter(([, val]) => Boolean(val)) as Array<[string, StudentCohortRecord]>
      : [];

    const cleanTargetId = studentId.trim().toLowerCase();
    const cleanTargetEmail = String(safeUpdates.email || '').trim().toLowerCase();
    const cleanTargetReg = String(safeUpdates.registerNumber || '').trim().toLowerCase();
    const hasRealReg = Boolean(cleanTargetReg && !/^at-/i.test(cleanTargetReg) && !/^usr/i.test(cleanTargetReg));

    const matchEntry = entries.find(([, s]) => {
      const sId = String(s.id || '').trim().toLowerCase();
      const sStudentId = String(s.studentId || '').trim().toLowerCase();
      const sEmail = String(s.email || '').trim().toLowerCase();
      const sReg = String(s.registerNumber || '').trim().toLowerCase();
      return (
        sId === cleanTargetId ||
        sStudentId === cleanTargetId ||
        Boolean(cleanTargetEmail && sEmail === cleanTargetEmail) ||
        Boolean(hasRealReg && (sReg === cleanTargetReg || sId === cleanTargetReg || sStudentId === cleanTargetReg))
      );
    });

    let patchKey: string | null = null;
    let patchBody: Record<string, any> | null = null;

    if (matchEntry) {
      const [key, existing] = matchEntry;
      patchKey = key;
      patchBody = { ...safeUpdates };
      // Never let a partial update erase issued document IDs.
      if ('certId' in patchBody && !patchBody.certId && existing.certId) delete patchBody.certId;
      if ('offerNo' in patchBody && !patchBody.offerNo && existing.offerNo) delete patchBody.offerNo;
      if ('attendanceCertId' in patchBody && !patchBody.attendanceCertId && existing.attendanceCertId) delete patchBody.attendanceCertId;
    } else {
      const existingList = entries.map(([, v]) => v);
      const fallbackDocumentIds = generateUniqueDocumentIds(existingList);
      patchKey = String(existingList.length);
      patchBody = {
        id: studentId,
        studentId,
        name: safeUpdates.name || 'Enrolled Student',
        email: safeUpdates.email || '',
        phone: safeUpdates.phone || '',
        college: safeUpdates.college ? String(safeUpdates.college).trim() : '',
        degree: safeUpdates.degree || 'B.Tech Information Technology',
        gradYear: safeUpdates.gradYear || '2027',
        course: safeUpdates.course || safeUpdates.domain || 'Full Stack Web Development',
        domain: safeUpdates.domain || safeUpdates.course || 'Full Stack Web Development',
        startDate: safeUpdates.startDate || '2026-09-14',
        endDate: safeUpdates.endDate || '',
        duration: safeUpdates.duration || '30 Days',
        mentor: safeUpdates.mentor || 'Karthik Ramanathan (AI & Web Lead)',
        attendance: safeUpdates.attendance !== undefined ? Number(safeUpdates.attendance) : 95,
        score: safeUpdates.score !== undefined ? Number(safeUpdates.score) : 95,
        feePaid: '₹0',
        feeTotal: 'To Be Decided by Admin',
        paymentStatus: 'Fee Not Set',
        certId: safeUpdates.certId || fallbackDocumentIds.certId,
        offerNo: safeUpdates.offerNo || fallbackDocumentIds.offerNo,
        attendanceCertId: safeUpdates.attendanceCertId || fallbackDocumentIds.attendanceCertId,
        issueDate: safeUpdates.issueDate || safeUpdates.startDate || '2026-10-25',
        createdAt: safeUpdates.createdAt || new Date().toISOString(),
        status: (safeUpdates.status as any) || 'active',
        tools: safeUpdates.tools || ['React', 'Node.js', 'Express', 'MongoDB'],
        area: safeUpdates.area || ['Full Stack', 'Web Development'],
        ...safeUpdates
      };
    }

    const patchRes = await fetch(`${RTDB_BASE}/students/${encodeURIComponent(patchKey)}.json`, {
      method: matchEntry ? 'PATCH' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patchBody)
    });

    if (patchRes.ok) {
      touchCloudMeta('students');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('atideto_students_updated', {
          detail: { studentId, updates: safeUpdates }
        }));
      }
      return true;
    }
  } catch (err) {
    console.warn('[CloudSync] saveCloudStudent error:', err);
  }
  return false;
}

/**
 * Delete a student from Cloud Realtime Database.
 */
export async function deleteCloudStudent(studentId: string): Promise<boolean> {
  if (!studentId) return false;
  try {
    let currentStudents = await fetchCloudStudents();
    if (!currentStudents) currentStudents = getStoredStudents();

    const filtered = currentStudents.filter(s => s.id !== studentId && s.studentId !== studentId);
    return await saveCloudStudents(filtered);
  } catch (err) {
    console.warn('[CloudSync] deleteCloudStudent error:', err);
  }
  return false;
}

/**
 * Fetch CRM Clients from Cloud RTDB.
 */
export async function fetchCloudClients(): Promise<any[] | null> {
  try {
    const res = await fetch(`${RTDB_BASE}/clients.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data) return null;
    return Array.isArray(data) ? data.filter(Boolean) : Object.values(data);
  } catch {
    return null;
  }
}

export async function saveCloudClients(clients: any[]): Promise<boolean> {
  try {
    const res = await fetch(`${RTDB_BASE}/clients.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clients)
    });
    if (res.ok) {
      touchCloudMeta('clients');
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

/**
 * Fetch Founders & Staff from Cloud RTDB.
 */
export async function fetchCloudStaff(): Promise<any[] | null> {
  try {
    const res = await fetch(`${RTDB_BASE}/staff.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data) return null;
    return Array.isArray(data) ? data.filter(Boolean) : Object.values(data);
  } catch {
    return null;
  }
}

export async function saveCloudStaff(staff: any[]): Promise<boolean> {
  try {
    const res = await fetch(`${RTDB_BASE}/staff.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(staff)
    });
    if (res.ok) {
      touchCloudMeta('staff');
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

/**
 * Fetch Registrations from Cloud RTDB.
 */
export async function fetchCloudRegistrations(): Promise<any[] | null> {
  try {
    const res = await fetch(`${RTDB_BASE}/registrations.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data) return null;
    return Array.isArray(data) ? data.filter(Boolean) : Object.values(data);
  } catch {
    return null;
  }
}

export async function saveCloudRegistrations(regs: any[]): Promise<boolean> {
  try {
    const res = await fetch(`${RTDB_BASE}/registrations.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(regs)
    });
    if (res.ok) {
      touchCloudMeta('registrations');
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

/**
 * Fetch Payments from Cloud RTDB.
 */
export async function fetchCloudPayments(): Promise<any[] | null> {
  try {
    const res = await fetch(`${RTDB_BASE}/payments.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data) return null;
    return Array.isArray(data) ? data.filter(Boolean) : Object.values(data);
  } catch {
    return null;
  }
}

export async function saveCloudPayments(payments: any[]): Promise<boolean> {
  try {
    const res = await fetch(`${RTDB_BASE}/payments.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payments)
    });
    if (res.ok) {
      touchCloudMeta('payments');
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

/**
 * Fetch Expenses from Cloud RTDB.
 */
export async function fetchCloudExpenses(): Promise<ExpenseRecord[] | null> {
  try {
    const res = await fetch(`${RTDB_BASE}/expenses.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data) return null;
    return Array.isArray(data) ? data.filter(Boolean) : Object.values(data);
  } catch {
    return null;
  }
}

export async function saveCloudExpenses(expenses: ExpenseRecord[]): Promise<boolean> {
  try {
    const res = await fetch(`${RTDB_BASE}/expenses.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(expenses)
    });
    if (res.ok) {
      touchCloudMeta('expenses');
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

/**
 * Fetch Revenue from Cloud RTDB.
 */
export async function fetchCloudRevenue(): Promise<RevenueRecord[] | null> {
  try {
    const res = await fetch(`${RTDB_BASE}/revenue.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data) return null;
    return Array.isArray(data) ? data.filter(Boolean) : Object.values(data);
  } catch {
    return null;
  }
}

export async function saveCloudRevenue(revenue: RevenueRecord[]): Promise<boolean> {
  try {
    const res = await fetch(`${RTDB_BASE}/revenue.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(revenue)
    });
    if (res.ok) {
      touchCloudMeta('revenue');
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

/**
 * Fetch all ERP collections in parallel for instant synchronization.
 */
export async function syncAllCloudData() {
  const [students, clients, staff, regs, payments, expenses, revenue] = await Promise.all([
    fetchCloudStudents().catch(() => null),
    fetchCloudClients().catch(() => null),
    fetchCloudStaff().catch(() => null),
    fetchCloudRegistrations().catch(() => null),
    fetchCloudPayments().catch(() => null),
    fetchCloudExpenses().catch(() => null),
    fetchCloudRevenue().catch(() => null)
  ]);

  return {
    students,
    clients,
    staff,
    registrations: regs,
    payments,
    expenses,
    revenue,
    syncedAt: Date.now()
  };
}

/**
 * Internal helper to update metadata timestamp in Cloud RTDB.
 */
async function touchCloudMeta(entity: string) {
  try {
    await fetch(`${RTDB_BASE}/meta.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lastSync: Date.now(),
        lastUpdatedEntity: entity,
        syncOrigin: CLIENT_SESSION_ID,
        syncedBy: 'admin@atideto.in'
      })
    });
  } catch { /* ignore */ }
}

async function fetchDeltaEntity(entity?: string) {
  switch (entity) {
    case 'students':
      return { students: await fetchCloudStudents().catch(() => null) };
    case 'clients':
      return { clients: await fetchCloudClients().catch(() => null) };
    case 'staff':
      return { staff: await fetchCloudStaff().catch(() => null) };
    case 'registrations':
      return { registrations: await fetchCloudRegistrations().catch(() => null) };
    case 'payments':
      return { payments: await fetchCloudPayments().catch(() => null) };
    case 'expenses':
      return { expenses: await fetchCloudExpenses().catch(() => null) };
    case 'revenue':
      return { revenue: await fetchCloudRevenue().catch(() => null) };
    default:
      return syncAllCloudData();
  }
}

/**
 * Live Cloud Sync listener:
 * Polls every 30s only while visible and skips self-originated updates.
 * Fetches only the changed collection when remote changes are detected.
 */
export function subscribeToCloudSync(onSync: (data: any) => void) {
  if (typeof window === 'undefined') return () => {};

  let lastKnownSync: number | null = null;
  let isChecking = false;
  let lastCheckTime = 0;

  const checkForUpdates = async () => {
    if (document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (isChecking || (now - lastCheckTime < 12000)) return;
    lastCheckTime = now;
    isChecking = true;
    try {
      const metaRes = await fetch(`${RTDB_BASE}/meta.json?_t=${Date.now()}`, { cache: 'no-store' });
      if (metaRes.ok) {
        const meta: CloudMeta = await metaRes.json();
        if (meta && meta.lastSync) {
          if (lastKnownSync === null) {
            lastKnownSync = meta.lastSync;
            return;
          }
          if (meta.lastSync > lastKnownSync) {
            lastKnownSync = meta.lastSync;
            if (meta.syncOrigin === CLIENT_SESSION_ID) {
              return;
            }
            const freshData = await fetchDeltaEntity(meta.lastUpdatedEntity);
            onSync(freshData);
          }
        }
      }
    } catch {
      // Ignore background transient network hiccups
    } finally {
      isChecking = false;
    }
  };

  checkForUpdates();

  const interval = setInterval(checkForUpdates, 30000);

  const handleFocus = () => {
    if (document.visibilityState === 'visible') {
      checkForUpdates();
    }
  };

  window.addEventListener('focus', handleFocus);
  document.addEventListener('visibilitychange', handleFocus);

  return () => {
    clearInterval(interval);
    window.removeEventListener('focus', handleFocus);
    document.removeEventListener('visibilitychange', handleFocus);
  };
}

/**
 * Sanitize an email address for use as a Firebase Realtime Database node key.
 */
export function encodeEmailKey(email: string): string {
  return (email || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
}

/**
 * Save user credentials and account details to Cloud RTDB.
 * Enables login from any device or phone even when MySQL is offline.
 */
export async function saveCloudUser(userData: {
  email: string;
  name?: string;
  password?: string;
  role?: string;
  uid?: string;
  studentId?: string;
}): Promise<boolean> {
  const cleanEmail = (userData.email || '').toLowerCase().trim();
  if (!cleanEmail) return false;
  const key = encodeEmailKey(cleanEmail);

  try {
    const existing = await fetchCloudUser(cleanEmail);
    const updated = {
      ...(existing || {}),
      email: cleanEmail,
      name: userData.name || existing?.name || cleanEmail.split('@')[0],
      role: userData.role || existing?.role || (cleanEmail.endsWith('@atideto.in') ? 'admin' : 'student'),
      uid: userData.uid || existing?.uid || `usr-${Date.now()}`,
      ...(userData.password ? { password: userData.password } : {}),
      ...(userData.studentId ? { studentId: userData.studentId } : {}),
      updatedAt: Date.now()
    };

    const res = await fetch(`${RTDB_BASE}/users/${key}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated)
    });
    return res.ok;
  } catch (err) {
    console.warn('[CloudSync] saveCloudUser error:', err);
    return false;
  }
}

/**
 * Retrieve user record from Cloud RTDB by email.
 */
export async function fetchCloudUser(email: string): Promise<any | null> {
  const cleanEmail = (email || '').toLowerCase().trim();
  if (!cleanEmail) return null;
  const key = encodeEmailKey(cleanEmail);
  try {
    const res = await fetch(`${RTDB_BASE}/users/${key}.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Save active OTP to Cloud RTDB for multi-instance stateless verification.
 */
export async function saveCloudOtp(email: string, otp: string, expiresAt: number): Promise<boolean> {
  const cleanEmail = (email || '').toLowerCase().trim();
  if (!cleanEmail || !otp) return false;
  const key = encodeEmailKey(cleanEmail);
  try {
    const res = await fetch(`${RTDB_BASE}/otps/${key}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: otp,
        expires: expiresAt,
        verified: false,
        createdAt: Date.now()
      })
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Verify OTP against Cloud RTDB.
 */
export async function verifyCloudOtp(email: string, otp: string): Promise<boolean> {
  const cleanEmail = (email || '').toLowerCase().trim();
  if (!cleanEmail || !otp) return false;
  const key = encodeEmailKey(cleanEmail);
  try {
    const res = await fetch(`${RTDB_BASE}/otps/${key}.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data) return false;
    const isValid = String(data.code).trim() === String(otp).trim() && Date.now() <= data.expires;
    if (isValid) {
      await fetch(`${RTDB_BASE}/otps/${key}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verified: true })
      });
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

/**
 * Delete OTP after successful password reset.
 */
export async function deleteCloudOtp(email: string): Promise<boolean> {
  const cleanEmail = (email || '').toLowerCase().trim();
  if (!cleanEmail) return false;
  const key = encodeEmailKey(cleanEmail);
  try {
    const res = await fetch(`${RTDB_BASE}/otps/${key}.json`, { method: 'DELETE' });
    return res.ok;
  } catch {
    return false;
  }
}

