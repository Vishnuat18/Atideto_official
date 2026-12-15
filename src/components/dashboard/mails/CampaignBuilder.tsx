import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlertCircle,
  Bold,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  GripVertical,
  Image as ImageIcon,
  Italic,
  Layers,
  Link as LinkIcon,
  Loader2,
  Mail,
  UploadCloud,
  Minus,
  Monitor,
  MoveDown,
  MoveUp,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Underline,
  Users,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import {
  mailApi,
  type MailAudience,
  type MailBlock,
  type MailBlockType,
  type MailCampaign,
  type MailContent,
  type MailRecipient,
  type RecipientFilters
} from '@/lib/mailApi';


interface CampaignBuilderProps {
  initialCampaign: MailCampaign | null;
  onCancel: () => void;
  onSaved: (campaign: MailCampaign) => void;
  onCompleted: (campaignId: number) => void;
}

const CATEGORY_OPTIONS = [
  { value: 'festival', label: 'Festival Greeting' },
  { value: 'announcement', label: 'Announcement' },
  { value: 'invitation', label: 'Invitation' },
  { value: 'academic', label: 'Academic Update' },
  { value: 'placement', label: 'Placement / Career' },
  { value: 'general', label: 'General' },
  { value: 'custom', label: 'Custom' }
];

const RECIPIENT_CATEGORIES = [
  { value: 'students', label: 'Students', description: 'Student roster from MySQL' },
  { value: 'administrators', label: 'Administrators', description: 'Admin accounts from users' },
  { value: 'employees', label: 'Employees', description: 'Founders and staff members' },
  { value: 'all', label: 'Everyone', description: 'Students, admins, and employees' }
];

const STEP_LABELS = ['Details', 'Recipients', 'Content', 'Review & Send'];

const inputClass =
  'w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs font-medium text-[#0F172A] outline-none transition focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/10';
const labelClass = 'block text-[10.5px] font-extrabold uppercase tracking-wider text-[#64748B] mb-1.5';
const smallButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[10.5px] font-bold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-40';

type AssetKind = 'image' | 'video' | 'document';
type VariableAudience = 'all' | 'students' | 'staff';

interface MailVariable {
  token: string;
  label: string;
  description: string;
  audience: VariableAudience;
}

const MAIL_VARIABLES: MailVariable[] = [
  { token: 'name', label: 'Full name', description: 'Recipient full name', audience: 'all' },
  { token: 'first_name', label: 'First name', description: 'Recipient first name', audience: 'all' },
  { token: 'last_name', label: 'Last name', description: 'Recipient last name', audience: 'all' },
  { token: 'email', label: 'Email', description: 'Recipient email address', audience: 'all' },
  { token: 'department', label: 'Department', description: 'Student or staff department', audience: 'all' },
  { token: 'course', label: 'Course', description: 'Student course', audience: 'students' },
  { token: 'batch', label: 'Batch', description: 'Student batch', audience: 'students' },
  { token: 'role', label: 'Role', description: 'Administrator or employee role', audience: 'staff' },
  { token: 'recipient_type', label: 'Recipient type', description: 'Student, Administrator, or Employee', audience: 'all' }
];

const PREVIEW_VARIABLES: Record<string, string> = {
  name: 'Kiran Patil',
  first_name: 'Kiran',
  last_name: 'Patil',
  email: 'kiran.patil@example.com',
  department: 'Computer Science',
  course: 'B.Tech CSE',
  batch: '2026',
  role: 'Administrator',
  recipient_type: 'Student'
};

function availableVariablesFor(categories: string[]) {
  const wantsAll = categories.includes('all');
  const wantsStudents = wantsAll || categories.includes('students');
  const wantsStaff = wantsAll || categories.includes('administrators') || categories.includes('employees');
  return MAIL_VARIABLES.filter((variable) => {
    if (variable.audience === 'all') return true;
    if (variable.audience === 'students') return wantsStudents;
    return wantsStaff;
  });
}

function previewWithVariables(value: string) {
  return value.replace(/\$\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}/g, (match, token: string) => (
    PREVIEW_VARIABLES[token] ?? match
  ));
}

const ASSET_RULES: Record<AssetKind, { extensions: string[]; accept: string; maxBytes: number; hint: string }> = {
  image: {
    extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'],
    accept: 'image/png,image/jpeg,image/gif,image/webp',
    maxBytes: 10 * 1024 * 1024,
    hint: 'PNG, JPG, GIF or WebP - max 10 MB'
  },
  video: {
    extensions: ['mp4', 'webm', 'mov', 'm4v'],
    accept: 'video/mp4,video/webm,video/quicktime,video/x-m4v',
    maxBytes: 25 * 1024 * 1024,
    hint: 'MP4, WebM or MOV - max 25 MB'
  },
  document: {
    extensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'zip', 'rtf', 'odt', 'ods', 'odp'],
    accept: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rtf,.odt,.ods,.odp',
    maxBytes: 25 * 1024 * 1024,
    hint: 'PDF, Word, Excel, PowerPoint, TXT, CSV or ZIP - max 25 MB'
  }
};

function formatBytes(bytes: number) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function uploadErrorMessage(error: unknown) {
  const code = String((error as { code?: string })?.code || '');
  if (code.includes('unauthorized')) {
    return 'Upload was blocked by Firebase Storage rules. Allow authenticated writes to mail/campaign-assets.';
  }
  if (code.includes('quota')) return 'Firebase Storage quota has been exceeded.';
  if (error instanceof Error && error.message) return error.message;
  return 'The file could not be uploaded. Please try again.';
}

async function optimizeImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxDimension = Math.max(bitmap.width, bitmap.height);
    const scale = Math.min(1, 1600 / maxDimension);
    if (scale === 1 && file.size <= 500 * 1024) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      bitmap.close();
      return file;
    }
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob || blob.size >= file.size) return file;
    return new File(
      [blob],
      `${file.name.replace(/\.[^.]+$/, '') || 'image'}.jpg`,
      { type: 'image/jpeg', lastModified: Date.now() }
    );
  } catch {
    return file;
  }
}

function AssetUpload({
  kind,
  label,
  onUploaded
}: {
  kind: AssetKind;
  label: string;
  onUploaded: (url: string, file: File) => void;
}) {
  const rules = ASSET_RULES[kind];
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadedName, setUploadedName] = useState('');

  const handleFile = (file: File) => {
    const extension = String(file.name.split('.').pop() || '').toLowerCase();
    if (!rules.extensions.includes(extension)) {
      toast.error(`Unsupported file type. Use ${rules.extensions.map((item) => `.${item}`).join(', ')}.`);
      return;
    }
    if (file.size > rules.maxBytes) {
      toast.error(`${file.name} is too large. Maximum size is ${formatBytes(rules.maxBytes)}.`);
      return;
    }

    setUploading(true);
    setProgress(0);
    setUploadedName('');

    void (async () => {
      try {
        const prepared = kind === 'image' ? await optimizeImageForUpload(file) : file;
        const asset = await mailApi.uploadAsset(prepared, setProgress);
        setUploadedName(file.name);
        onUploaded(asset.url, prepared);
        toast.success(`${file.name} uploaded.`);
      } catch (error) {
        toast.error(uploadErrorMessage(error));
      } finally {
        setUploading(false);
        setProgress(0);
      }
    })();
  };

  return (
    <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-2.5">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="inline-flex items-center gap-2 rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-[10.5px] font-extrabold text-[#0052FF] hover:bg-[#EFF6FF] disabled:opacity-60"
      >
        {uploading ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
        {uploading ? `Uploading ${progress}%` : label}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={rules.accept}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) handleFile(file);
        }}
      />
      <p className="mt-1.5 text-[10px] font-medium text-[#64748B]">
        {uploadedName ? (
          <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
            <CheckCircle2 size={11} /> {uploadedName} uploaded
          </span>
        ) : (
          rules.hint
        )}
      </p>
      {uploading ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#E2E8F0]">
          <div className="h-full rounded-full bg-[#0052FF] transition-all" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
    </div>
  );
}

function VariablePicker({
  variables,
  onInsert
}: {
  variables: MailVariable[];
  onInsert: (token: string) => void;
}) {
  if (variables.length === 0) return null;
  return (
    <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] p-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
        <Sparkles size={12} /> Insert recipient variable
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {variables.map((variable) => (
          <button
            key={variable.token}
            type="button"
            title={variable.description}
            onClick={() => onInsert(`\${${variable.token}}`)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-white px-2 py-1 text-[10px] font-bold text-[#1D4ED8] hover:bg-[#DBEAFE]"
          >
            {variable.label}
            <span className="font-mono text-[9px] text-[#64748B]">{`\${${variable.token}}`}</span>
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] font-medium text-[#64748B]">
        Click a variable to insert it into the body at your cursor. Each recipient receives their own value.
      </p>
    </div>
  );
}

function makeBlock(type: MailBlockType): MailBlock {
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `block-${Date.now()}`;
  if (type === 'text') {
    return {
      id,
      type,
      heading: 'Your heading',
      body: 'Write your message here. Line breaks are preserved and all content is safely escaped.',
      align: 'left',
      fontSize: 16,
      color: '#334155'
    };
  }
  if (type === 'image') {
    return { id, type, url: '', alt: 'Atideto update', caption: '', align: 'center', width: 560 };
  }
  if (type === 'button') {
    return { id, type, text: 'Learn More', url: 'https://www.atideto.in', style: 'primary', align: 'center' };
  }
  if (type === 'video') {
    return { id, type, title: 'Watch our latest update', videoUrl: '', thumbnailUrl: '', align: 'center' };
  }
  if (type === 'document') {
    return { id, type, title: 'Campaign document', text: 'Download document', url: '', align: 'center' };
  }
  return { id, type, color: '#E2E8F0' };
}

function blockTypeLabel(type: MailBlockType) {
  if (type === 'text') return 'Text';
  if (type === 'image') return 'Image';
  if (type === 'button') return 'Button';
  if (type === 'video') return 'Video';
  if (type === 'document') return 'Document';
  return 'Divider';
}

function iconForBlock(type: MailBlockType) {
  if (type === 'text') return <Type size={14} />;
  if (type === 'image') return <ImageIcon size={14} />;
  if (type === 'button') return <LinkIcon size={14} />;
  if (type === 'video') return <Play size={14} />;
  if (type === 'document') return <FileText size={14} />;
  return <Minus size={14} />;
}

function normalizeInitialContent(campaign: MailCampaign | null): MailContent {
  const blocks = campaign?.content?.blocks;
  if (Array.isArray(blocks) && blocks.length > 0) {
    return { blocks: blocks.map((block) => ({ ...block, id: block.id || `existing-${Math.random().toString(36).slice(2)}` })) };
  }
  return {
    blocks: [
      {
        id: 'welcome-text',
        type: 'text',
        heading: 'Hello from Atideto Technologies',
        body: 'We are excited to share this update with you.',
        align: 'left',
        fontSize: 16,
        color: '#334155'
      },
      {
        id: 'welcome-button',
        type: 'button',
        text: 'Visit Atideto',
        url: 'https://www.atideto.in',
        style: 'primary',
        align: 'center'
      }
    ]
  };
}

function normalizeInitialAudience(campaign: MailCampaign | null): MailAudience {
  const source = campaign?.audience;
  return {
    categories: source?.categories?.length ? source.categories : ['students'],
    filters: source?.filters || {},
    selectionMode: source?.selectionMode === 'manual' ? 'manual' : 'all',
    includedEmails: source?.includedEmails || [],
    excludedEmails: source?.excludedEmails || [],
    extraEmails: source?.extraEmails || []
  };
}

export default function CampaignBuilder({ initialCampaign, onCancel, onSaved, onCompleted }: CampaignBuilderProps) {
  const [step, setStep] = useState(1);
  const [campaignId, setCampaignId] = useState<number | null>(initialCampaign?.id || null);
  const [campaignName, setCampaignName] = useState(initialCampaign?.campaignName || '');
  const [subject, setSubject] = useState(initialCampaign?.subject || '');
  const [category, setCategory] = useState(initialCampaign?.category || 'announcement');
  const [content, setContent] = useState<MailContent>(() => normalizeInitialContent(initialCampaign));
  const [audience, setAudience] = useState<MailAudience>(() => normalizeInitialAudience(initialCampaign));
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewText, setPreviewText] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [providerConfigured, setProviderConfigured] = useState<boolean | null>(null);
  const [providerHint, setProviderHint] = useState('');
  const [filters, setFilters] = useState<RecipientFilters | null>(null);
  const [resolved, setResolved] = useState<{ total: number; byCategory: Record<string, number>; sample: MailRecipient[] }>({
    total: 0,
    byCategory: {},
    sample: []
  });
  const [resolving, setResolving] = useState(false);
  const [recipientCountError, setRecipientCountError] = useState('');
  const [recipientListError, setRecipientListError] = useState('');
  const [recipientRefresh, setRecipientRefresh] = useState(0);
  const [recipientRows, setRecipientRows] = useState<MailRecipient[]>([]);
  const [recipientTotal, setRecipientTotal] = useState(0);
  const [recipientPage, setRecipientPage] = useState(1);
  const [recipientPageSize] = useState(25);
  const [recipientSearch, setRecipientSearch] = useState('');
  const [debouncedRecipientSearch, setDebouncedRecipientSearch] = useState('');
  const [recipientLoading, setRecipientLoading] = useState(false);
  const [extraEmailInput, setExtraEmailInput] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const textAreaRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const manualSet = useMemo(() => new Set(audience.includedEmails), [audience.includedEmails]);
  const extraSet = useMemo(() => new Set(audience.extraEmails), [audience.extraEmails]);
  const availableVariables = useMemo(() => availableVariablesFor(audience.categories), [audience.categories]);

  const selectedRecipientCount = audience.selectionMode === 'manual'
    ? new Set([...audience.includedEmails, ...audience.extraEmails]).size
    : resolved.total;
  const recipientPages = Math.max(1, Math.ceil(recipientTotal / recipientPageSize));
  const categoryCount = (value: string) => {
    if (value === 'all') return audience.categories.includes('all') ? resolved.total : undefined;
    return resolved.byCategory[value];
  };

  useEffect(() => {
    mailApi
      .getProviderStatus()
      .then((res) => {
        setProviderConfigured(res.provider.configured);
        setProviderHint(
          res.provider.configured
            ? `${res.provider.from} via Zoho Mail (${res.provider.host}:${res.provider.port})`
            : 'Add your Zoho Mail SMTP_USER, SMTP_PASS, and SMTP_HOST on the server.'
        );
      })
      .catch(() => setProviderConfigured(null));
    mailApi
      .getRecipientFilters()
      .then((res) => setFilters(res.filters))
      .catch(() => setFilters(null));
  }, []);

  useEffect(() => {
    if (step !== 3 && step !== 4) return;
    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewError('');
      try {
        const res = await mailApi.renderPreview({ subject: subject || campaignName || 'Atideto update', content });
        setPreviewHtml(res.html);
        setPreviewText(res.text);
      } catch (err) {
        setPreviewError(err instanceof Error ? err.message : 'Preview could not be generated.');
      } finally {
        setPreviewLoading(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [step, subject, campaignName, content]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setResolving(true);
      setRecipientCountError('');
      try {
        const res = await mailApi.resolveRecipients({
          categories: audience.categories,
          filters: audience.filters,
          selectionMode: 'all',
          includedEmails: [],
          excludedEmails: audience.excludedEmails,
          extraEmails: audience.extraEmails
        });
        if (cancelled) return;
        setResolved({ total: res.total, byCategory: res.byCategory, sample: res.sample });
      } catch (err) {
        if (cancelled) return;
        setResolved({ total: 0, byCategory: {}, sample: [] });
        setRecipientCountError(err instanceof Error ? err.message : 'Unable to calculate recipients.');
      } finally {
        if (!cancelled) setResolving(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [audience.categories, audience.filters, audience.excludedEmails, audience.extraEmails, recipientRefresh]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedRecipientSearch(recipientSearch.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [recipientSearch]);

  useEffect(() => {
    if (audience.selectionMode !== 'manual') return;
    let cancelled = false;
    setRecipientLoading(true);
    setRecipientListError('');
    mailApi
      .listRecipients(
        {
          categories: audience.categories,
          filters: audience.filters,
          selectionMode: 'all',
          includedEmails: [],
          excludedEmails: audience.excludedEmails,
          extraEmails: audience.extraEmails
        },
        { search: debouncedRecipientSearch, page: recipientPage, pageSize: recipientPageSize }
      )
      .then((res) => {
        if (cancelled) return;
        setRecipientRows(res.recipients);
        setRecipientTotal(res.total);
      })
      .catch((err) => {
        if (cancelled) return;
        setRecipientRows([]);
        setRecipientTotal(0);
        setRecipientListError(err instanceof Error ? err.message : 'Unable to load recipients.');
      })
      .finally(() => {
        if (!cancelled) setRecipientLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [audience.selectionMode, audience.categories, audience.filters, audience.excludedEmails, audience.extraEmails, debouncedRecipientSearch, recipientPage, recipientPageSize, recipientRefresh]);

  useEffect(() => {
    setRecipientPage(1);
  }, [audience.categories, audience.filters, debouncedRecipientSearch, audience.selectionMode]);

  useEffect(() => {
    if (recipientPage > recipientPages) setRecipientPage(recipientPages);
  }, [recipientPage, recipientPages]);

  const hasContent = useMemo(
    () =>
      content.blocks.some((block) => {
        if (block.type === 'text') return Boolean(String(block.heading || '').trim() || String(block.body || '').trim());
        if (block.type === 'image') return Boolean(block.url);
        if (block.type === 'button') return Boolean(block.text && block.url);
        if (block.type === 'video') return Boolean(block.videoUrl);
        if (block.type === 'document') return Boolean(block.url);
        return true;
      }),
    [content.blocks]
  );

  const updateBlock = (index: number, patch: Partial<MailBlock>) => {
    setContent((current) => ({
      blocks: current.blocks.map((block, blockIndex) => (blockIndex === index ? { ...block, ...patch } : block))
    }));
  };

  const insertBodyVariable = (index: number, block: MailBlock, token: string) => {
    const key = `${block.id || index}:body`;
    const element = textAreaRefs.current.get(key);
    const currentValue = block.body || '';
    const start = element?.selectionStart ?? currentValue.length;
    const end = element?.selectionEnd ?? start;
    const nextValue = `${currentValue.slice(0, start)}${token}${currentValue.slice(end)}`;
    updateBlock(index, { body: nextValue });
    window.requestAnimationFrame(() => {
      const target = textAreaRefs.current.get(key);
      if (!target) return;
      const caret = start + token.length;
      target.focus();
      target.setSelectionRange(caret, caret);
    });
  };

  const addBlock = (type: MailBlockType) => {
    setContent((current) => ({ blocks: [...current.blocks, makeBlock(type)] }));
  };

  const removeBlock = (index: number) => {
    setContent((current) => ({ blocks: current.blocks.filter((_, blockIndex) => blockIndex !== index) }));
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    setContent((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.blocks.length) return current;
      const blocks = [...current.blocks];
      [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
      return { blocks };
    });
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex === null || dragIndex === targetIndex) return;
    setContent((current) => {
      const blocks = [...current.blocks];
      const [moved] = blocks.splice(dragIndex, 1);
      blocks.splice(targetIndex, 0, moved);
      return { blocks };
    });
    setDragIndex(null);
  };

  const setCategorySelection = (value: string) => {
    setAudience((current) => {
      let categories: string[];
      if (value === 'all') categories = ['all'];
      else {
        const withoutAll = current.categories.filter((item) => item !== 'all');
        categories = withoutAll.includes(value)
          ? withoutAll.filter((item) => item !== value)
          : [...withoutAll, value];
        if (categories.length === 0) categories = ['students'];
      }
      return { ...current, categories, includedEmails: [] };
    });
  };

  const setFilter = (key: keyof MailAudience['filters'], value: string) => {
    setAudience((current) => ({
      ...current,
      filters: { ...current.filters, [key]: value },
      includedEmails: []
    }));
  };

  const setSelectionMode = (mode: 'all' | 'manual') => {
    setAudience((current) => ({ ...current, selectionMode: mode, includedEmails: [] }));
    setRecipientPage(1);
  };

  const toggleRecipient = (email: string) => {
    setAudience((current) => {
      const exists = current.includedEmails.includes(email);
      return {
        ...current,
        includedEmails: exists
          ? current.includedEmails.filter((item) => item !== email)
          : [...current.includedEmails, email]
      };
    });
  };

  const selectVisible = () => {
    setAudience((current) => {
      const merged = new Set(current.includedEmails);
      recipientRows.forEach((row) => {
        if (row.recipientType !== 'additional') merged.add(row.email);
      });
      return { ...current, includedEmails: Array.from(merged) };
    });
  };

  const clearManual = () => {
    setAudience((current) => ({ ...current, includedEmails: [] }));
  };

  const addExtraEmails = () => {
    const candidates = extraEmailInput
      .split(/[\s,;]+/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
    if (candidates.length === 0) return;
    const valid = candidates.filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 320);
    if (valid.length === 0) {
      toast.error('Enter a valid email address.');
      return;
    }
    setAudience((current) => ({
      ...current,
      extraEmails: Array.from(new Set([...current.extraEmails, ...valid]))
    }));
    setExtraEmailInput('');
    if (valid.length !== candidates.length) {
      toast.error(`${candidates.length - valid.length} invalid email address(es) skipped.`);
    } else {
      toast.success(`${valid.length} email address${valid.length === 1 ? '' : 'es'} added.`);
    }
  };

  const removeExtraEmail = (email: string) => {
    setAudience((current) => ({
      ...current,
      extraEmails: current.extraEmails.filter((item) => item !== email)
    }));
  };

  const persist = async (silent = false): Promise<MailCampaign | null> => {
    if (!campaignName.trim()) {
      toast.error('Campaign name is required.');
      setStep(1);
      return null;
    }
    if (!subject.trim()) {
      toast.error('Email subject is required.');
      setStep(1);
      return null;
    }
    setSaving(true);
    try {
      const payload = {
        campaignName: campaignName.trim(),
        subject: subject.trim(),
        category,
        content,
        audience
      };
      const res = campaignId
        ? await mailApi.updateCampaign(campaignId, payload)
        : await mailApi.createCampaign(payload);
      setCampaignId(res.campaign.id);
      onSaved(res.campaign);
      if (!silent) toast.success('Draft saved.');
      return res.campaign;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save campaign.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleNext = async () => {
    if (step === 1 && (!campaignName.trim() || !subject.trim())) {
      toast.error('Add a campaign name and email subject to continue.');
      return;
    }
    if (step === 2 && selectedRecipientCount === 0) {
      toast.error('Select at least one recipient.');
      return;
    }
    if (step === 3 && !hasContent) {
      toast.error('Add at least one content block with visible content.');
      return;
    }
    setStep((value) => Math.min(4, value + 1));
  };

  const handleSend = async () => {
    if (!confirmed) {
      toast.error('Please confirm the final recipient list before sending.');
      return;
    }
    if (providerConfigured !== true) {
      toast.error('Zoho Mail SMTP is not configured. Add your Zoho Mail credentials before sending.');
      return;
    }
    if (selectedRecipientCount === 0) {
      toast.error('No recipients selected.');
      return;
    }
    setSending(true);
    try {
      const saved = await persist(true);
      const id = saved?.id || campaignId;
      if (!id) throw new Error('Campaign could not be saved before sending.');
      const result = await mailApi.sendCampaign(id, {
        audience,
        idempotencyKey: `campaign-${id}-${Date.now()}`
      });
      toast.success(result.message || `Campaign queued for ${result.queued} recipients.`);
      onCompleted(id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to queue campaign.');
    } finally {
      setSending(false);
    }
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    try {
      const res = await mailApi.sendTest({ subject: subject || 'Atideto ERP test', content });
      toast.success(`Test email accepted${res.messageId ? ` (${res.messageId})` : ''}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Test email failed.');
    } finally {
      setSendingTest(false);
    }
  };

  const studentFilters =
    audience.categories.includes('all') || audience.categories.includes('students');
  const staffFilters =
    audience.categories.includes('all') ||
    audience.categories.includes('administrators') ||
    audience.categories.includes('employees');

  return (
    <div className="space-y-5 max-w-7xl mx-auto animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-xl border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
            title="Back to campaigns"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <div className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase tracking-wider text-[#0066FF]">
              <Sparkles size={13} /> Events
              <ChevronRight size={12} className="text-[#94A3B8]" />
              <span className="text-[#64748B]">{campaignId ? 'Edit Draft' : 'New Campaign'}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight mt-0.5">
              {campaignName || 'Untitled Email Campaign'}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => persist()}
            disabled={saving}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Save Draft
          </button>
          <button
            type="button"
            onClick={() => setStep(4)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0A1938] text-white text-xs font-extrabold hover:bg-[#13264f]"
          >
            <Send size={14} /> Review & Send
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-sm">
        <div className="grid grid-cols-4 gap-1">
          {STEP_LABELS.map((label, index) => {
            const number = index + 1;
            const active = step === number;
            const complete = step > number;
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  if (number < step) setStep(number);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-[10.5px] sm:text-xs font-extrabold transition ${
                  active
                    ? 'bg-[#0052FF] text-white shadow-sm'
                    : complete
                      ? 'bg-[#EFF6FF] text-[#0052FF]'
                      : 'text-[#94A3B8]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                    active ? 'bg-white/20' : complete ? 'bg-[#0052FF] text-white' : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  {complete ? <Check size={11} /> : number}
                </span>
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {step === 1 && (
        <div className="grid lg:grid-cols-[1.25fr_0.75fr] gap-5">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-sm space-y-5">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A]">Campaign details</h2>
              <p className="text-[11px] text-[#64748B] mt-0.5">Give this email a clear internal name, subject line, and category.</p>
            </div>
            <div>
              <label className={labelClass}>Campaign name</label>
              <input
                value={campaignName}
                onChange={(event) => setCampaignName(event.target.value)}
                placeholder="e.g. Diwali Greetings 2026"
                className={inputClass}
                maxLength={255}
              />
              <p className="mt-1 text-[10px] text-[#94A3B8]">Internal only. Recipients never see this name.</p>
            </div>
            <div>
              <label className={labelClass}>Email subject</label>
              <input
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="e.g. Warm Diwali wishes from Atideto Technologies"
                className={inputClass}
                maxLength={255}
              />
              <p className="mt-1 text-[10px] text-[#94A3B8]">
                Personalize with variables such as <code className="font-mono text-[#0052FF]">{'${name}'}</code> or <code className="font-mono text-[#0052FF]">{'${first_name}'}</code>.
              </p>
            </div>
            <div>
              <label className={labelClass}>Category</label>
              <select value={category} onChange={(event) => setCategory(event.target.value)} className={inputClass}>
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] p-3.5 text-[11px] text-[#1D4ED8]">
              <div className="flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <p>
                  Mail is sent through the configured Atideto Zoho Mail SMTP account. You will review the exact recipient count before anything is queued.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Mail size={16} className="text-[#0052FF]" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">Subject preview</h3>
            </div>
            <div className="mt-4 rounded-xl border border-[#E2E8F0] overflow-hidden">
              <div className="bg-[#F8FAFC] px-4 py-3 border-b border-[#E2E8F0]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">Inbox subject</p>
                <p className="mt-1 text-xs font-extrabold text-[#0F172A] break-words">
                  {subject ? previewWithVariables(subject) : 'Your email subject will appear here'}
                </p>
              </div>
              <div className="p-4">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#0052FF] text-white flex items-center justify-center text-[10px] font-black">AT</div>
                  <div>
                    <p className="text-[11px] font-bold text-[#0F172A]">Atideto Technologies</p>
                    <p className="text-[10px] text-[#94A3B8]">atidetotechnologies@gmail.com</p>
                  </div>
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-[#64748B]">
                  {content.blocks.find((block) => block.type === 'text')?.body
                    ? previewWithVariables(content.blocks.find((block) => block.type === 'text')?.body || '')
                    : 'Your email content will appear here.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="grid xl:grid-cols-[1.05fr_0.95fr] gap-5">
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A]">Content blocks</h2>
                  <p className="text-[11px] text-[#64748B]">Drag to reorder. The preview updates as you type.</p>
                </div>
                <span className="text-[10px] font-bold text-[#94A3B8]">{content.blocks.length} blocks</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(['text', 'image', 'button', 'video', 'document', 'divider'] as MailBlockType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addBlock(type)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[10.5px] font-bold text-[#475569] hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#0052FF]"
                  >
                    <Plus size={12} /> {blockTypeLabel(type)}
                  </button>
                ))}
              </div>
            </div>

            {content.blocks.map((block, index) => (
              <div
                key={block.id || index}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => handleDrop(index)}
                className={`rounded-2xl border bg-white shadow-sm transition ${
                  dragIndex === index ? 'border-[#0052FF] ring-2 ring-[#0052FF]/10' : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <GripVertical size={14} className="text-[#CBD5E1] cursor-grab" />
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#475569]">
                      {iconForBlock(block.type)} {blockTypeLabel(block.type)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => moveBlock(index, -1)} disabled={index === 0} className="p-1.5 rounded-md text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30" title="Move up">
                      <MoveUp size={13} />
                    </button>
                    <button type="button" onClick={() => moveBlock(index, 1)} disabled={index === content.blocks.length - 1} className="p-1.5 rounded-md text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30" title="Move down">
                      <MoveDown size={13} />
                    </button>
                    <button type="button" onClick={() => removeBlock(index)} className="p-1.5 rounded-md text-[#64748B] hover:bg-red-50 hover:text-red-600" title="Delete block">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div className="p-3.5 space-y-3">
                  {block.type === 'text' && (
                    <>
                      <div>
                        <label className={labelClass}>Heading</label>
                        <input value={block.heading || ''} onChange={(event) => updateBlock(index, { heading: event.target.value })} className={inputClass} maxLength={300} />
                      </div>
                      <div>
                        <label className={labelClass}>Body</label>
                        <textarea
                          ref={(node) => {
                            const key = `${block.id || index}:body`;
                            if (node) textAreaRefs.current.set(key, node);
                            else textAreaRefs.current.delete(key);
                          }}
                          value={block.body || ''}
                          onChange={(event) => updateBlock(index, { body: event.target.value })}
                          className={`${inputClass} min-h-[110px] resize-y`}
                          maxLength={10000}
                          placeholder="Hi ${first_name}, write your message here..."
                        />
                      </div>
                      <VariablePicker
                        variables={availableVariables}
                        onInsert={(token) => insertBodyVariable(index, block, token)}
                      />
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className={labelClass}>Align</label>
                          <select value={block.align || 'left'} onChange={(event) => updateBlock(index, { align: event.target.value as MailBlock['align'] })} className={inputClass}>
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </div>
                        <div>
                          <label className={labelClass}>Font size</label>
                          <input type="number" min={12} max={22} value={block.fontSize || 16} onChange={(event) => updateBlock(index, { fontSize: Number(event.target.value) })} className={inputClass} />
                        </div>
                        <div>
                          <label className={labelClass}>Color</label>
                          <div className="flex items-center gap-1.5">
                            <input type="color" value={block.color || '#334155'} onChange={(event) => updateBlock(index, { color: event.target.value })} className="h-9 w-10 rounded-lg border border-[#E2E8F0] bg-white p-1" />
                            <input value={block.color || '#334155'} onChange={(event) => updateBlock(index, { color: event.target.value })} className={inputClass} maxLength={7} />
                          </div>
                        </div>
                        <div>
                          <label className={labelClass}>Style</label>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => updateBlock(index, { bold: !block.bold })} className={`p-2 rounded-lg border ${block.bold ? 'border-[#0052FF] bg-[#EFF6FF] text-[#0052FF]' : 'border-[#E2E8F0] text-[#64748B]'}`}><Bold size={13} /></button>
                            <button type="button" onClick={() => updateBlock(index, { italic: !block.italic })} className={`p-2 rounded-lg border ${block.italic ? 'border-[#0052FF] bg-[#EFF6FF] text-[#0052FF]' : 'border-[#E2E8F0] text-[#64748B]'}`}><Italic size={13} /></button>
                            <button type="button" onClick={() => updateBlock(index, { underline: !block.underline })} className={`p-2 rounded-lg border ${block.underline ? 'border-[#0052FF] bg-[#EFF6FF] text-[#0052FF]' : 'border-[#E2E8F0] text-[#64748B]'}`}><Underline size={13} /></button>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {block.type === 'image' && (
                    <>
                      <AssetUpload
                        kind="image"
                        label="Upload image from laptop"
                        onUploaded={(url, file) => updateBlock(index, {
                          url,
                          fileName: file.name,
                          fileSize: file.size,
                          mimeType: file.type
                        })}
                      />
                      <div>
                        <label className={labelClass}>Or paste image URL</label>
                        <input value={block.url || ''} onChange={(event) => updateBlock(index, { url: event.target.value })} placeholder="https://..." className={inputClass} />
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Alt text</label>
                          <input value={block.alt || ''} onChange={(event) => updateBlock(index, { alt: event.target.value })} className={inputClass} />
                        </div>
                        <div>
                          <label className={labelClass}>Link URL (optional)</label>
                          <input value={block.linkUrl || ''} onChange={(event) => updateBlock(index, { linkUrl: event.target.value })} placeholder="https://..." className={inputClass} />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-[1fr_110px_130px] gap-2">
                        <div>
                          <label className={labelClass}>Caption</label>
                          <input value={block.caption || ''} onChange={(event) => updateBlock(index, { caption: event.target.value })} className={inputClass} />
                        </div>
                        <div>
                          <label className={labelClass}>Width</label>
                          <input type="number" min={120} max={560} value={block.width || 560} onChange={(event) => updateBlock(index, { width: Number(event.target.value) })} className={inputClass} />
                        </div>
                        <div>
                          <label className={labelClass}>Align</label>
                          <select value={block.align || 'center'} onChange={(event) => updateBlock(index, { align: event.target.value as MailBlock['align'] })} className={inputClass}>
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </div>
                      </div>
                    </>
                  )}

                  {block.type === 'button' && (
                    <>
                      <div className="grid sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Button text</label>
                          <input value={block.text || ''} onChange={(event) => updateBlock(index, { text: event.target.value })} className={inputClass} maxLength={120} />
                        </div>
                        <div>
                          <label className={labelClass}>Button URL</label>
                          <input value={block.url || ''} onChange={(event) => updateBlock(index, { url: event.target.value })} placeholder="https://..." className={inputClass} />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Style</label>
                          <select value={block.style || 'primary'} onChange={(event) => updateBlock(index, { style: event.target.value as MailBlock['style'] })} className={inputClass}>
                            <option value="primary">Primary (blue)</option>
                            <option value="secondary">Secondary (navy)</option>
                            <option value="outline">Outline</option>
                          </select>
                        </div>
                        <div>
                          <label className={labelClass}>Align</label>
                          <select value={block.align || 'center'} onChange={(event) => updateBlock(index, { align: event.target.value as MailBlock['align'] })} className={inputClass}>
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </div>
                      </div>
                    </>
                  )}

                  {block.type === 'video' && (
                    <>
                      <AssetUpload
                        kind="video"
                        label="Upload video from laptop"
                        onUploaded={(url, file) => updateBlock(index, {
                          videoUrl: url,
                          fileName: file.name,
                          fileSize: file.size,
                          mimeType: file.type
                        })}
                      />
                      <div>
                        <label className={labelClass}>Or paste video URL</label>
                        <input value={block.videoUrl || ''} onChange={(event) => updateBlock(index, { videoUrl: event.target.value })} placeholder="https://youtube.com/watch?v=..." className={inputClass} />
                      </div>
                      <AssetUpload
                        kind="image"
                        label="Upload thumbnail from laptop"
                        onUploaded={(url) => updateBlock(index, { thumbnailUrl: url })}
                      />
                      <div className="grid sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Or paste thumbnail URL</label>
                          <input value={block.thumbnailUrl || ''} onChange={(event) => updateBlock(index, { thumbnailUrl: event.target.value })} placeholder="https://..." className={inputClass} />
                        </div>
                        <div>
                          <label className={labelClass}>Title</label>
                          <input value={block.title || ''} onChange={(event) => updateBlock(index, { title: event.target.value })} className={inputClass} />
                        </div>
                      </div>
                    </>
                  )}

                  {block.type === 'document' && (
                    <>
                      <AssetUpload
                        kind="document"
                        label="Upload document from laptop"
                        onUploaded={(url, file) => updateBlock(index, {
                          url,
                          fileName: file.name,
                          fileSize: file.size,
                          mimeType: file.type,
                          title: block.title && block.title !== 'Campaign document'
                            ? block.title
                            : file.name.replace(/\.[^.]+$/, '')
                        })}
                      />
                      <div>
                        <label className={labelClass}>Or paste document URL</label>
                        <input value={block.url || ''} onChange={(event) => updateBlock(index, { url: event.target.value })} placeholder="https://..." className={inputClass} />
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Document title</label>
                          <input value={block.title || ''} onChange={(event) => updateBlock(index, { title: event.target.value })} className={inputClass} maxLength={250} />
                        </div>
                        <div>
                          <label className={labelClass}>Button text</label>
                          <input value={block.text || ''} onChange={(event) => updateBlock(index, { text: event.target.value })} placeholder="Download document" className={inputClass} maxLength={120} />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Align</label>
                          <select value={block.align || 'center'} onChange={(event) => updateBlock(index, { align: event.target.value as MailBlock['align'] })} className={inputClass}>
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </div>
                        {block.fileName ? (
                          <div>
                            <label className={labelClass}>Uploaded file</label>
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-[11px] font-bold text-[#475569] truncate" title={block.fileName}>
                              {block.fileName}{block.fileSize ? ` - ${formatBytes(block.fileSize)}` : ''}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </>
                  )}

                  {block.type === 'divider' && (
                    <div>
                      <label className={labelClass}>Divider color</label>
                      <div className="flex items-center gap-2">
                        <input type="color" value={block.color || '#E2E8F0'} onChange={(event) => updateBlock(index, { color: event.target.value })} className="h-9 w-12 rounded-lg border border-[#E2E8F0] bg-white p-1" />
                        <input value={block.color || '#E2E8F0'} onChange={(event) => updateBlock(index, { color: event.target.value })} className={`${inputClass} max-w-[140px]`} maxLength={7} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {content.blocks.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center">
                <Layers size={22} className="mx-auto text-[#94A3B8]" />
                <p className="mt-2 text-xs font-bold text-[#0F172A]">No content yet</p>
                <p className="text-[11px] text-[#64748B]">Add a block above to start building the email.</p>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <PreviewPanel
              html={previewHtml}
              loading={previewLoading}
              error={previewError}
              device={previewDevice}
              setDevice={setPreviewDevice}
            />
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-[10.5px] text-[#64748B]">
              <p className="font-extrabold text-[#0F172A] mb-1">Email safety</p>
              <p>Text and attributes are escaped. Links must use http, https, mailto, or tel. Images and buttons with invalid URLs are omitted.</p>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm space-y-4">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A]">Audience</h2>
                <p className="text-[11px] text-[#64748B] mt-0.5">Choose who should receive this email.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {RECIPIENT_CATEGORIES.map((option) => {
                  const active = audience.categories.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setCategorySelection(option.value)}
                      className={`text-left rounded-xl border p-3 transition ${
                        active ? 'border-[#0052FF] bg-[#EFF6FF] ring-1 ring-[#0052FF]/10' : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-[#0F172A]">{option.label}</span>
                        <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${active ? 'border-[#0052FF] bg-[#0052FF]' : 'border-[#CBD5E1]'}`}>
                          {active ? <Check size={10} className="text-white" /> : null}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-[#64748B]">{option.description}</p>
                      {categoryCount(option.value) !== undefined ? (
                        <p className="mt-1 text-[10px] font-bold text-[#0052FF]">{categoryCount(option.value)} available</p>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div>
                <label className={labelClass}>Selection mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectionMode('all')}
                    className={`rounded-xl border p-3 text-left transition ${audience.selectionMode === 'all' ? 'border-[#0052FF] bg-[#EFF6FF]' : 'border-[#E2E8F0]'}`}
                  >
                    <span className="text-[11px] font-extrabold text-[#0F172A]">All matching</span>
                    <p className="text-[10px] text-[#64748B] mt-0.5">Send to every valid recipient in this audience.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectionMode('manual')}
                    className={`rounded-xl border p-3 text-left transition ${audience.selectionMode === 'manual' ? 'border-[#0052FF] bg-[#EFF6FF]' : 'border-[#E2E8F0]'}`}
                  >
                    <span className="text-[11px] font-extrabold text-[#0F172A]">Pick manually</span>
                    <p className="text-[10px] text-[#64748B] mt-0.5">Select individual recipients from the list.</p>
                  </button>
                </div>
              </div>

              {(studentFilters || staffFilters) && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className={`${labelClass} mb-0`}>Filters</label>
                    <button
                      type="button"
                      onClick={() => setAudience((current) => ({ ...current, filters: {}, includedEmails: [] }))}
                      className="text-[10px] font-bold text-[#0056FF] hover:underline"
                    >
                      Reset
                    </button>
                  </div>
                  {studentFilters && (
                    <div className="rounded-xl border border-[#F1F5F9] bg-[#F8FAFC]/60 p-3 space-y-2">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">Students</p>
                      <div className="grid grid-cols-2 gap-2">
                        <FilterSelect label="Department" value={audience.filters.studentDepartment || ''} onChange={(value) => setFilter('studentDepartment', value)} options={filters?.studentDepartments || []} />
                        <FilterSelect label="Course" value={audience.filters.studentCourse || ''} onChange={(value) => setFilter('studentCourse', value)} options={filters?.studentCourses || []} />
                        <FilterSelect label="Academic year" value={audience.filters.studentGradYear || ''} onChange={(value) => setFilter('studentGradYear', value)} options={filters?.studentGradYears || []} />
                        <FilterSelect label="Batch" value={audience.filters.studentBatch || ''} onChange={(value) => setFilter('studentBatch', value)} options={filters?.studentBatches || []} />
                        <FilterSelect label="Status" value={audience.filters.studentStatus || ''} onChange={(value) => setFilter('studentStatus', value)} options={filters?.studentStatuses || []} />
                      </div>
                    </div>
                  )}
                  {staffFilters && (
                    <div className="rounded-xl border border-[#F1F5F9] bg-[#F8FAFC]/60 p-3 space-y-2">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">Administrators & Employees</p>
                      <div className="grid grid-cols-2 gap-2">
                        <FilterSelect label="Department" value={audience.filters.staffDepartment || ''} onChange={(value) => setFilter('staffDepartment', value)} options={filters?.staffDepartments || []} />
                        <FilterSelect label="Role" value={audience.filters.staffRole || ''} onChange={(value) => setFilter('staffRole', value)} options={filters?.staffRoles || []} />
                        <FilterSelect label="Status" value={audience.filters.staffStatus || ''} onChange={(value) => setFilter('staffStatus', value)} options={filters?.staffStatuses || []} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-dashed border-[#BFDBFE] bg-[#F8FBFF] p-4">
                <div className="flex items-start gap-2.5">
                  <div className="rounded-lg bg-[#DBEAFE] p-2 text-[#1D4ED8]">
                    <Plus size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[11px] font-extrabold text-[#0F172A]">Add email addresses</h3>
                    <p className="mt-0.5 text-[10px] text-[#64748B]">
                      Always included in addition to the audience above. Separate multiple emails with commas or spaces.
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-col sm:flex-row gap-2">
                  <input
                    value={extraEmailInput}
                    onChange={(event) => setExtraEmailInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        addExtraEmails();
                      }
                    }}
                    placeholder="name@example.com"
                    className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] outline-none focus:border-[#0056FF]"
                  />
                  <button type="button" onClick={addExtraEmails} className={smallButtonClass}>
                    <Plus size={12} className="mr-1" /> Add mail
                  </button>
                </div>
                {audience.extraEmails.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {audience.extraEmails.map((email) => (
                      <span key={email} className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#0A1938] px-2.5 py-1 text-[10px] font-bold text-white">
                        <span className="truncate">{email}</span>
                        <button
                          type="button"
                          onClick={() => removeExtraEmail(email)}
                          className="rounded-full p-0.5 text-white/70 hover:bg-white/10 hover:text-white"
                          aria-label={`Remove ${email}`}
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[10px] text-[#94A3B8]">No additional email addresses.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A]">Recipient summary</h2>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    {audience.selectionMode === 'manual' ? 'Manually selected recipients' : 'All valid matching recipients'}
                  </p>
                </div>
                {resolving ? <RefreshCw size={14} className="animate-spin text-[#0056FF]" /> : <Users size={17} className="text-[#0056FF]" />}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-[#EFF6FF] p-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">Selected</p>
                  <p className="text-2xl font-black text-[#0052FF] mt-0.5">{selectedRecipientCount}</p>
                  <p className="text-[10px] text-[#64748B]">valid email addresses</p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">Available</p>
                  <p className="text-2xl font-black text-[#0F172A] mt-0.5">{resolved.total}</p>
                  <p className="text-[10px] text-[#64748B]">after filters & suppression</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {audience.categories.map((item) => (
                  <span key={item} className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#0A1938] text-white text-[10px] font-bold capitalize">
                    {item} {categoryCount(item) !== undefined ? `(${categoryCount(item)})` : ''}
                  </span>
                ))}
                {audience.extraEmails.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DBEAFE] px-2 py-1 text-[10px] font-extrabold text-[#1D4ED8]">
                    +{audience.extraEmails.length} added email{audience.extraEmails.length === 1 ? '' : 's'}
                  </span>
                ) : null}
              </div>
              {recipientCountError ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
                  <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] font-bold text-red-700">Recipient count unavailable</p>
                    <p className="mt-0.5 text-[10px] text-red-600">{recipientCountError}</p>
                  </div>
                  <button type="button" onClick={() => setRecipientRefresh((value) => value + 1)} className="text-[10px] font-extrabold text-red-700 hover:underline">Retry</button>
                </div>
              ) : null}
              <div className="mt-3 space-y-1.5">
                {Object.entries(audience.filters)
                  .filter(([, value]) => Boolean(value))
                  .map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] px-2.5 py-1.5">
                      <span className="text-[10px] font-bold text-[#64748B]">{key.replace(/([A-Z])/g, ' $1')}</span>
                      <span className="text-[10px] font-extrabold text-[#0F172A]">{value}</span>
                    </div>
                  ))}
                {Object.values(audience.filters).filter(Boolean).length === 0 && (
                  <p className="text-[10px] text-[#94A3B8]">No filters applied.</p>
                )}
              </div>
            </div>
          </div>

          {audience.selectionMode === 'manual' && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-[#E2E8F0]">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A]">Choose recipients</h3>
                  <p className="text-[10.5px] text-[#64748B]">{recipientTotal} matching recipients. Selections persist across pages.</p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                    <input value={recipientSearch} onChange={(event) => setRecipientSearch(event.target.value)} placeholder="Search name or email" className="w-52 rounded-lg border border-[#E2E8F0] pl-8 pr-2 py-1.5 text-[11px] outline-none focus:border-[#0056FF]" />
                  </div>
                  <button type="button" onClick={selectVisible} className={smallButtonClass}>Select page</button>
                  <button type="button" onClick={clearManual} className={smallButtonClass}>Clear</button>
                </div>
              </div>
              {recipientListError ? (
                <div className="p-6">
                  <div className="mx-auto flex max-w-md items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
                    <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-600" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[10.5px] font-bold text-red-700">Recipient list unavailable</p>
                      <p className="mt-0.5 text-[10px] text-red-600">{recipientListError}</p>
                    </div>
                    <button type="button" onClick={() => setRecipientRefresh((value) => value + 1)} className="text-[10px] font-extrabold text-red-700 hover:underline">Retry</button>
                  </div>
                </div>
              ) : recipientLoading ? (
                <div className="p-8 text-center text-[11px] text-[#64748B]"><RefreshCw size={15} className="animate-spin inline mr-2" />Loading recipients...</div>
              ) : recipientRows.length === 0 ? (
                <div className="p-8 text-center text-[11px] text-[#64748B]">No recipients match these filters.</div>
              ) : (
                <div className="divide-y divide-[#F1F5F9] max-h-[460px] overflow-y-auto">
                  {recipientRows.map((recipient) => {
                    const isExtra = extraSet.has(recipient.email);
                    const checked = manualSet.has(recipient.email) || isExtra;
                    return (
                      <label key={recipient.email} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F8FAFC] cursor-pointer">
                        <input type="checkbox" checked={checked} disabled={isExtra} onChange={() => toggleRecipient(recipient.email)} className="w-4 h-4 rounded border-[#CBD5E1] text-[#0052FF] focus:ring-[#0052FF] disabled:opacity-70" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-extrabold text-[#0F172A] truncate">{recipient.name || recipient.email}</p>
                          <p className="text-[10px] text-[#64748B] truncate">{recipient.email}</p>
                        </div>
                        <div className="text-right hidden sm:block">
                          <p className="text-[10px] font-bold text-[#475569] capitalize">{isExtra ? 'Added manually' : recipient.recipientType}</p>
                          <p className="text-[10px] text-[#94A3B8]">{recipient.department || recipient.roleOrCourse || '-'}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
              {recipientTotal > recipientPageSize && (
                <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 py-2.5">
                  <span className="text-[10px] font-medium text-[#64748B]">Page {recipientPage} of {recipientPages}</span>
                  <div className="flex gap-1">
                    <button type="button" disabled={recipientPage <= 1} onClick={() => setRecipientPage((value) => value - 1)} className={smallButtonClass}><ChevronLeft size={12} /></button>
                    <button type="button" disabled={recipientPage >= recipientPages} onClick={() => setRecipientPage((value) => value + 1)} className={smallButtonClass}><ChevronRight size={12} /></button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {step === 4 && (
        <div className="grid xl:grid-cols-[1.1fr_0.9fr] gap-5">
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm space-y-4">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A]">Final review</h2>
                <p className="text-[11px] text-[#64748B] mt-0.5">Nothing is sent until you confirm and queue this campaign.</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                <ReviewItem label="Campaign" value={campaignName || '-'} />
                <ReviewItem label="Category" value={CATEGORY_OPTIONS.find((item) => item.value === category)?.label || category} />
                <ReviewItem label="Subject" value={subject || '-'} />
                <ReviewItem label="Recipients" value={`${selectedRecipientCount} valid email${selectedRecipientCount === 1 ? '' : 's'}`} />
                <ReviewItem label="Audience" value={audience.categories.join(', ')} />
                <ReviewItem label="Selection" value={audience.selectionMode === 'manual' ? 'Manual picks' : 'All matching'} />
                {audience.extraEmails.length > 0 ? (
                  <ReviewItem label="Extra emails" value={String(audience.extraEmails.length)} />
                ) : null}
              </div>
              <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] p-3.5">
                <div className="flex items-start gap-2">
                  <Mail size={15} className="text-[#1D4ED8] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] font-extrabold text-[#1D4ED8]">How sending works</p>
                    <p className="text-[10.5px] text-[#1E40AF] mt-0.5 leading-relaxed">
                      The campaign is queued in MySQL. The backend worker sends in controlled batches, records provider acceptance per recipient, retries temporary failures, and stops for the configured daily limit.
                    </p>
                  </div>
                </div>
              </div>
              <div className={`rounded-xl border p-3.5 ${providerConfigured === true ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
                <div className="flex items-start gap-2">
                  {providerConfigured === true ? <CheckCircle2 size={15} className="text-emerald-600 mt-0.5" /> : <AlertCircle size={15} className="text-amber-600 mt-0.5" />}
                  <div>
                    <p className={`text-[11px] font-extrabold ${providerConfigured === true ? 'text-emerald-800' : 'text-amber-800'}`}>
                      {providerConfigured === true ? 'Zoho Mail provider is configured' : 'Zoho Mail provider is not configured'}
                    </p>
                    <p className={`text-[10.5px] mt-0.5 ${providerConfigured === true ? 'text-emerald-700' : 'text-amber-700'}`}>{providerHint || 'Checking provider status...'}</p>
                  </div>
                </div>
              </div>
              <label className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 cursor-pointer">
                <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5 w-4 h-4 rounded border-[#CBD5E1] text-[#0052FF] focus:ring-[#0052FF]" />
                <span className="text-[11px] font-medium text-[#475569]">
                  I confirm this campaign should be queued for <strong>{selectedRecipientCount}</strong> recipient(s). I understand that queued emails cannot be unsent.
                </span>
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={handleSendTest}
                  disabled={sendingTest || providerConfigured !== true}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  {sendingTest ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                  Send Test to My Email
                </button>
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={sending || !confirmed || providerConfigured !== true || selectedRecipientCount === 0}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0052FF] text-white text-xs font-extrabold hover:bg-[#0043D6] disabled:opacity-50 shadow-sm"
                >
                  {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  {sending ? 'Queueing Campaign...' : `Queue Campaign for ${selectedRecipientCount} Recipients`}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <PreviewPanel
              html={previewHtml}
              loading={previewLoading}
              error={previewError}
              device={previewDevice}
              setDevice={setPreviewDevice}
            />
            <details className="rounded-xl border border-[#E2E8F0] bg-white p-3">
              <summary className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#64748B] cursor-pointer">Plain-text fallback</summary>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-[10px] leading-relaxed text-[#475569] font-mono">{previewText || 'Generated when preview loads.'}</pre>
            </details>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-sm">
        <button type="button" onClick={() => setStep((value) => Math.max(1, value - 1))} disabled={step === 1} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#475569] disabled:opacity-40 hover:bg-[#F8FAFC]">
          <ArrowLeft size={14} /> Back
        </button>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => persist()} disabled={saving} className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-50">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save
          </button>
          {step < 4 ? (
            <button type="button" onClick={handleNext} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0052FF] text-white text-xs font-extrabold hover:bg-[#0043D6]">
              Continue <ArrowRight size={14} />
            </button>
          ) : (
            <button type="button" onClick={handleSend} disabled={sending || !confirmed || providerConfigured !== true || selectedRecipientCount === 0} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0052FF] text-white text-xs font-extrabold hover:bg-[#0043D6] disabled:opacity-50">
              {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send Now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
        <option value="">All</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#F1F5F9] bg-[#F8FAFC]/60 p-2.5">
      <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#94A3B8]">{label}</p>
      <p className="mt-0.5 text-[11px] font-extrabold text-[#0F172A] break-words">{value}</p>
    </div>
  );
}

function PreviewPanel({
  html,
  loading,
  error,
  device,
  setDevice
}: {
  html: string;
  loading: boolean;
  error: string;
  device: 'desktop' | 'mobile';
  setDevice: (device: 'desktop' | 'mobile') => void;
}) {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden xl:sticky xl:top-4">
      <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Mail size={14} className="text-[#0056FF]" />
          <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#475569]">Live Preview</span>
          {loading ? <RefreshCw size={11} className="animate-spin text-[#0056FF]" /> : null}
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-white p-0.5 border border-[#E2E8F0]">
          <button type="button" onClick={() => setDevice('desktop')} className={`p-1.5 rounded-md ${device === 'desktop' ? 'bg-[#0A1938] text-white' : 'text-[#64748B]'}`} title="Desktop preview">
            <Monitor size={13} />
          </button>
          <button type="button" onClick={() => setDevice('mobile')} className={`p-1.5 rounded-md ${device === 'mobile' ? 'bg-[#0A1938] text-white' : 'text-[#64748B]'}`} title="Mobile preview">
            <Smartphone size={13} />
          </button>
        </div>
      </div>
      <div className="bg-[#EEF2F7] p-3">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-[11px] text-red-700">{error}</div>
        ) : (
          <div className={`mx-auto bg-white shadow-sm transition-all ${device === 'mobile' ? 'w-[375px] max-w-full rounded-[20px] border-4 border-[#0A1938]' : 'w-full rounded-lg border border-[#E2E8F0]'}`}>
            {html ? (
              <iframe
                title="Email preview"
                srcDoc={html}
                sandbox=""
                className={`w-full bg-white ${device === 'mobile' ? 'h-[560px] rounded-[16px]' : 'h-[640px] rounded-lg'}`}
              />
            ) : (
              <div className="h-[280px] flex items-center justify-center text-[11px] font-medium text-[#94A3B8]">
                {loading ? 'Generating preview...' : 'Add content to see the preview.'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}


