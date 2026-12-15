import React, { useMemo, useState } from 'react';
import { CreditCard, Edit2, QrCode, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { deleteClientFromDb, saveCloudStaff } from '@/lib/api';
import { removeClientFromRegistry, saveStoredClients } from '@/lib/certificateStore';
import { useAdminErp } from '../AdminErpContext';
import { ERP_SOFTWARE_SYSTEMS, INITIAL_COLLABORATORS } from '../erpSeedData';
import { ErpPageHeader } from '../ErpSharedUi';
import { escapeHtml, exportRowsToCsv, openPrintableHtmlWindow } from '../csvExport';

export function CompanyCatalogueTab() {
  const { coursesList, setActiveTab, setRightPanel } = useAdminErp();
  const [subTab, setSubTab] = useState<'software' | 'courses'>('software');
  const [courseSearch, setCourseSearch] = useState('');
  const [courseCategory, setCourseCategory] = useState('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(coursesList.map((c) => c?.category).filter(Boolean)))],
    [coursesList]
  );

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    return coursesList.filter((c) => {
      if (courseCategory !== 'All' && c.category !== courseCategory) return false;
      if (!q) return true;
      return (
        String(c.title || '').toLowerCase().includes(q) ||
        String(c.instructor || '').toLowerCase().includes(q) ||
        (Array.isArray(c.tools) && c.tools.some((t: string) => t.toLowerCase().includes(q)))
      );
    });
  }, [coursesList, courseSearch, courseCategory]);

  const exportSystemCharter = (sys: (typeof ERP_SOFTWARE_SYSTEMS)[number]) => {
    const opened = openPrintableHtmlWindow(
      `${sys.title} — Spec Sheet`,
      `
        <div class="doc-header">
          <div>
            <div class="brand">ATIDETO TECHNOLOGIES</div>
            <div class="sub">${escapeHtml(sys.badge)}</div>
          </div>
          <div class="meta">${escapeHtml(sys.status)}</div>
        </div>
        <h2 style="margin-top:0">${escapeHtml(sys.title)}</h2>
        <p style="font-size:13px;color:#334155">${escapeHtml(sys.description)}</p>
        <table>
          <tbody>
            ${sys.specs
              .map(
                (sp) =>
                  `<tr><th>${escapeHtml(sp.label)}</th><td>${escapeHtml(sp.value)}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
      `
    );
    if (!opened) toast.error('Allow pop-ups to print spec sheet');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ErpPageHeader
        title="Courses & Products"
        point={`${ERP_SOFTWARE_SYSTEMS.length} systems · ${coursesList.length} courses`}
        actions={
          <>
            <div className="inline-flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-100/70 p-0.5">
              <button
                type="button"
                onClick={() => setSubTab('software')}
                className={`h-7 rounded-md px-3 text-xs transition cursor-pointer ${
                  subTab === 'software'
                    ? 'bg-white text-neutral-950 font-medium shadow-2xs'
                    : 'text-neutral-500 hover:text-neutral-950'
                }`}
              >
                Systems ({ERP_SOFTWARE_SYSTEMS.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('courses')}
                className={`h-7 rounded-md px-3 text-xs transition cursor-pointer ${
                  subTab === 'courses'
                    ? 'bg-white text-neutral-950 font-medium shadow-2xs'
                    : 'text-neutral-500 hover:text-neutral-950'
                }`}
              >
                Courses ({coursesList.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('internships')}
              className="h-9 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Tracks →
            </button>
          </>
        }
      />

      {subTab === 'software' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {ERP_SOFTWARE_SYSTEMS.map((sys) => (
            <div
              key={sys.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-neutral-200/80 bg-white p-5 transition hover:border-neutral-400"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium uppercase tracking-wider text-neutral-400">
                    {sys.badge}
                  </span>
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                    {sys.status}
                  </span>
                </div>
                <h3 className="font-heading text-base font-semibold text-neutral-950">
                  {sys.title}
                </h3>
                <p className="text-xs leading-relaxed text-neutral-500">{sys.description}</p>
                <div className="space-y-1.5 border-t border-neutral-100 pt-3 text-xs">
                  {sys.specs.map((sp) => (
                    <div key={sp.label} className="flex justify-between gap-3">
                      <span className="text-neutral-400">{sp.label}</span>
                      <span className="text-right font-medium text-neutral-800">{sp.value}</span>
                    </div>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  sys.isActiveInstance
                    ? toast.success('ERP System is active')
                    : exportSystemCharter(sys)
                }
                className={`h-9 w-full rounded-lg text-xs font-medium transition cursor-pointer ${
                  sys.isActiveInstance
                    ? 'bg-neutral-950 text-white hover:bg-neutral-800'
                    : 'border border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50'
                }`}
              >
                {sys.actionLabel}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-200/80 bg-white p-2">
            <input
              type="text"
              value={courseSearch}
              onChange={(e) => setCourseSearch(e.target.value)}
              placeholder="Search courses, instructors, stack..."
              className="h-9 flex-1 min-w-[200px] rounded-lg border border-transparent bg-neutral-50/80 px-3 text-xs font-medium text-neutral-950 focus:border-neutral-300 focus:bg-white focus:outline-none"
            />
            <select
              value={courseCategory}
              onChange={(e) => setCourseCategory(e.target.value)}
              className="h-9 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-800"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCourses.map((course) => (
              <div
                key={course.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white p-4 transition hover:border-neutral-400"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium uppercase tracking-wider text-neutral-400">
                      {course.category}
                    </span>
                    <span className="font-mono text-neutral-500">{course.duration}</span>
                  </div>
                  <h4 className="font-heading text-sm font-semibold text-neutral-950">
                    {course.title}
                  </h4>
                  <p className="text-xs text-neutral-500">{course.instructor}</p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(course.tools || []).slice(0, 4).map((t: string, idx: number) => (
                      <span
                        key={idx}
                        className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-[10.5px] text-neutral-600"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-neutral-100 pt-2.5 text-xs">
                  <span className="text-neutral-500 tabular-nums">
                    {course.modules} modules · {course.enrolled} enrolled
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setRightPanel({
                        isOpen: true,
                        type: 'course-edit',
                        title: course.title,
                        data: course,
                      })
                    }
                    className="h-7 rounded-md border border-neutral-200 bg-white px-2.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function CollaboratorsTab() {
  const [subTab, setSubTab] = useState<'all' | 'academic' | 'industry' | 'government'>('all');
  const visible = useMemo(
    () =>
      subTab === 'all'
        ? INITIAL_COLLABORATORS
        : INITIAL_COLLABORATORS.filter((c) => c.category === subTab),
    [subTab]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ErpPageHeader
        title="Partners & MOUs"
        point={`${visible.length} affiliated organizations`}
        actions={
          <div className="inline-flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-100/70 p-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'academic', label: 'Academic' },
                { id: 'industry', label: 'Industry' },
                { id: 'government', label: 'Govt & MSME' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`h-7 rounded-md px-3 text-xs transition cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-white text-neutral-950 font-medium shadow-2xs'
                    : 'text-neutral-500 hover:text-neutral-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((col) => (
          <div
            key={col.id}
            className="space-y-3 rounded-xl border border-neutral-200/80 bg-white p-5"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium uppercase tracking-wider text-neutral-400">
                {col.badge}
              </span>
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                {col.status}
              </span>
            </div>
            <div>
              <h4 className="font-heading text-sm font-semibold text-neutral-950">{col.name}</h4>
              <p className="mt-0.5 text-xs text-neutral-500">{col.subtitle}</p>
            </div>
            <div className="space-y-1.5 border-t border-neutral-100 pt-2.5 text-xs">
              {col.details.map((d) => (
                <div key={d.label} className="flex justify-between gap-3">
                  <span className="text-neutral-400 shrink-0">{d.label}</span>
                  <span className="text-right font-medium text-neutral-800">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ClientsTab() {
  const { crmClients, setCrmClients, setClientForm, setRightPanel, setActiveTab } = useAdminErp();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return crmClients;
    return crmClients.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.project || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q)
    );
  }, [crmClients, search]);

  const handleOpenAdd = () => {
    setClientForm({
      id: '',
      name: '',
      type: 'Corporate Client',
      industry: '',
      contactPerson: '',
      email: '',
      phone: '',
      project: 'Website cum ERP',
      mouStatus: 'Mou not signed',
      contractValue: '₹15,000',
      amountPaid: '₹8,000',
      balanceDue: '₹7,000',
      quotationAmount: 15000,
      receivedAmount: 8000,
      activeProjects: 1,
      pipelineStatus: 'In Progress',
      tools: ['Enterprise Software'],
      area: ['Technology'],
    });
    setRightPanel({ isOpen: true, type: 'add-client', title: 'Add Client' });
  };

  const handleDelete = async (client: any) => {
    if (!window.confirm(`Delete client ${client.name}?`)) return;
    try {
      await deleteClientFromDb(client.id);
    } catch {
      /* ignore */
    }
    const updated = removeClientFromRegistry(client.id);
    setCrmClients(updated);
    saveStoredClients(updated);
    toast.success(`Removed ${client.name}`);
  };

  const exportClientsCsv = () => {
    exportRowsToCsv(
      `crm-clients-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Client', 'Contact', 'Email', 'Project', 'MOU Status', 'Contract Value', 'Received'],
      filtered.map((c) => [
        c.id,
        c.name,
        c.contactPerson || '',
        c.email || '',
        c.project || '',
        c.mouStatus || '',
        c.contractValue || '',
        c.amountPaid || '',
      ])
    );
    toast.success('Exported clients CSV');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ErpPageHeader
        title="CRM Clients"
        point={`${filtered.length} client accounts`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setActiveTab('client-payments')}
              className="h-9 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Revenue Ledger →
            </button>
            <button
              type="button"
              onClick={exportClientsCsv}
              className="h-9 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              CSV
            </button>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="h-9 rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              + Add Client
            </button>
          </>
        }
      />

      <div className="rounded-xl border border-neutral-200/80 bg-white p-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search client name, project, or email..."
          className="h-9 w-full rounded-lg bg-neutral-50/80 px-3 text-xs font-medium text-neutral-950 focus:bg-white focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((client) => (
          <div
            key={client.id}
            className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white p-4 transition hover:border-neutral-400"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-medium text-neutral-700">
                  {client.mouStatus || 'Active'}
                </span>
                <span className="font-mono text-neutral-400">{client.id}</span>
              </div>
              <h3 className="font-heading text-sm font-semibold text-neutral-950">{client.name}</h3>
              <div className="text-xs text-neutral-500">{client.project || 'Software Engagement'}</div>
              <div className="grid grid-cols-2 gap-2 border-t border-neutral-100 pt-2.5 text-xs">
                <div>
                  <div className="text-[10.5px] uppercase tracking-wider text-neutral-400">
                    Contract
                  </div>
                  <div className="font-semibold tabular-nums text-neutral-950">
                    {client.contractValue ||
                      `₹${(client.quotationAmount || 0).toLocaleString('en-IN')}`}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] uppercase tracking-wider text-neutral-400">
                    Received
                  </div>
                  <div className="font-semibold tabular-nums text-emerald-700">
                    {client.amountPaid ||
                      `₹${(client.receivedAmount || 0).toLocaleString('en-IN')}`}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2.5">
              <button
                type="button"
                onClick={() =>
                  setRightPanel({
                    isOpen: true,
                    type: 'crm-item',
                    title: client.name,
                    data: client,
                  })
                }
                className="h-7 rounded-md border border-neutral-200 bg-white px-2.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Dossier
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setClientForm({ ...client });
                    setRightPanel({
                      isOpen: true,
                      type: 'edit-client',
                      title: `Edit ${client.name}`,
                      data: client,
                    });
                  }}
                  className="h-7 w-7 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 inline-flex items-center justify-center cursor-pointer"
                >
                  <Edit2 size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(client)}
                  className="h-7 w-7 rounded-md text-neutral-400 hover:bg-rose-50 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StaffTab() {
  const {
    staffMembers,
    setStaffMembers,
    setStaffForm,
    getPopulatedStaffForm,
    setRightPanel,
  } = useAdminErp();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staffMembers;
    return staffMembers.filter(
      (m) =>
        String(m.name || '').toLowerCase().includes(q) ||
        String(m.role || '').toLowerCase().includes(q) ||
        String(m.department || '').toLowerCase().includes(q) ||
        String(m.emp_id || '').toLowerCase().includes(q)
    );
  }, [staffMembers, search]);

  const handleDeleteStaff = async (member: any) => {
    if (!window.confirm(`Remove team member ${member.name}?`)) return;
    const next = staffMembers.filter((m) => m.id !== member.id && m.emp_id !== member.emp_id);
    setStaffMembers(next);
    try {
      localStorage.setItem('atideto_staff', JSON.stringify(next));
      localStorage.setItem('atideto_staff_cache', JSON.stringify(next));
      await saveCloudStaff(next);
    } catch {
      /* ignore */
    }
    toast.success(`Removed ${member.name}`);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ErpPageHeader
        title="Founders & Team"
        point={`${filtered.length} members`}
        actions={
          <button
            type="button"
            onClick={() => {
              setStaffForm(getPopulatedStaffForm());
              setRightPanel({ isOpen: true, type: 'add-staff', title: 'Add Team Member' });
            }}
            className="h-9 rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            + Add Member
          </button>
        }
      />

      <div className="rounded-xl border border-neutral-200/80 bg-white p-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, role, EMP ID, or department..."
          className="h-9 w-full rounded-lg bg-neutral-50/80 px-3 text-xs font-medium text-neutral-950 focus:bg-white focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((member) => {
          const hasPayout = Boolean(member.account_no || member.upi_link || member.scanner_image);
          return (
            <div
              key={member.emp_id || member.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white p-4 transition hover:border-neutral-400"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-medium text-neutral-500">
                    {member.emp_id || `EMP-${member.id}`}
                  </span>
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                    {member.status || 'Active'}
                  </span>
                </div>
                <div>
                  <h3 className="font-heading text-sm font-semibold text-neutral-950">
                    {member.name}
                  </h3>
                  <div className="text-xs font-medium text-neutral-600">{member.role}</div>
                  <div className="text-[11px] text-neutral-400">{member.department}</div>
                </div>
                <div className="border-t border-neutral-100 pt-2 text-[11.5px] text-neutral-500 space-y-0.5">
                  <div className="truncate">{member.email}</div>
                  <div>{member.phone}</div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2.5">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                    hasPayout ? 'text-emerald-700' : 'text-neutral-400'
                  }`}
                >
                  {member.scanner_image ? <QrCode size={12} /> : <CreditCard size={12} />}
                  <span>{hasPayout ? 'Payout ready' : 'No payout'}</span>
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setRightPanel({
                        isOpen: true,
                        type: 'view-staff',
                        title: member.name,
                        data: member,
                      })
                    }
                    className="h-7 rounded-md border border-neutral-200 bg-white px-2.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStaffForm(getPopulatedStaffForm(member));
                      setRightPanel({
                        isOpen: true,
                        type: 'edit-staff',
                        title: `Edit ${member.name}`,
                        data: member,
                      });
                    }}
                    className="h-7 w-7 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Edit2 size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteStaff(member)}
                    className="h-7 w-7 rounded-md text-neutral-400 hover:bg-rose-50 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
