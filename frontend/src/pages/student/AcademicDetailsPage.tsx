import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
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

export function AcademicDetailsPage() {
  const [records, setRecords] = useState<EducationRecord[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // Form states
  const [institutionName, setInstitutionName] = useState('');
  const [educationLevel, setEducationLevel] = useState<EducationRecord['education_level']>('bachelors');
  const [degree, setDegree] = useState('');
  const [branch, setBranch] = useState('');
  const [startYear, setStartYear] = useState(2023);
  const [graduationYear, setGraduationYear] = useState(2027);
  const [currentSemester, setCurrentSemester] = useState(6);
  const [cgpa, setCgpa] = useState('8.60');
  const [subjectsInput, setSubjectsInput] = useState('');
  const [academicProjects, setAcademicProjects] = useState('');
  const [discloseBacklogs, setDiscloseBacklogs] = useState(false);
  const [backlogsCount, setBacklogsCount] = useState(0);
  const [semesterRows, setSemesterRows] = useState<SemesterRecord[]>([
    { semester: 1, gpa: 8.2, credits: 20 },
    { semester: 2, gpa: 8.5, credits: 22 },
    { semester: 3, gpa: 8.8, credits: 22 },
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

  const resetForm = () => {
    setEditingId(null);
    setInstitutionName('');
    setEducationLevel('bachelors');
    setDegree('');
    setBranch('');
    setStartYear(2023);
    setGraduationYear(2027);
    setCurrentSemester(6);
    setCgpa('8.60');
    setSubjectsInput('');
    setAcademicProjects('');
    setDiscloseBacklogs(false);
    setBacklogsCount(0);
    setSemesterRows([
      { semester: 1, gpa: 8.2, credits: 20 },
      { semester: 2, gpa: 8.5, credits: 22 },
      { semester: 3, gpa: 8.8, credits: 22 },
    ]);
    setSelectedSkillIds([]);
    setTranscriptDocId(null);
    setTranscriptName(null);
  };

  const startEdit = (r: EducationRecord) => {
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
    setMsg(`Transcript "${res.document.original_filename}" attached cleanly.`);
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
      setMsg('Education record updated.');
    } else {
      await apiRequest('/api/students/me/education', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMsg('Education record saved.');
    }
    resetForm();
    await loadAll();
  };

  const handleRequestVerification = async (id: string) => {
    await apiRequest(`/api/students/me/education/${id}/verify-request`, { method: 'POST' });
    setMsg('Verification request sent to your institution.');
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/students/me/education/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const trendData =
    records.find((r) => Array.isArray(r.semester_records) && r.semester_records.length > 0)?.semester_records ??
    semesterRows;

  return (
    <DashboardLayout
      title="Academic Details"
      subtitle="Structured degrees, previous education, semester GPA trends, relevant subjects, optional backlogs disclosure, transcripts, and course-to-skill mapping"
    >
      {msg && (
        <div className="mb-5 rounded-xl bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-3 text-sm font-medium text-[#12203A]">
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#2767B5]" />
              {editingId ? 'Edit Education Record' : 'Add Education Record'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs text-slate-500 hover:underline">
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <input
              required
              value={institutionName}
              onChange={(e) => setInstitutionName(e.target.value)}
              placeholder="College / University / School"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value as EducationRecord['education_level'])}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="bachelors">Undergraduate (B.Tech / B.E. / B.S.)</option>
              <option value="masters">Postgraduate (M.Tech / M.S.)</option>
              <option value="diploma">Diploma / Polytechnic</option>
              <option value="high_school">Previous Education (12th / High School)</option>
              <option value="other">Other Program</option>
            </select>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <input
              required
              value={degree}
              onChange={(e) => setDegree(e.target.value)}
              placeholder="Degree / Certificate (e.g. B.Tech CSE)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="Specialization / Branch"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Start Year</label>
              <input
                type="number"
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Grad Year</label>
              <input
                type="number"
                value={graduationYear}
                onChange={(e) => setGraduationYear(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Semester</label>
              <input
                type="number"
                value={currentSemester}
                onChange={(e) => setCurrentSemester(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">CGPA / %</label>
              <input
                value={cgpa}
                onChange={(e) => setCgpa(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>

          <input
            value={subjectsInput}
            onChange={(e) => setSubjectsInput(e.target.value)}
            placeholder="Relevant Subjects (DBMS, Operating Systems, Algorithms, Computer Networks)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />

          <textarea
            rows={2}
            value={academicProjects}
            onChange={(e) => setAcademicProjects(e.target.value)}
            placeholder="Academic coursework projects & capstone highlights..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />

          {/* Semester-wise GPA */}
          <div className="p-3 rounded-xl bg-[#F1F5F9] border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#12203A]">Semester-wise Performance</span>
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
                + Add Semester
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {semesterRows.map((row, idx) => (
                <div key={idx} className="bg-white rounded-lg p-2 border border-slate-200 text-xs flex items-center gap-1.5">
                  <span className="text-slate-500 font-semibold">S{row.semester}</span>
                  <input
                    type="number"
                    step="0.01"
                    value={row.gpa}
                    onChange={(e) => {
                      const next = [...semesterRows];
                      next[idx] = { ...row, gpa: Number(e.target.value) };
                      setSemesterRows(next);
                    }}
                    className="w-full border border-slate-200 rounded px-1.5 py-0.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Optional Backlogs Disclosure + Transcript */}
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <label className="flex items-center gap-2 font-semibold text-[#12203A] cursor-pointer">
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
                  placeholder="Active / historical count"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                />
              )}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="font-semibold text-[#12203A] flex items-center gap-1.5">
                <FileUp className="h-3.5 w-3.5 text-[#1AA097]" /> Academic Transcript (PDF)
              </div>
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => void handleUploadTranscript(e.target.files?.[0] ?? null)}
                className="w-full text-[11px] text-slate-600"
              />
              {transcriptName && (
                <div className="text-[11px] text-[#1AA097] font-medium truncate">✓ {transcriptName}</div>
              )}
            </div>
          </div>

          {/* Course-to-skill association */}
          <div>
            <div className="text-xs font-semibold text-slate-700 mb-1.5">
              Course-to-Skill Association (link O*NET skills learned in coursework)
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {taxonomy.slice(0, 14).map((sk) => {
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
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                      active
                        ? 'bg-[#12203A] text-white border-[#12203A]'
                        : 'bg-[#F1F5F9] text-slate-700 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> {editingId ? 'Update Education Record' : 'Save Education Record'}
          </button>
        </form>

        {/* Right Column: Trend Chart + Records */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <h2 className="font-bold text-[#12203A] flex items-center gap-2 mb-1">
              <TrendingUp className="h-4 w-4 text-[#1AA097]" /> Academic Performance Trend
            </h2>
            <p className="text-xs text-slate-500 mb-3">Semester-by-semester GPA progression</p>
            <div className="h-48 w-full">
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

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
            <h2 className="font-bold text-[#12203A]">Education History ({records.length})</h2>
            {records.length === 0 ? (
              <p className="text-sm text-slate-500">No education records yet. Add your degree or previous schooling.</p>
            ) : (
              records.map((r) => (
                <div key={r.id} className="p-4 rounded-xl bg-[#F1F5F9] border border-slate-200 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#12203A] text-sm">
                          {r.degree} {r.branch ? `— ${r.branch}` : ''}
                        </span>
                        <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          {r.education_level}
                        </span>
                        {r.verification_status === 'verified' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-semibold">
                            <CheckCircle2 className="h-3 w-3" /> Verified by Institution
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold capitalize">
                            {r.verification_status}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-700 font-medium mt-0.5">{r.institution_name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {r.start_year ?? '—'}–{r.graduation_year ?? '—'} · Sem {r.current_semester ?? '—'} · CGPA: {r.cgpa ?? '—'}
                        {r.disclose_backlogs ? ` · Backlogs: ${r.backlogs_count}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => startEdit(r)}
                        className="p-1.5 rounded-lg hover:bg-white text-slate-500 hover:text-[#2767B5]"
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => void handleDelete(r.id)}
                        className="p-1.5 rounded-lg hover:bg-white text-slate-400 hover:text-red-600"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {r.relevant_subjects?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {r.relevant_subjects.map((subj) => (
                        <span key={subj} className="rounded bg-white px-2 py-0.5 text-[11px] text-slate-700 border border-slate-200">
                          {subj}
                        </span>
                      ))}
                    </div>
                  )}

                  {r.skills?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {r.skills.map((s) => (
                        <span key={s.skillId} className="rounded-full bg-[#1AA097]/15 text-[#0F766E] px-2 py-0.5 text-[11px] font-medium">
                          {s.skillName}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 text-xs">
                    {r.transcript_filename ? (
                      <span className="text-[#2767B5] font-medium">Transcript: {r.transcript_filename}</span>
                    ) : (
                      <span className="text-slate-400">No transcript attached</span>
                    )}
                    {r.verification_status === 'unverified' && (
                      <button
                        onClick={() => void handleRequestVerification(r.id)}
                        className="inline-flex items-center gap-1 font-semibold text-[#2767B5] hover:underline"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" /> Request Institution Verification
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
