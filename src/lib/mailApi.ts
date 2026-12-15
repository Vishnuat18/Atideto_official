import { getAuthHeaders } from './authToken';

const API_BASE = ((import.meta.env?.VITE_API_BASE_URL as string) || (import.meta.env?.VITE_API_URL as string) || '/api').replace(/\/+$/, '');
const MAIL_BASE = `${API_BASE}/mail`;

export type MailBlockType = 'text' | 'image' | 'button' | 'video' | 'document' | 'divider';

export interface MailBlock {
  id?: string;
  type: MailBlockType;
  heading?: string;
  body?: string;
  align?: 'left' | 'center' | 'right';
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  url?: string;
  alt?: string;
  caption?: string;
  linkUrl?: string;
  width?: number;
  text?: string;
  style?: 'primary' | 'secondary' | 'outline';
  videoUrl?: string;
  thumbnailUrl?: string;
  title?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
}

export interface MailContent {
  blocks: MailBlock[];
}

export interface MailAudience {
  categories: string[];
  filters: {
    studentDepartment?: string;
    studentCourse?: string;
    studentGradYear?: string;
    studentBatch?: string;
    studentStatus?: string;
    staffDepartment?: string;
    staffRole?: string;
    staffStatus?: string;
  };
  selectionMode: 'all' | 'manual';
  includedEmails: string[];
  excludedEmails: string[];
  extraEmails: string[];
}

export type MailCampaignStatus = 'draft' | 'queued' | 'sending' | 'sent' | 'partial' | 'failed' | 'scheduled' | 'cancelled';

export interface MailCampaign {
  id: number;
  campaignCode: string;
  campaignName: string;
  subject: string;
  category: string;
  status: MailCampaignStatus;
  recipientCount: number;
  selectedCategories: string[];
  filters: Record<string, string>;
  createdBy: string;
  createdAt: string | null;
  updatedAt: string | null;
  queuedAt: string | null;
  sentAt: string | null;
  lastError: string;
  content?: MailContent;
  audience?: MailAudience | null;
  generatedHtml?: string;
  generatedText?: string;
}

export interface MailRecipient {
  id?: number;
  recipientType: string;
  recipientRef: string;
  name: string;
  email: string;
  department: string;
  roleOrCourse: string;
  batch: string;
  status?: string;
  providerMessageId?: string;
  errorMessage?: string;
  attempts?: number;
  sentAt?: string | null;
  lastAttemptAt?: string | null;
}

export interface MailStatusCounts {
  pending: number;
  queued: number;
  sending: number;
  accepted: number;
  failed: number;
  skipped: number;
  unsubscribed: number;
  retryableFailed: number;
}

export interface MailStats {
  sentCampaigns: number;
  sentRecipients: number;
  drafts: number;
  activeCampaigns: number;
  failedCampaigns: number;
  acceptedEmails: number;
  recentSent: MailCampaign[];
}

export interface MailAsset {
  id: string;
  url: string;
  fileName: string;
  mimeType: string;
  size: number;
}

export interface RecipientFilters {
  studentDepartments: string[];
  studentCourses: string[];
  studentGradYears: string[];
  studentBatches: string[];
  studentStatuses: string[];
  staffDepartments: string[];
  staffRoles: string[];
  staffStatuses: string[];
}

export class MailApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'MailApiError';
    this.status = status;
  }
}

async function mailRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; query?: Record<string, string | number | undefined | null> } = {}
): Promise<T> {
  const params = new URLSearchParams();
  Object.entries(options.query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value) !== '') params.set(key, String(value));
  });
  const queryString = params.toString();
  const url = `${MAIL_BASE}${path}${queryString ? `?${queryString}` : ''}`;
  const method = options.method || 'GET';
  const headers = getAuthHeaders(options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined);

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {})
    });
  } catch {
    throw new MailApiError('Cannot reach the Atideto API. Start the backend server or check the API URL.', 0);
  }

  const text = await response.text();
  let data: { success?: boolean; error?: string; message?: string } = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text.slice(0, 300) };
    }
  }

  if (!response.ok || data.success === false) {
    throw new MailApiError(
      data.error || data.message || `Mail request failed (${response.status}).`,
      response.status
    );
  }
  return data as T;
}

export interface SendOfferLetterPayload {
  studentName: string;
  email: string;
  collegeName?: string;
  domain: string;
  duration?: string;
  startDate?: string;
  endDate?: string;
  mode?: string;
  offerLetterNo: string;
  issueDate?: string;
  salutation?: string;
  subject?: string;
  message?: string;
  pdfBase64: string;
  pdfFilename: string;
}

export const mailApi = {
  getStats: () => mailRequest<{ success: true; stats: MailStats }>('/stats'),

  getProviderStatus: (options?: { verify?: boolean }) =>
    mailRequest<{
      success: true;
      provider: {
        configured: boolean;
        provider?: string;
        host: string;
        port: number | null;
        from: string;
        user?: string;
        mode: string;
        verified?: boolean;
        verifyError?: string;
      };
    }>('/provider-status', {
      query: options?.verify ? { verify: 'true' } : undefined
    }),

  sendOfferLetter: (payload: SendOfferLetterPayload) =>
    mailRequest<{
      success: true;
      email: string;
      offerLetterNo: string;
      messageId: string;
      response: string;
      accepted: number;
      rejected: number;
    }>('/offer-letters/send', {
      method: 'POST',
      body: payload
    }),

  renderPreview: (payload: { subject: string; content: MailContent }) =>
    mailRequest<{ success: true; html: string; text: string }>('/render', { method: 'POST', body: payload }),

  uploadAsset: (file: File, onProgress?: (percent: number) => void) =>
    new Promise<MailAsset>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${MAIL_BASE}/assets?fileName=${encodeURIComponent(file.name)}`, true);
      xhr.timeout = 120000;
      const headers = getAuthHeaders();
      Object.entries(headers).forEach(([key, value]) => xhr.setRequestHeader(key, value));
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0 && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
      xhr.onload = () => {
        let data: { success?: boolean; error?: string; asset?: MailAsset } = {};
        try {
          data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
        } catch {
          data = { error: xhr.responseText.slice(0, 300) };
        }
        if (xhr.status >= 200 && xhr.status < 300 && data.success !== false && data.asset) {
          resolve(data.asset);
          return;
        }
        reject(new MailApiError(data.error || `Upload failed (${xhr.status}).`, xhr.status));
      };
      xhr.onerror = () => reject(new MailApiError('Cannot reach the API for upload. Check the backend server.', 0));
      xhr.ontimeout = () => reject(new MailApiError('Upload timed out. Try a smaller file or check your connection.', 0));
      xhr.send(file);
    }),

  getRecipientFilters: () =>
    mailRequest<{ success: true; filters: RecipientFilters }>('/recipient-filters'),

  resolveRecipients: (audience: MailAudience) =>
    mailRequest<{
      success: true;
      total: number;
      byCategory: Record<string, number>;
      sample: MailRecipient[];
      audience: MailAudience;
    }>('/recipients/resolve', { method: 'POST', body: { audience } }),

  listRecipients: (
    audience: MailAudience,
    options: { search?: string; page?: number; pageSize?: number } = {}
  ) =>
    mailRequest<{
      success: true;
      recipients: MailRecipient[];
      total: number;
      page: number;
      pageSize: number;
      byCategory: Record<string, number>;
    }>('/recipients', {
      query: {
        categories: audience.categories.join(','),
        excludedEmails: audience.excludedEmails.join(','),
        extraEmails: audience.extraEmails.join(','),
        search: options.search,
        page: options.page || 1,
        pageSize: options.pageSize || 25,
        ...audience.filters
      }
    }),

  listCampaigns: (options: { status?: string; search?: string; page?: number; pageSize?: number } = {}) =>
    mailRequest<{ success: true; campaigns: MailCampaign[]; total: number; page: number; pageSize: number }>('/campaigns', {
      query: options
    }),

  getCampaign: (id: number) =>
    mailRequest<{
      success: true;
      campaign: MailCampaign;
      status: { counts: MailStatusCounts; total: number; remaining: number };
    }>(`/campaigns/${id}`),

  createCampaign: (payload: {
    campaignName: string;
    subject: string;
    category: string;
    content: MailContent;
    audience: MailAudience;
  }) => mailRequest<{ success: true; campaign: MailCampaign }>('/campaigns', { method: 'POST', body: payload }),

  updateCampaign: (
    id: number,
    payload: Partial<{
      campaignName: string;
      subject: string;
      category: string;
      content: MailContent;
      audience: MailAudience;
    }>
  ) => mailRequest<{ success: true; campaign: MailCampaign }>(`/campaigns/${id}`, { method: 'PUT', body: payload }),

  deleteCampaign: (id: number) =>
    mailRequest<{ success: true }>(`/campaigns/${id}`, { method: 'DELETE' }),

  duplicateCampaign: (id: number) =>
    mailRequest<{ success: true; campaign: MailCampaign }>(`/campaigns/${id}/duplicate`, { method: 'POST' }),

  getCampaignStatus: (id: number) =>
    mailRequest<{
      success: true;
      campaignStatus: MailCampaignStatus;
      recipientCount: number;
      counts: MailStatusCounts;
      total: number;
      remaining: number;
    }>(`/campaigns/${id}/status`),

  getCampaignRecipients: (
    id: number,
    options: { status?: string; page?: number; pageSize?: number } = {}
  ) =>
    mailRequest<{
      success: true;
      recipients: MailRecipient[];
      total: number;
      page: number;
      pageSize: number;
    }>(`/campaigns/${id}/recipients`, { query: options }),

  retryFailed: (id: number) =>
    mailRequest<{ success: true; queued: number }>(`/campaigns/${id}/retry-failed`, { method: 'POST' }),

  sendCampaign: (id: number, payload: { audience: MailAudience; idempotencyKey?: string }) =>
    mailRequest<{
      success: true;
      campaign: MailCampaign;
      queued: number;
      byCategory: Record<string, number>;
      message: string;
    }>(`/campaigns/${id}/send`, { method: 'POST', body: payload }),

  sendTest: (payload: { subject?: string; content?: MailContent }) =>
    mailRequest<{ success: true; messageId: string; response: string; accepted: number; rejected: number }>('/test', {
      method: 'POST',
      body: payload
    })
};
