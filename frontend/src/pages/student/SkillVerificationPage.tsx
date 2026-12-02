import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  GitMerge,
  Link2,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { ProficiencyBadge, VerificationTierBadge } from '../../components/student/SkillBadges';

interface EvidenceItem {
  id: string;
  evidence_type: string;
  reference_title: string;
  reference_url: string | null;
  verified_status: string;
}

interface AssessmentRow {
  id: string;
  assessment_title: string;
  score: number;
  passed: boolean;
}

interface VerifiedSkillRow {
  id: string;
  skill_id: string;
  skill_name: string;
  external_id: string;
  proficiency: string;
  verificationTier: string;
  evidenceItems: EvidenceItem[];
  assessments: AssessmentRow[];
}

interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
}

export function SkillVerificationPage() {
  const [skills, setSkills] = useState<VerifiedSkillRow[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; title: string }>>([]);
  const [certs, setCerts] = useState<Array<{ id: string; title: string }>>([]);
  const [summary, setSummary] = useState({
    total: 0,
    assessed: 0,
    endorsed: 0,
    evidenceAttached: 0,
    notVerified: 0,
  });
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // Quiz modal
  const [quizSkill, setQuizSkill] = useState<{ id: string; name: string } | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const loadAll = useCallback(async () => {
    const res = await apiRequest<{
      skills: VerifiedSkillRow[];
      availableProjects: Array<{ id: string; title: string }>;
      availableCertificates: Array<{ id: string; title: string }>;
      summary: typeof summary;
    }>('/api/students/me/verification');
    setSkills(res.skills);
    setProjects(res.availableProjects);
    setCerts(res.availableCertificates);
    setSummary(res.summary);
    if (!selectedSkillId && res.skills.length > 0) {
      setSelectedSkillId(res.skills[0].skill_id);
    }
  }, [selectedSkillId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleLinkEvidence = async (
    skillId: string,
    evidenceType: 'project' | 'certificate',
    referenceId: string,
  ) => {
    if (!referenceId) return;
    await apiRequest('/api/students/me/verification/link-evidence', {
      method: 'POST',
      body: JSON.stringify({ skillId, evidenceType, referenceId }),
    });
    setMsg(`Attached ${evidenceType} evidence successfully!`);
    await loadAll();
  };

  const handleRequestEndorsement = async (skillId: string) => {
    await apiRequest('/api/students/me/verification/request-endorsement', {
      method: 'POST',
      body: JSON.stringify({ skillId }),
    });
    setMsg('Faculty endorsement request submitted.');
    await loadAll();
  };

  const startAssessment = async (skillId: string, name: string) => {
    const res = await apiRequest<{ questions: QuizQuestion[] }>(`/api/students/me/assessments/${skillId}`);
    setQuizSkill({ id: skillId, name });
    setQuestions(res.questions);
    setAnswers({});
  };

  const submitAssessment = async () => {
    if (!quizSkill) return;
    const res = await apiRequest<{ score: number; passed: boolean; correctCount: number; totalQuestions: number }>(
      `/api/students/me/assessments/${quizSkill.id}`,
      { method: 'POST', body: JSON.stringify({ answers }) },
    );
    setQuizSkill(null);
    setMsg(
      res.passed
        ? `Passed ${quizSkill.name} Assessment (${res.score}%) — skill upgraded to Assessed & Verified!`
        : `Scored ${res.score}% (${res.correctCount}/${res.totalQuestions}). 60% required to verify.`,
    );
    await loadAll();
  };

  const graphSkill = skills.find((s) => s.skill_id === selectedSkillId) ?? skills[0];

  return (
    <DashboardLayout
      title="Skill Verification & Evidence Graph"
      subtitle="Distinguish self-reported claims from project/certificate evidence, faculty endorsements, and graded skill assessments"
    >
      {msg && (
        <div className="mb-5 rounded-xl bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-3 text-sm font-medium text-[#12203A]">
          {msg}
        </div>
      )}

      {/* Assessment Modal */}
      {quizSkill && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden">
            <div className="bg-[#12203A] text-white px-6 py-4 flex items-center justify-between">
              <div className="font-bold text-sm flex items-center gap-2">
                <Award className="h-4 w-4 text-[#1AA097]" /> Skill Assessment: {quizSkill.name}
              </div>
              <button onClick={() => setQuizSkill(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {questions.map((q, qIdx) => (
                <div key={q.id} className="space-y-2">
                  <div className="text-sm font-semibold text-[#12203A]">
                    {qIdx + 1}. {q.prompt}
                  </div>
                  <div className="space-y-1.5">
                    {q.options.map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer ${
                          answers[q.id] === oIdx
                            ? 'bg-[#2767B5]/10 border-[#2767B5] font-medium'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={answers[q.id] === oIdx}
                          onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <button
                onClick={() => void submitAssessment()}
                disabled={Object.keys(answers).length < questions.length}
                className="w-full rounded-xl bg-[#1AA097] hover:bg-teal-700 disabled:opacity-50 py-2.5 text-sm font-semibold text-white"
              >
                Submit &amp; Grade Assessment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trust Notice + 4-Tier KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs text-slate-500 font-medium flex items-center justify-between">
            Assessed Skills <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-[#12203A] mt-1">{summary.assessed}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs text-slate-500 font-medium flex items-center justify-between">
            Faculty Endorsed <UserCheck className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-2xl font-bold text-[#12203A] mt-1">{summary.endorsed}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs text-slate-500 font-medium flex items-center justify-between">
            Evidence Attached <Link2 className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-2xl font-bold text-[#12203A] mt-1">{summary.evidenceAttached}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs text-slate-500 font-medium flex items-center justify-between">
            Not Verified (Self-reported) <ShieldAlert className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-[#12203A] mt-1">{summary.notVerified}</div>
        </div>
      </div>

      {/* Visual Evidence Graph */}
      {graphSkill && (
        <div className="bg-[#12203A] text-white rounded-2xl p-6 mb-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <h2 className="font-bold text-sm uppercase tracking-wider text-[#1AA097] flex items-center gap-2">
              <GitMerge className="h-4 w-4" /> Visual Skill Evidence Graph: {graphSkill.skill_name}
            </h2>
            <span className="text-xs text-slate-300">
              Note: Resume keyword extraction alone never verifies a skill.
            </span>
          </div>

          <div className="grid md:grid-cols-3 gap-4 items-center">
            <div className="rounded-xl bg-white/10 border border-white/20 p-4 text-center">
              <div className="text-[11px] uppercase text-slate-300">1. Claimed Skill</div>
              <div className="font-bold text-base mt-1">{graphSkill.skill_name}</div>
              <div className="text-xs text-[#1AA097] capitalize mt-0.5">
                Reported: {graphSkill.proficiency}
              </div>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/20 p-4 space-y-1.5">
              <div className="text-[11px] uppercase text-slate-300 text-center">2. Linked Evidence Artifacts</div>
              {graphSkill.evidenceItems.length === 0 && graphSkill.assessments.length === 0 ? (
                <div className="text-xs text-amber-300 text-center py-2">
                  No project, certificate, or assessment linked yet
                </div>
              ) : (
                <>
                  {graphSkill.evidenceItems.map((ev) => (
                    <div key={ev.id} className="text-xs bg-white/10 rounded px-2.5 py-1 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3 w-3 text-[#1AA097] shrink-0" />
                      <span className="capitalize font-semibold">{ev.evidence_type}:</span> {ev.reference_title}
                    </div>
                  ))}
                  {graphSkill.assessments.map((a) => (
                    <div key={a.id} className="text-xs bg-emerald-500/20 rounded px-2.5 py-1">
                      Assessment: {a.score}% ({a.passed ? 'Passed' : 'Attempted'})
                    </div>
                  ))}
                </>
              )}
            </div>

            <div className="rounded-xl bg-white/10 border border-white/20 p-4 text-center">
              <div className="text-[11px] uppercase text-slate-300">3. Resulting Verification Tier</div>
              <div className="mt-2 inline-block">
                <VerificationTierBadge tier={graphSkill.verificationTier} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Skill Verification Matrix Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
        <h2 className="font-bold text-[#12203A]">Skill Verification Matrix ({skills.length})</h2>
        {skills.length === 0 ? (
          <p className="text-sm text-slate-500">Add O*NET skills in Skills Management first to verify them here.</p>
        ) : (
          skills.map((sk) => (
            <div
              key={sk.id}
              onClick={() => setSelectedSkillId(sk.skill_id)}
              className={`p-4 rounded-xl border cursor-pointer transition-all space-y-3 ${
                selectedSkillId === sk.skill_id
                  ? 'bg-[#2767B5]/5 border-[#2767B5]'
                  : 'bg-[#F1F5F9] border-slate-200'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-[#12203A]">{sk.skill_name}</span>
                  <span className="text-xs text-slate-500">O*NET {sk.external_id}</span>
                  <ProficiencyBadge level={sk.proficiency} />
                  <VerificationTierBadge tier={sk.verificationTier} />
                </div>

                <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {projects.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) void handleLinkEvidence(sk.skill_id, 'project', e.target.value);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="">+ Attach Project</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  )}
                  {certs.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) void handleLinkEvidence(sk.skill_id, 'certificate', e.target.value);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="">+ Attach Certificate</option>
                      {certs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    onClick={() => void handleRequestEndorsement(sk.skill_id)}
                    className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 text-xs font-semibold text-[#12203A]"
                  >
                    Request Endorsement
                  </button>
                  <button
                    onClick={() => void startAssessment(sk.skill_id, sk.skill_name)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-3 py-1 text-xs font-semibold text-white"
                  >
                    <PlayCircle className="h-3.5 w-3.5" /> Take Assessment
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </DashboardLayout>
  );
}
