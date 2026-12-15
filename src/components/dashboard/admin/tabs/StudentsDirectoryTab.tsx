import React from 'react';
import { Edit2, Eye, Trash2 } from 'lucide-react';
import { useAdminErp } from '../AdminErpContext';
import {
  ErpPageHeader,
  PaginationControls,
  StudentFilterToolbar,
  ViewSwitcher,
} from '../ErpSharedUi';

export default function StudentsDirectoryTab() {
  const {
    filteredStudents,
    paginateList,
    setCurrentPage,
    pageSize,
    setPageSize,
    getViewMode,
    setRightPanel,
    setEditStudentForm,
    handleUpdateStudentStatus,
    handleDeleteStudent,
  } = useAdminErp();

  const viewMode = getViewMode('all-students', 'list');
  const paginated = paginateList(filteredStudents);

  const openEdit = (st: any) => {
    setEditStudentForm({ ...st });
    setRightPanel({
      isOpen: true,
      type: 'edit-student',
      title: `Edit ${st.name}`,
      data: st,
    });
  };

  const openDossier = (st: any) => {
    setRightPanel({
      isOpen: true,
      type: 'student-report',
      title: st.name,
      data: st,
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ErpPageHeader
        title="Student Directory"
        point={`${filteredStudents.length} registered candidates`}
        actions={
          <>
            <ViewSwitcher tab="all-students" defaultMode="list" />
            <button
              type="button"
              onClick={() =>
                setRightPanel({
                  isOpen: true,
                  type: 'add-student',
                  title: 'Enroll Candidate',
                })
              }
              className="h-9 rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              + Add Student
            </button>
          </>
        }
      />

      <StudentFilterToolbar
        showBatch
        showCollege
        showDegree
        showDomain
        showGradYear
        showStatus
        countLabel="students"
      />

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {paginated.items.map((st) => (
            <div
              key={st.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white p-4 transition hover:border-neutral-400"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => openDossier(st)}
                      className="truncate text-left text-sm font-semibold text-neutral-950 hover:underline cursor-pointer"
                    >
                      {st.name}
                    </button>
                    <div className="text-[11px] font-mono text-neutral-400">
                      {st.registerNumber || st.id}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                    {st.academicBatch || st.batch || 'Cohort'}
                  </span>
                </div>

                <div className="truncate text-xs text-neutral-700">{st.college || '—'}</div>
                <div className="truncate text-[11.5px] text-neutral-400">
                  {st.degree || 'B.Tech / B.E'} · {st.gradYear || '2027'}
                </div>

                <div className="border-t border-neutral-100 pt-2 text-[11.5px] text-neutral-500 space-y-0.5">
                  <div className="truncate">{st.email || '—'}</div>
                  <div>{st.phone || '—'}</div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2.5">
                <select
                  value={st.status || 'Active'}
                  onChange={(e) => handleUpdateStudentStatus(st.id, e.target.value)}
                  className="h-7 rounded-md border border-neutral-200 bg-neutral-50 px-2 text-[11px] font-medium text-neutral-800 cursor-pointer focus:border-neutral-950 focus:outline-none"
                >
                  <option value="Active">Active</option>
                  <option value="Verified Enrolled">Verified</option>
                  <option value="Completed">Completed</option>
                  <option value="On Hold">On Hold</option>
                </select>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openDossier(st)}
                    className="h-7 w-7 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 inline-flex items-center justify-center cursor-pointer"
                    title="Dossier"
                  >
                    <Eye size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(st)}
                    className="h-7 w-7 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 inline-flex items-center justify-center cursor-pointer"
                    title="Edit"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteStudent(st.id, st.name)}
                    className="h-7 w-7 rounded-md text-neutral-400 hover:bg-rose-50 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-neutral-100 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-3">Batch</th>
                  <th className="py-3 px-3">Institution</th>
                  <th className="py-3 px-3">Contact</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-xs">
                {paginated.items.map((st) => (
                  <tr key={st.id} className="hover:bg-neutral-50/70 transition">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => openDossier(st)}
                        className="font-medium text-neutral-950 hover:underline text-left cursor-pointer"
                      >
                        {st.name}
                      </button>
                      <div className="text-[11px] font-mono text-neutral-400">
                        {st.registerNumber || st.id}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                        {st.academicBatch || st.batch || 'Cohort'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-neutral-800 truncate max-w-[210px]">
                        {st.college || '—'}
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate max-w-[210px]">
                        {st.degree || '—'} · {st.gradYear || '2027'}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-neutral-600">
                      <div className="truncate max-w-[180px]">{st.email || '—'}</div>
                      <div className="text-[11px] text-neutral-400">{st.phone || '—'}</div>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={st.status || 'Active'}
                        onChange={(e) => handleUpdateStudentStatus(st.id, e.target.value)}
                        className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-800 cursor-pointer focus:border-neutral-950 focus:outline-none"
                      >
                        <option value="Active">Active</option>
                        <option value="Verified Enrolled">Verified</option>
                        <option value="Completed">Completed</option>
                        <option value="On Hold">On Hold</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDossier(st)}
                          className="h-7 rounded-md border border-neutral-200 bg-white px-2.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                        >
                          Dossier
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(st)}
                          className="h-7 w-7 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 inline-flex items-center justify-center cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStudent(st.id, st.name)}
                          className="h-7 w-7 rounded-md text-neutral-400 hover:bg-rose-50 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {paginated.items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-neutral-400">
                      No students match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PaginationControls
        total={paginated.total}
        page={paginated.page}
        totalPages={paginated.totalPages}
        startIndex={paginated.startIndex}
        endIndex={paginated.endIndex}
        onPageChange={setCurrentPage}
        pageSize={pageSize}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
