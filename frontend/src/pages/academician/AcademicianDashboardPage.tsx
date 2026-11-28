import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, Check, Download, Info, Plus, Sparkles, X } from 'lucide-react';
import { API_BASE, apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { JobPosting, OnetSkill } from '../../types';

interface CourseItem {
  id: string;
  code: string;
  name: string;
  department: string;
  program?: string;
  semester?: string;
  outcomes: Array<{ id: string; code: string; description: string }>;
}

interface HeatmapResponse {
  courses: Array<{ id: string; code: string; name: string; department: string }>;
  skills: Array<{ id: string; name: string; external_id: string }>;
  cells: Array<{
    course_id: string;
    outcome_skill_id: string;
    skill_id: string;
    coverage_level: string;
    review_status: 'pending_review' | 'confirmed' | 'rejected';
    outcome_code: string;
  }>;
}

interface CourseGapResponse {
  course: { code: string; name: string };
  coveredSkills: Array<{ id: string; name: string; external_id: string; coverage_level: string }>;
  potentialCurriculumGaps: Array<{
    id: string;
    name: string;
    external_id: string;
    job_demand_count: number;
  }>;
  advisoryNote: string;
}

export function AcademicianDashboardPage() {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [skills, setSkills] = useState<OnetSkill[]>([]);
  const [collaborations, setCollaborations] = useState<JobPosting[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [gapReport, setGapReport] = useState<CourseGapResponse | null>(null);

  // Course creation
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [department, setDepartment] = useState('Computer Science');

  // Outcome creation
  const [outcomeCode, setOutcomeCode] = useState('LO-3');
  const [outcomeDesc, setOutcomeDesc] = useState('');
  const [selectedOutcomeId, setSelectedOutcomeId] = useState('');
  const [mapSkillId, setMapSkillId] = useState('');

  const loadAll = useCallback(async () => {
    const [cRes, hRes, sRes, jRes] = await Promise.all([
      apiRequest<{ courses: CourseItem[] }>('/api/courses'),
      apiRequest<HeatmapResponse>('/api/courses/heatmap'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
      apiRequest<{ jobs: JobPosting[] }>('/api/jobs'),
    ]);
    setCourses(cRes.courses);
    setHeatmap(hRes);
    setSkills(sRes.skills);
    setCollaborations(
      jRes.jobs.filter((j) =>
        ['sponsored_project', 'research', 'guest_lecture'].includes(j.opportunity_type),
      ),
    );
    if (!selectedCourseId && cRes.courses[0]) {
      setSelectedCourseId(cRes.courses[0].id);
      if (cRes.courses[0].outcomes[0]) setSelectedOutcomeId(cRes.courses[0].outcomes[0].id);
    }
    if (!mapSkillId && sRes.skills[0]) setMapSkillId(sRes.skills[0].id);
  }, [selectedCourseId, mapSkillId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedCourseId) return;
    apiRequest<CourseGapResponse>(`/api/courses/${selectedCourseId}/gaps`)
      .then(setGapReport)
      .catch(() => setGapReport(null));
    const current = courses.find((c) => c.id === selectedCourseId);
    if (current?.outcomes[0]) setSelectedOutcomeId(current.outcomes[0].id);
  }, [selectedCourseId, courses]);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/courses', {
      method: 'POST',
      body: JSON.stringify({ code: courseCode, name: courseName, department }),
    });
    setCourseCode('');
    setCourseName('');
    await loadAll();
  };

  const handleAddOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    await apiRequest(`/api/courses/${selectedCourseId}/outcomes`, {
      method: 'POST',
      body: JSON.stringify({ code: outcomeCode, description: outcomeDesc }),
    });
    setOutcomeDesc('');
    await loadAll();
  };

  const handleMapOutcome = async (autoSuggest: boolean) => {
    if (!selectedCourseId || !selectedOutcomeId) return;
    await apiRequest(`/api/courses/${selectedCourseId}/skill-mappings`, {
      method: 'POST',
      body: JSON.stringify({
        outcomeId: selectedOutcomeId,
        skillId: autoSuggest ? undefined : mapSkillId,
        coverageLevel: 'practiced',
        autoSuggest,
      }),
    });
    await loadAll();
  };

  const handleReviewCell = async (outcomeSkillId: string, reviewStatus: 'confirmed' | 'rejected') => {
    await apiRequest(`/api/courses/outcome-skills/${outcomeSkillId}`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewStatus }),
    });
    await loadAll();
  };

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);
  const displayedSkills = heatmap?.skills.slice(0, 8) ?? [];
  const pendingCells = heatmap?.cells.filter((c) => c.review_status === 'pending_review') ?? [];

  return (
    <DashboardLayout
      title="Academician Curriculum Mapping & Gap Analysis"
      subtitle="Map course learning outcomes to O*NET skills and inspect curriculum coverage heatmaps"
    >
      {/* Curriculum-to-Skills Heatmap */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-6 overflow-x-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-[#12203A]">Curriculum-to-O*NET Skills Heatmap</h2>
            <p className="text-xs text-slate-500">
              Rows represent courses; columns represent standardized O*NET concepts and mapping confirmation status.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-[#1AA097]" /> Confirmed
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-amber-300" /> Pending Review
            </span>
          </div>
        </div>

        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="text-left py-2 pr-4 font-semibold text-[#12203A]">Course</th>
              {displayedSkills.map((sk) => (
                <th key={sk.id} className="py-2 px-2 text-center font-medium text-slate-600 min-w-[95px]">
                  {sk.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {heatmap?.courses.map((course) => (
              <tr key={course.id} className="border-b border-slate-100">
                <td className="py-2.5 pr-4 font-semibold text-[#12203A]">
                  {course.code} — {course.name}
                </td>
                {displayedSkills.map((sk) => {
                  const cell = heatmap.cells.find(
                    (c) =>
                      c.course_id === course.id &&
                      c.skill_id === sk.id &&
                      c.review_status !== 'rejected',
                  );
                  return (
                    <td key={sk.id} className="py-2 px-2 text-center">
                      {cell ? (
                        <span
                          className={`inline-block rounded px-2 py-1 font-semibold capitalize ${
                            cell.review_status === 'confirmed'
                              ? 'bg-[#1AA097]/20 text-[#12203A]'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {cell.coverage_level}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pending AI Outcome Mappings */}
      {pendingCells.length > 0 && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl p-5">
          <h3 className="font-bold text-sm text-[#12203A] mb-3">
            Pending Curriculum Skill Mappings ({pendingCells.length})
          </h3>
          <div className="grid sm:grid-cols-2 gap-3">
            {pendingCells.map((cell) => {
              const c = courses.find((x) => x.id === cell.course_id);
              const s = skills.find((x) => x.id === cell.skill_id);
              return (
                <div
                  key={cell.outcome_skill_id}
                  className="bg-white rounded-lg p-3 border border-amber-200 flex items-center justify-between gap-2"
                >
                  <div className="text-xs">
                    <div className="font-semibold text-[#12203A]">
                      {c?.code} ({cell.outcome_code}) → {s?.name}
                    </div>
                    <div className="text-slate-500">Level: {cell.coverage_level}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => void handleReviewCell(cell.outcome_skill_id, 'confirmed')}
                      className="rounded bg-[#1AA097] text-white p-1.5"
                      title="Confirm mapping"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => void handleReviewCell(cell.outcome_skill_id, 'rejected')}
                      className="rounded border border-slate-300 text-slate-600 p-1.5"
                      title="Reject mapping"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Course & Outcome Editor */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="font-bold text-[#12203A]">Manage Course &amp; Outcome Mapping</h2>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}: {c.name} ({c.department})
                </option>
              ))}
            </select>

            {selectedCourse && (
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Map Learning Outcome to O*NET Skill
                </div>
                <select
                  value={selectedOutcomeId}
                  onChange={(e) => setSelectedOutcomeId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {selectedCourse.outcomes.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code}: {o.description}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={mapSkillId}
                    onChange={(e) => setMapSkillId(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {skills.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.external_id})</option>
                    ))}
                  </select>
                  <button
                    onClick={() => void handleMapOutcome(false)}
                    className="rounded-lg bg-[#2767B5] text-white px-3 py-2 text-xs font-semibold"
                  >
                    Map Skill
                  </button>
                  <button
                    onClick={() => void handleMapOutcome(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#12203A] text-white px-3 py-2 text-xs font-semibold"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#1AA097]" /> AI Suggest
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleAddOutcome} className="pt-4 border-t border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-[#12203A]">Add Learning Outcome</div>
              <div className="flex gap-2">
                <input
                  required
                  value={outcomeCode}
                  onChange={(e) => setOutcomeCode(e.target.value)}
                  placeholder="LO-3"
                  className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  required
                  value={outcomeDesc}
                  onChange={(e) => setOutcomeDesc(e.target.value)}
                  placeholder="Describe measurable learning objective..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#1AA097] text-white px-3 py-1.5 text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            </form>
          </div>

          <form
            onSubmit={handleCreateCourse}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
          >
            <h3 className="font-bold text-sm text-[#12203A] flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-[#2767B5]" /> Add New Course
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="CS-410"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Cloud Security Engineering"
                className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Department"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#12203A] text-white px-4 py-2 text-xs font-semibold"
            >
              Create Course
            </button>
          </form>
        </div>

        {/* Course Gap Report */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm h-fit">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="font-bold text-[#12203A]">
                Course-Level Curriculum Gap Analysis ({gapReport?.course.code ?? '—'})
              </h2>
              {selectedCourseId && (
                <a
                  href={`${API_BASE}/api/courses/${selectedCourseId}/export`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#2767B5] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </a>
              )}
            </div>
          {gapReport && (
            <>
              <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-slate-700 flex items-start gap-2 mb-4">
                <Info className="h-4 w-4 text-[#2767B5] shrink-0 mt-0.5" />
                <span>{gapReport.advisoryNote}</span>
              </div>

              <div className="mb-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Covered O*NET Skills ({gapReport.coveredSkills.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {gapReport.coveredSkills.map((sk) => (
                    <span
                      key={sk.id}
                      className="rounded-full bg-[#1AA097]/15 text-[#1AA097] px-3 py-1 text-xs font-semibold"
                    >
                      {sk.name} ({sk.coverage_level})
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  In-Demand Industry Skills Not Mapped to This Course ({gapReport.potentialCurriculumGaps.length})
                </div>
                <div className="space-y-2">
                  {gapReport.potentialCurriculumGaps.map((g) => (
                    <div
                      key={g.id}
                      className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#12203A]">{g.name}</span>{' '}
                        <span className="text-slate-500">(O*NET {g.external_id})</span>
                      </div>
                      <span className="font-semibold text-[#2767B5]">
                        Requested in {g.job_demand_count} job(s)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
          </div>

          {/* Industry Collaborations & Guest Lectures */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="font-bold text-[#12203A] mb-3 flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-[#1AA097]" /> Industry Projects &amp; Guest Lectures ({collaborations.length})
            </h2>
            <div className="space-y-2.5">
              {collaborations.map((col) => (
                <div key={col.id} className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#12203A]">{col.title}</span>
                    <span className="rounded-full bg-[#2767B5]/10 text-[#2767B5] px-2 py-0.5 capitalize font-medium">
                      {col.opportunity_type.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-slate-600 mt-1">
                    {col.organization_name} · {col.location} {col.duration ? `· ${col.duration}` : ''}
                  </div>
                </div>
              ))}
              {collaborations.length === 0 && (
                <p className="text-xs text-slate-500">No guest lectures or sponsored projects posted yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
