import React, { useState } from 'react';
import { useAdminErp } from '../AdminErpContext';
import {
  BatchFilterChips,
  ErpPageHeader,
  PaginationControls,
  StudentFilterToolbar,
} from '../ErpSharedUi';

export default function AttendanceRegisterTab() {
  const {
    filteredStudents,
    paginateList,
    setCurrentPage,
    selectedStudentIds,
    setSelectedStudentIds,
    toggleSelectStudent,
    toggleSelectAllStudents,
    handleUpdateStudentAttendance,
    handleBulkAttendanceUpdate,
    setRightPanel,
  } = useAdminErp();

  const [bulkPctInput, setBulkPctInput] = useState('100');
  const paginated = paginateList(filteredStudents);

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
        title="Attendance & Evaluation"
        point={`${filteredStudents.length} candidates`}
      />

      <BatchFilterChips />

      <StudentFilterToolbar
        showBatch={false}
        showCollege
        showDomain
        showAttendanceRate
        showStatus={false}
        showGradYear={false}
        countLabel="candidates"
      />

      {selectedStudentIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-950/15 bg-white px-4 py-3 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 min-w-7 items-center justify-center rounded-md bg-neutral-950 px-2 text-xs font-semibold tabular-nums text-white">
              {selectedStudentIds.length}
            </span>
            <span className="text-xs font-medium text-neutral-800">
              Bulk mark roll-call
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[100, 95, 85].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => handleBulkAttendanceUpdate(pct, 'Approved')}
                className="h-8 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-800 hover:border-neutral-950 cursor-pointer"
              >
                {pct}%
              </button>
            ))}

            <div className="flex h-8 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-1.5">
              <input
                type="number"
                min={0}
                max={100}
                value={bulkPctInput}
                onChange={(e) => setBulkPctInput(e.target.value)}
                className="w-11 text-center text-xs font-medium text-neutral-950 focus:outline-none tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  handleBulkAttendanceUpdate(Number(bulkPctInput) || 95, 'Approved')
                }
                className="h-6 rounded-md bg-neutral-950 px-2 text-[11px] font-medium text-white cursor-pointer"
              >
                Apply
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSelectedStudentIds([])}
              className="h-8 rounded-lg px-2.5 text-xs font-medium text-neutral-500 hover:text-neutral-950 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-neutral-100 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                <th className="py-3 pl-4 pr-2 w-8">
                  <input
                    type="checkbox"
                    checked={
                      filteredStudents.length > 0 &&
                      filteredStudents.every((s) => selectedStudentIds.includes(s.id))
                    }
                    onChange={() => toggleSelectAllStudents(filteredStudents)}
                    className="h-4 w-4 rounded accent-neutral-950 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3">Candidate</th>
                <th className="py-3 px-3">Institution &amp; Track</th>
                <th className="py-3 px-3">Attendance %</th>
                <th className="py-3 px-3">Score</th>
                <th className="py-3 px-3">Compliance</th>
                <th className="py-3 px-4 text-right">Dossier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-xs">
              {paginated.items.map((st) => {
                const isSelected = selectedStudentIds.includes(st.id);
                const att = st.attendance ?? 95;
                const score = st.score ?? 95;
                const attStatus =
                  st.attendanceStatus || (att >= 90 ? 'Approved' : 'Needs Review');

                return (
                  <tr
                    key={st.id}
                    onClick={() => openDossier(st)}
                    className={`hover:bg-neutral-50/70 transition cursor-pointer ${
                      isSelected ? 'bg-neutral-100/70' : ''
                    }`}
                  >
                    <td
                      className="py-3 pl-4 pr-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectStudent(st.id)}
                        className="h-4 w-4 rounded accent-neutral-950 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-neutral-950">{st.name}</div>
                      <div className="text-[11px] font-mono text-neutral-400">{st.id}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-neutral-800 truncate max-w-[200px]">
                        {st.college}
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate max-w-[200px]">
                        {st.domain || st.course}
                      </div>
                    </td>
                    <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <input
                          key={`att-${st.id}-${att}`}
                          type="number"
                          min={0}
                          max={100}
                          defaultValue={att}
                          onBlur={(e) => {
                            const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                            if (val !== att) {
                              handleUpdateStudentAttendance(st.id, { attendance: val });
                            }
                          }}
                          className={`h-7 w-14 rounded-md border text-center text-xs font-semibold tabular-nums focus:outline-none ${
                            att >= 90
                              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                              : 'border-amber-200 bg-amber-50/70 text-amber-700'
                          }`}
                        />
                        <span className="text-neutral-400">%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        key={`score-${st.id}-${score}`}
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={score}
                        onBlur={(e) => {
                          const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          if (val !== score) {
                            handleUpdateStudentAttendance(st.id, { score: val });
                          }
                        }}
                        className="h-7 w-14 rounded-md border border-neutral-200 bg-white text-center text-xs font-medium tabular-nums text-neutral-900 focus:border-neutral-950 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={attStatus}
                        onChange={(e) =>
                          handleUpdateStudentAttendance(st.id, {
                            attendanceStatus: e.target.value,
                          })
                        }
                        className={`h-7 rounded-md border px-2 text-[11px] font-medium cursor-pointer focus:outline-none ${
                          attStatus === 'Approved'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : attStatus === 'Flagged'
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        <option value="Approved">Approved</option>
                        <option value="Needs Review">Needs Review</option>
                        <option value="Flagged">Flagged</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openDossier(st)}
                        className="h-7 rounded-md border border-neutral-200 bg-white px-2.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
              {paginated.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-400">
                    No candidates match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PaginationControls
        total={paginated.total}
        page={paginated.page}
        totalPages={paginated.totalPages}
        startIndex={paginated.startIndex}
        endIndex={paginated.endIndex}
        onPageChange={setCurrentPage}
      />
    </div>
  );
}
