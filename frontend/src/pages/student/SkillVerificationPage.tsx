import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
import { ProficiencyBadge, VerificationTierBadge } from '../../components/student/SkillBadges';

interface EvidenceItem {
  id: string;
  evidence_type: string;
  reference_title: string;
}

interface AssessmentRow {
  id: string;
  score: number;
  passed: boolean;
}

interface VerifiedSkillRow {
  id: string;
  skill_id: string;
  skill_name: string;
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
  const [expandedChain, setExpandedChain] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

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
  }, []);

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
    setMsg(`Proof attached successfully.`);
    await loadAll();
  };

  const handleRequestEndorsement = async (skillId: string) => {
    await apiRequest('/api/students/me/verification/request-endorsement', {
      method: 'POST',
      body: JSON.stringify({ skillId }),
    });
    setMsg('Endorsement request sent to faculty.');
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
        ? `Passed ${quizSkill.name} check (${res.score}%) — skill is now Verified!`
        : `Scored ${res.score}% (${res.correctCount}/${res.totalQuestions}). Score 60% or higher to verify.`,
    );
    await loadAll();
  };

  return (
    <DashboardLayout
      title="Skills & Proof"
      subtitle="Back up your claimed skills with projects, certificates, or a quick 3-question check."
    >
      <StudentHubTabs hub="skills" />

      {msg && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm font-medium text-[#0F766E]">
          {msg}
        </div>
      )}

      {/* Simple Quiz Modal */}
      {quizSkill && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden">
            <div className="bg-[#12203A] text-white px-6 py-4 flex items-center justify-between">
              <div className="font-bold text-sm flex items-center gap-2">
                <Award className="h-4 w-4 text-[#1AA097]" /> Quick Check: {quizSkill.name}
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
                        className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs cursor-pointer ${
                          answers[q.id] === oIdx
                            ? 'bg-blue-50 border-[#2767B5] font-medium'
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
                Submit Answers
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3 Clear Status Counters */}
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Verified by Quiz or Faculty</div>
            <div className="text-2xl font-bold text-[#12203A] mt-1">{summary.assessed + summary.endorsed}</div>
          </div>
          <ShieldCheck className="h-6 w-6 text-emerald-600" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Has Project / Certificate Proof</div>
            <div className="text-2xl font-bold text-[#12203A] mt-1">{summary.evidenceAttached}</div>
          </div>
          <UserCheck className="h-6 w-6 text-[#2767B5]" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Needs Verification</div>
            <div className="text-2xl font-bold text-[#12203A] mt-1">{summary.notVerified}</div>
          </div>
          <ShieldAlert className="h-6 w-6 text-amber-500" />
        </div>
      </div>

      {/* Verification Cards */}
      <div className="space-y-3">
        {skills.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Add skills in &ldquo;My Skills&rdquo; first, then return here to verify them.
          </div>
        ) : (
          skills.map((sk) => {
            const open = expandedChain === sk.skill_id;
            return (
              <div
                key={sk.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#12203A] text-base">{sk.skill_name}</span>
                      <ProficiencyBadge level={sk.proficiency} />
                      <VerificationTierBadge tier={sk.verificationTier} />
                    </div>
                    <div className="text-xs text-slate-500">
                      {sk.evidenceItems.length + sk.assessments.length} proof item(s) attached
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {projects.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) void handleLinkEvidence(sk.skill_id, 'project', e.target.value);
                        }}
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">+ Link Project</option>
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
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">+ Link Certificate</option>
                        {certs.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      onClick={() => void handleRequestEndorsement(sk.skill_id)}
                      className="rounded-xl border border-slate-300 hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#12203A]"
                    >
                      Ask Faculty
                    </button>
                    <button
                      onClick={() => void startAssessment(sk.skill_id, sk.skill_name)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      <PlayCircle className="h-3.5 w-3.5" /> Take Quiz
                    </button>
                    <button
                      onClick={() => setExpandedChain(open ? null : sk.skill_id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                      title="Show proof chain"
                    >
                      {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="pt-3 border-t border-slate-100 grid sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50">
                      <div className="text-slate-400 mb-0.5">1. Your Claim</div>
                      <div className="font-semibold text-[#12203A] capitalize">
                        {sk.skill_name} ({sk.proficiency})
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 space-y-1">
                      <div className="text-slate-400">2. Attached Proof</div>
                      {sk.evidenceItems.length === 0 && sk.assessments.length === 0 ? (
                        <div className="text-slate-500">None attached yet</div>
                      ) : (
                        <>
                          {sk.evidenceItems.map((ev) => (
                            <div key={ev.id} className="flex items-center gap-1 text-[#12203A]">
                              <CheckCircle2 className="h-3 w-3 text-[#1AA097] shrink-0" />
                              <span className="truncate">{ev.reference_title}</span>
                            </div>
                          ))}
                          {sk.assessments.map((a) => (
                            <div key={a.id} className="text-emerald-700 font-medium">
                              Quiz Score: {a.score}% ({a.passed ? 'Passed' : 'Try again'})
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50">
                      <div className="text-slate-400 mb-1">3. Trust Status</div>
                      <VerificationTierBadge tier={sk.verificationTier} />
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </DashboardLayout>
  );
}
