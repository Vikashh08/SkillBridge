import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileUp,
  GraduationCap,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { SlideDrawer } from '../../components/student/SlideDrawer';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
import type { OnetSkill } from '../../types';

interface SemesterRecord {
  semester: number;
  gpa: number;
  credits?: number;
}

interface EducationRecord {
  id: string;
  institution_name: string;
  education_level: 'bachelors' | 'masters' | 'diploma' | 'high_school' | 'other';
  degree: string;
  branch: string | null;
  start_year: number | null;
  graduation_year: number | null;
  current_semester: number | null;
  cgpa: number | null;
  relevant_subjects: string[];
  academic_projects: string | null;
  backlogs_count: number;
  disclose_backlogs: boolean;
  semester_records: SemesterRecord[];
  transcript_document_id: string | null;
  transcript_filename?: string | null;
  verification_status: 'unverified' | 'pending' | 'verified';
  skills: Array<{ skillId: string; skillName: string; externalId: string }>;
}

const LEVEL_LABELS: Record<EducationRecord['education_level'], string> = {
  bachelors: "Bachelor's Degree",
  masters: "Master's Degree",
  diploma: 'Diploma',
  high_school: 'High School (12th)',
  other: 'Other',
};

export function AcademicDetailsPage() {
  const [records, setRecords] = useState<EducationRecord[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showOptional, setShowOptional] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [institutionName, setInstitutionName] = useState('');
  const [educationLevel, setEducationLevel] = useState<EducationRecord['education_level']>('bachelors');
  const [degree, setDegree] = useState('');
  const [branch, setBranch] = useState('');
  const [startYear, setStartYear] = useState(2023);
  const [graduationYear, setGraduationYear] = useState(2027);
  const [currentSemester, setCurrentSemester] = useState(6);
  const [cgpa, setCgpa] = useState('');
  const [subjectsInput, setSubjectsInput] = useState('');
  const [academicProjects, setAcademicProjects] = useState('');
  const [discloseBacklogs, setDiscloseBacklogs] = useState(false);
  const [backlogsCount, setBacklogsCount] = useState(0);
  const [semesterRows, setSemesterRows] = useState<SemesterRecord[]>([
    { semester: 1, gpa: 8.2, credits: 20 },
    { semester: 2, gpa: 8.5, credits: 22 },
  ]);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [transcriptDocId, setTranscriptDocId] = useState<string | null>(null);
  const [transcriptName, setTranscriptName] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [eduRes, taxRes] = await Promise.all([
      apiRequest<{ educationRecords: EducationRecord[] }>('/api/students/me/education'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
    ]);
    setRecords(eduRes.educationRecords);
    setTaxonomy(taxRes.skills);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditingId(null);
    setInstitutionName('');
    setEducationLevel('bachelors');
    setDegree('');
    setBranch('');
    setStartYear(2023);
    setGraduationYear(2027);
    setCurrentSemester(6);
    setCgpa('');
    setSubjectsInput('');
    setAcademicProjects('');
    setDiscloseBacklogs(false);
    setBacklogsCount(0);
    setSemesterRows([
      { semester: 1, gpa: 8.2, credits: 20 },
      { semester: 2, gpa: 8.5, credits: 22 },
    ]);
    setSelectedSkillIds([]);
    setTranscriptDocId(null);
    setTranscriptName(null);
    setShowOptional(false);
    setDrawerOpen(true);
  };

  const openEdit = (r: EducationRecord) => {
    setEditingId(r.id);
    setInstitutionName(r.institution_name);
    setEducationLevel(r.education_level ?? 'bachelors');
    setDegree(r.degree);
    setBranch(r.branch ?? '');
    setStartYear(r.start_year ?? 2023);
    setGraduationYear(r.graduation_year ?? 2027);
    setCurrentSemester(r.current_semester ?? 6);
    setCgpa(r.cgpa !== null && r.cgpa !== undefined ? String(r.cgpa) : '');
    setSubjectsInput((r.relevant_subjects ?? []).join(', '));
    setAcademicProjects(r.academic_projects ?? '');
    setDiscloseBacklogs(Boolean(r.disclose_backlogs));
    setBacklogsCount(r.backlogs_count ?? 0);
    setSemesterRows(Array.isArray(r.semester_records) ? r.semester_records : []);
    setSelectedSkillIds((r.skills ?? []).map((s) => s.skillId));
    setTranscriptDocId(r.transcript_document_id ?? null);
    setTranscriptName(r.transcript_filename ?? null);
    setShowOptional(true);
    setDrawerOpen(true);
  };

  const handleUploadTranscript = async (file: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('documentType', 'transcript');
    const res = await apiRequest<{ document: { id: string; original_filename: string } }>(
      '/api/portfolios/me/documents',
      { method: 'POST', body: fd },
    );
    setTranscriptDocId(res.document.id);
    setTranscriptName(res.document.original_filename);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const payload = {
      institutionName,
      educationLevel,
      degree,
      branch: branch || undefined,
      startYear: Number(startYear),
      graduationYear: Number(graduationYear),
      currentSemester: Number(currentSemester),
      cgpa: cgpa ? Number(cgpa) : null,
      relevantSubjects: subjectsInput.split(',').map((s) => s.trim()).filter(Boolean),
      academicProjects: academicProjects.trim() || null,
      backlogsCount: discloseBacklogs ? Number(backlogsCount) : 0,
      discloseBacklogs,
      semesterRecords: semesterRows.map((s) => ({
        semester: Number(s.semester),
        gpa: Number(s.gpa),
        credits: s.credits ? Number(s.credits) : undefined,
      })),
      transcriptDocumentId: transcriptDocId,
      skillIds: selectedSkillIds,
    };

    if (editingId) {
      await apiRequest(`/api/students/me/education/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setMsg('Education details updated.');
    } else {
      await apiRequest('/api/students/me/education', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMsg('Education record added.');
    }
    setDrawerOpen(false);
    await loadAll();
  };

  const handleRequestVerification = async (id: string) => {
    await apiRequest(`/api/students/me/education/${id}/verify-request`, { method: 'POST' });
    setMsg('Verification request sent to your college admin.');
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/students/me/education/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const trendData = records.find(
    (r) => Array.isArray(r.semester_records) && r.semester_records.length > 0,
  )?.semester_records;

  return (
    <DashboardLayout
      title="Profile"
      subtitle="Keep your degrees, semester grades, subjects, and transcripts organized."
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--sb-primary)' }}
        >
          <Plus className="h-4 w-4" /> Add Education
        </button>
      }
    >
      <StudentHubTabs hub="profile" />

      {msg && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm font-medium text-[#0F766E]">
          {msg}
        </div>
      )}

      {records.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
          <GraduationCap className="h-10 w-10 text-[#2767B5] mx-auto" />
          <h3 className="text-base font-bold text-[#12203A]">No education added yet</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Add your current degree and previous schooling so employers see your academic background clearly.
          </p>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Your First Degree
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-5">
            {records.map((r) => (
              <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#2767B5] bg-blue-50 px-2.5 py-0.5 rounded-full">
                        {LEVEL_LABELS[r.education_level] ?? r.education_level}
                      </span>
                      {r.verification_status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                          <CheckCircle2 className="h-3 w-3" /> Verified
                        </span>
                      ) : r.verification_status === 'pending' ? (
                        <span className="rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold">
                          Verification Pending
                        </span>
                      ) : null}
                    </div>
                    <h3 className="text-base font-bold text-[#12203A] mt-2">
                      {r.degree} {r.branch ? `· ${r.branch}` : ''}
                    </h3>
                    <p className="text-sm text-slate-600">{r.institution_name}</p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => openEdit(r)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#2767B5]" title="Edit">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => void handleDelete(r.id)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-red-600" title="Remove">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 text-xs bg-slate-50 rounded-xl p-3">
                  <div>
                    <div className="text-slate-400">Timeline</div>
                    <div className="font-semibold text-[#12203A]">
                      {r.start_year ?? '—'} – {r.graduation_year ?? '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Semester</div>
                    <div className="font-semibold text-[#12203A]">Sem {r.current_semester ?? '—'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Score / CGPA</div>
                    <div className="font-semibold text-[#12203A]">{r.cgpa ?? '—'}</div>
                  </div>
                </div>

                {r.relevant_subjects?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.relevant_subjects.map((subj) => (
                      <span key={subj} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                        {subj}
                      </span>
                    ))}
                  </div>
                )}

                {r.skills?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.skills.map((s) => (
                      <span key={s.skillId} className="rounded-full bg-teal-50 text-[#0F766E] border border-teal-200 px-2.5 py-0.5 text-xs font-medium">
                        {s.skillName}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-500">
                    {r.transcript_filename ? `Transcript: ${r.transcript_filename}` : 'No transcript attached'}
                  </span>
                  {r.verification_status === 'unverified' && (
                    <button
                      onClick={() => void handleRequestVerification(r.id)}
                      className="inline-flex items-center gap-1 font-semibold text-[#2767B5] hover:underline"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> Verify with College
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {trendData && trendData.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h3 className="text-sm font-bold text-[#12203A] flex items-center gap-2 mb-3">
                <TrendingUp className="h-4 w-4 text-[#1AA097]" /> Semester Grade Trend
              </h3>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="semester" tickFormatter={(v) => `Sem ${v}`} tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 10]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="gpa" name="SGPA" stroke="#1AA097" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Edit Education Record' : 'Add Education Record'}
        subtitle="Start with the core degree info, and expand optional sections if needed."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">School / College / University *</label>
            <input
              required
              value={institutionName}
              onChange={(e) => setInstitutionName(e.target.value)}
              placeholder="e.g. State University of Technology"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Education Level</label>
              <select
                value={educationLevel}
                onChange={(e) => setEducationLevel(e.target.value as EducationRecord['education_level'])}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {Object.entries(LEVEL_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Degree Name *</label>
              <input
                required
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
                placeholder="e.g. B.Tech"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Branch / Specialization</label>
            <input
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="e.g. Computer Science"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start</label>
              <input
                type="number"
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Grad Year</label>
              <input
                type="number"
                value={graduationYear}
                onChange={(e) => setGraduationYear(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
              <input
                type="number"
                value={currentSemester}
                onChange={(e) => setCurrentSemester(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">CGPA / %</label>
              <input
                value={cgpa}
                onChange={(e) => setCgpa(e.target.value)}
                placeholder="8.6"
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowOptional((v) => !v)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#12203A]"
          >
            <span>Optional Details (Subjects, Grades, Transcript, Skills)</span>
            {showOptional ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showOptional && (
            <div className="space-y-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Relevant Subjects</label>
                <input
                  value={subjectsInput}
                  onChange={(e) => setSubjectsInput(e.target.value)}
                  placeholder="DBMS, Operating Systems, Algorithms"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Projects</label>
                <textarea
                  rows={2}
                  value={academicProjects}
                  onChange={(e) => setAcademicProjects(e.target.value)}
                  placeholder="Key coursework or capstone highlights"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">Semester GPAs</label>
                  <button
                    type="button"
                    onClick={() =>
                      setSemesterRows((prev) => [
                        ...prev,
                        { semester: prev.length + 1, gpa: 8.5, credits: 20 },
                      ])
                    }
                    className="text-xs font-semibold text-[#2767B5] hover:underline"
                  >
                    + Add Sem
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {semesterRows.map((row, idx) => (
                    <div key={idx} className="bg-white rounded-lg p-1.5 border border-slate-200 text-xs flex items-center gap-1">
                      <span className="text-slate-400">S{row.semester}</span>
                      <input
                        type="number"
                        step="0.01"
                        value={row.gpa}
                        onChange={(e) => {
                          const next = [...semesterRows];
                          next[idx] = { ...row, gpa: Number(e.target.value) };
                          setSemesterRows(next);
                        }}
                        className="w-full text-xs focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={discloseBacklogs}
                    onChange={(e) => setDiscloseBacklogs(e.target.checked)}
                  />
                  Disclose backlogs (optional)
                </label>
                {discloseBacklogs && (
                  <input
                    type="number"
                    min={0}
                    value={backlogsCount}
                    onChange={(e) => setBacklogsCount(Number(e.target.value))}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                  />
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-1">
                  <FileUp className="h-3.5 w-3.5 text-[#1AA097]" /> Transcript PDF
                </label>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => void handleUploadTranscript(e.target.files?.[0] ?? null)}
                  className="w-full text-xs"
                />
                {transcriptName && <div className="text-xs text-[#0F766E] mt-1">✓ {transcriptName}</div>}
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">Coursework Skills</div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {taxonomy.slice(0, 12).map((sk) => {
                    const active = selectedSkillIds.includes(sk.id);
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() =>
                          setSelectedSkillIds((prev) =>
                            prev.includes(sk.id) ? prev.filter((id) => id !== sk.id) : [...prev, sk.id],
                          )
                        }
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                          active
                            ? 'bg-[#12203A] text-white border-[#12203A]'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {sk.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-[#2767B5] hover:bg-blue-600 py-2.5 text-sm font-semibold text-white"
          >
            {editingId ? 'Save Changes' : 'Save Education'}
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
