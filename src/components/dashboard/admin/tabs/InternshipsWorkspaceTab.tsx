import React, { useMemo, useState } from 'react';
import {
  STANDARD_DOMAINS,
  getStandardDomainValue,
  needsCustomDomain,
} from '@/constants/internshipDomains';
import { useAdminErp } from '../AdminErpContext';
import {
  BulkScheduleBar,
  ErpPageHeader,
  PaginationControls,
  StudentFilterToolbar,
} from '../ErpSharedUi';

export default function InternshipsWorkspaceTab() {
  const {
    filteredStudents,
    paginateList,
    setCurrentPage,
    selectedStudentIds,
    toggleSelectStudent,
    toggleSelectAllStudents,
    handleUpdateStudentInternship,
    handleUpdateInternshipTrack,
    internshipsList,
    setRightPanel,
  } = useAdminErp();

  const [subTab, setSubTab] = useState<'allocations' | 'tracks'>('allocations');
  const [trackSearch, setTrackSearch] = useState('');
  const [trackCategory, setTrackCategory] = useState('All');

  const paginated = paginateList(filteredStudents);

  const trackCategories = useMemo(
    () => ['All', ...Array.from(new Set(internshipsList.map((i) => i?.category).filter(Boolean)))],
    [internshipsList]
  );

  const filteredTracks = useMemo(() => {
    const q = trackSearch.trim().toLowerCase();
    return internshipsList.filter((i) => {
      if (trackCategory !== 'All' && i.category !== trackCategory) return false;
      if (!q) return true;
      return (
        String(i.title || '').toLowerCase().includes(q) ||
        String(i.mentor || '').toLowerCase().includes(q) ||
        String(i.description || '').toLowerCase().includes(q) ||
        (Array.isArray(i.skills) &&
          i.skills.some((s: string) => String(s).toLowerCase().includes(q)))
      );
    });
  }, [internshipsList, trackSearch, trackCategory]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ErpPageHeader
        title="Internships & Tracks"
        point={
          subTab === 'allocations'
            ? `${filteredStudents.length} cohort allocations`
            : `${internshipsList.length} official domain tracks`
        }
        actions={
          <div className="inline-flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-100/70 p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('allocations')}
              className={`h-7 rounded-md px-3 text-xs transition cursor-pointer ${
                subTab === 'allocations'
                  ? 'bg-white text-neutral-950 font-medium shadow-2xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              Allocations ({filteredStudents.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('tracks')}
              className={`h-7 rounded-md px-3 text-xs transition cursor-pointer ${
                subTab === 'tracks'
                  ? 'bg-white text-neutral-950 font-medium shadow-2xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              Tracks ({internshipsList.length})
            </button>
          </div>
        }
      />

      {subTab === 'allocations' ? (
        <>
          <StudentFilterToolbar
            showBatch
            showCollege
            showDomain
            showStatus
            showGradYear={false}
            countLabel="allocations"
          />

          <BulkScheduleBar />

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
                    <th className="py-3 px-3">Domain</th>
                    <th className="py-3 px-3">Start</th>
                    <th className="py-3 px-3">End</th>
                    <th className="py-3 px-3">Duration</th>
                    <th className="py-3 px-3">Offer</th>
                    <th className="py-3 px-4 text-right">Dossier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs">
                  {paginated.items.map((st) => {
                    const isSelected = selectedStudentIds.includes(st.id);
                    const stdDomain = getStandardDomainValue(st.domain || st.course);
                    const showCustom = needsCustomDomain(st.domain || st.course);
                    const offerSent =
                      st.offerLetterStatus === 'sent' || st.offerLetterStatus === 'accepted';

                    return (
                      <tr
                        key={st.id}
                        className={`hover:bg-neutral-50/70 transition ${
                          isSelected ? 'bg-neutral-100/70' : ''
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectStudent(st.id)}
                            className="h-4 w-4 rounded accent-neutral-950 cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-neutral-950">{st.name}</div>
                          <div className="text-[11px] text-neutral-400 truncate max-w-[160px]">
                            {st.id} · {st.college}
                          </div>
                        </td>
                        <td className="py-3 px-3 min-w-[205px]">
                          <select
                            value={showCustom ? 'Other' : stdDomain}
                            onChange={(e) => {
                              const next = e.target.value;
                              if (next !== 'Other') {
                                handleUpdateStudentInternship(
                                  st.id,
                                  { domain: next, course: next },
                                  true
                                );
                              } else {
                                handleUpdateStudentInternship(
                                  st.id,
                                  { domain: 'Other', course: 'Other' },
                                  false
                                );
                              }
                            }}
                            className="h-7 w-full rounded-md border border-neutral-200 bg-white px-2 text-[11.5px] font-medium text-neutral-900 focus:border-neutral-950 focus:outline-none"
                          >
                            {!stdDomain && !showCustom && <option value="">Select domain...</option>}
                            {STANDARD_DOMAINS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                            <option value="Other">Custom domain</option>
                          </select>
                          {showCustom && (
                            <input
                              type="text"
                              value={st.domain === 'Other' ? '' : st.domain || ''}
                              placeholder="Custom domain..."
                              onChange={(e) =>
                                handleUpdateStudentInternship(st.id, {
                                  domain: e.target.value,
                                  course: e.target.value,
                                })
                              }
                              onBlur={(e) =>
                                handleUpdateStudentInternship(
                                  st.id,
                                  { domain: e.target.value, course: e.target.value },
                                  true
                                )
                              }
                              className="mt-1 h-7 w-full rounded-md border border-neutral-300 bg-neutral-50 px-2 text-[11px]"
                            />
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="date"
                            value={st.startDate || '2026-09-14'}
                            onChange={(e) =>
                              handleUpdateStudentInternship(
                                st.id,
                                { startDate: e.target.value },
                                true
                              )
                            }
                            className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium tabular-nums"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="date"
                            value={st.endDate || '2026-10-14'}
                            onChange={(e) =>
                              handleUpdateStudentInternship(
                                st.id,
                                { endDate: e.target.value },
                                true
                              )
                            }
                            className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium tabular-nums"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="text"
                            value={st.duration ?? '30 Days'}
                            onChange={(e) =>
                              handleUpdateStudentInternship(st.id, { duration: e.target.value })
                            }
                            onBlur={(e) =>
                              handleUpdateStudentInternship(
                                st.id,
                                { duration: e.target.value },
                                true
                              )
                            }
                            className="h-7 w-20 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium ${
                              offerSent
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-neutral-100 text-neutral-500'
                            }`}
                          >
                            {offerSent ? 'Sent' : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setRightPanel({
                                isOpen: true,
                                type: 'student-report',
                                title: st.name,
                                data: st,
                              })
                            }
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
                      <td colSpan={8} className="py-10 text-center text-neutral-400">
                        No allocations match your filters.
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
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-200/80 bg-white p-2">
            <input
              type="text"
              value={trackSearch}
              onChange={(e) => setTrackSearch(e.target.value)}
              placeholder="Search tracks, mentors, skills..."
              className="h-9 flex-1 min-w-[200px] rounded-lg border border-transparent bg-neutral-50/80 px-3 text-xs font-medium text-neutral-950 focus:border-neutral-300 focus:bg-white focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-1">
              {trackCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTrackCategory(cat)}
                  className={`h-8 rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                    trackCategory === cat
                      ? 'bg-neutral-950 text-white'
                      : 'text-neutral-600 hover:bg-neutral-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTracks.map((track) => (
              <div
                key={track.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white p-4 transition hover:border-neutral-400"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium uppercase tracking-wider text-neutral-400">
                      {track.category}
                    </span>
                    <span className="font-mono text-neutral-500">{track.duration}</span>
                  </div>
                  <h3 className="font-heading text-sm font-semibold text-neutral-950">
                    {track.title}
                  </h3>
                  <p className="text-xs text-neutral-500 line-clamp-2">{track.description}</p>
                  <div className="text-[11.5px] font-medium text-neutral-700">
                    Mentor: {track.mentor}
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(track.skills || []).slice(0, 4).map((sk: string, idx: number) => (
                      <span
                        key={idx}
                        className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-[10.5px] text-neutral-600"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2.5">
                  <select
                    value={track.status || 'Active'}
                    onChange={(e) =>
                      handleUpdateInternshipTrack(track.id, { status: e.target.value })
                    }
                    className="h-7 rounded-md border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-medium text-emerald-700 cursor-pointer"
                  >
                    {['Active', 'Enrolling', 'Upcoming', 'Completed', 'On Hold', 'Archived'].map(
                      (s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      )
                    )}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      setRightPanel({
                        isOpen: true,
                        type: 'internship-edit',
                        title: track.title,
                        data: track,
                      })
                    }
                    className="h-7 rounded-md border border-neutral-200 bg-white px-2.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Edit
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
