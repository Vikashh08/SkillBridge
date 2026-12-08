import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  PlayCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { ProficiencyBadge, VerificationTierBadge } from '../../components/student/SkillBadges';
import {
  SkillQuizModal,
  type QuizStartPayload,
} from '../../components/student/SkillQuizModal';

interface EvidenceItem {
  id: string;
  evidence_type: string;
  reference_title: string;
}

interface AssessmentRow {
  id: string;
  score: number;
  passed: boolean;
  integrity_status?: string | null;
  violation_count?: number | null;
  duration_seconds?: number | null;
}

interface VerifiedSkillRow {
  id: string;
  skill_id: string;
  skill_name: string;
  skill_group?: string;
  proficiency: string;
  verificationTier: string;
  cooldownUntil?: string | null;
  evidenceItems: EvidenceItem[];
  assessments: AssessmentRow[];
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
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const [searchText, setSearchText] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('all');

  const [activeQuiz, setActiveQuiz] = useState<QuizStartPayload | null>(null);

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
    setMsg({ text: 'Proof attached successfully.', tone: 'ok' });
    await loadAll();
  };

  const handleRequestEndorsement = async (skillId: string) => {
    await apiRequest('/api/students/me/verification/request-endorsement', {
      method: 'POST',
      body: JSON.stringify({ skillId }),
    });
    setMsg({ text: 'Endorsement request sent to faculty.', tone: 'ok' });
    await loadAll();
  };

  const startAssessment = async (skillId: string) => {
    setMsg(null);
    try {
      const payload = await apiRequest<QuizStartPayload>(
        `/api/students/me/assessments/${skillId}`,
      );
      setActiveQuiz(payload);
    } catch (err) {
      setMsg({
        text: err instanceof Error ? err.message : 'Unable to start proctored assessment.',
        tone: 'warn',
      });
    }
  };

  const filteredSkills = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return skills.filter((sk) => {
      const qOk =
        !q ||
        sk.skill_name.toLowerCase().includes(q) ||
        (sk.skill_group ?? '').toLowerCase().includes(q);
      const tOk =
        tierFilter === 'all' ||
        (tierFilter === 'verified' && ['assessed', 'endorsed'].includes(sk.verificationTier)) ||
        (tierFilter === 'evidence' &&
          ['evidence_attached', 'pending_endorsement'].includes(sk.verificationTier)) ||
        (tierFilter === 'unverified' && sk.verificationTier === 'not_verified');
      return qOk && tOk;
    });
  }, [skills, searchText, tierFilter]);

  return (
    <DashboardLayout
      title="Skill Verification"
      subtitle="Validate skills via proctored domain assessments (6 randomized questions, timed & focus-monitored), project artifacts, or faculty endorsement."
    >
      {msg && (
        <div
          className={`mb-5 rounded-2xl px-4 py-3 text-sm font-medium border flex items-center gap-2 ${
            msg.tone === 'warn'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-teal-50 border-teal-200 text-[#0F766E]'
          }`}
        >
          {msg.tone === 'warn' ? (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          {msg.text}
        </div>
      )}

      {activeQuiz && (
        <SkillQuizModal
          quiz={activeQuiz}
          onClose={() => setActiveQuiz(null)}
          onCompleted={(res, summaryText) => {
            setMsg({
              text: summaryText,
              tone: res?.passed ? 'ok' : 'warn',
            });
            void loadAll();
          }}
        />
      )}

      {/* 3 Status Counters */}
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Verified by Quiz or Faculty</div>
            <div className="text-2xl font-bold text-[#10243A] mt-1">
              {summary.assessed + summary.endorsed}
            </div>
          </div>
          <ShieldCheck className="h-6 w-6 text-emerald-600" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Has Project / Certificate Proof</div>
            <div className="text-2xl font-bold text-[#10243A] mt-1">{summary.evidenceAttached}</div>
          </div>
          <UserCheck className="h-6 w-6 text-[#176B87]" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Needs Verification</div>
            <div className="text-2xl font-bold text-[#10243A] mt-1">{summary.notVerified}</div>
          </div>
          <ShieldAlert className="h-6 w-6 text-amber-500" />
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search skills or category..."
              className="pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs w-52"
            />
          </div>
          {[
            { key: 'all', label: `All (${skills.length})` },
            { key: 'verified', label: `Verified (${summary.assessed + summary.endorsed})` },
            { key: 'evidence', label: `Proof Attached (${summary.evidenceAttached})` },
            { key: 'unverified', label: `Needs Check (${summary.notVerified})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setTierFilter(tab.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tierFilter === tab.key
                  ? 'bg-[#10243A] text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <Lock className="h-3.5 w-3.5 text-[#176B87]" />
          Proctored focus monitoring &amp; randomized question bank enabled
        </div>
      </div>

      {/* Verification Cards */}
      <div className="space-y-3">
        {filteredSkills.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            {skills.length === 0
              ? 'Add skills in "My Skills" first, then return here to verify them.'
              : 'No skills match your current filter.'}
          </div>
        ) : (
          filteredSkills.map((sk) => {
            const open = expandedChain === sk.skill_id;
            const cooldownMins = sk.cooldownUntil
              ? Math.max(
                  1,
                  Math.ceil((new Date(sk.cooldownUntil).getTime() - Date.now()) / 60000),
                )
              : 0;
            const onCooldown = cooldownMins > 0;
            return (
              <div
                key={sk.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 hover:border-[#176B87]/40 transition-colors"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#10243A] text-base">{sk.skill_name}</span>
                      {sk.skill_group && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          {sk.skill_group}
                        </span>
                      )}
                      <ProficiencyBadge level={sk.proficiency} />
                      <VerificationTierBadge tier={sk.verificationTier} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{sk.evidenceItems.length + sk.assessments.length} proof item(s) attached</span>
                      {onCooldown && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          <Clock className="h-3 w-3" /> Retry locked ({cooldownMins}m cooldown)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {projects.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value)
                            void handleLinkEvidence(sk.skill_id, 'project', e.target.value);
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
                          if (e.target.value)
                            void handleLinkEvidence(sk.skill_id, 'certificate', e.target.value);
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
                      type="button"
                      onClick={() => void handleRequestEndorsement(sk.skill_id)}
                      className="rounded-xl border border-slate-300 hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#10243A]"
                    >
                      Ask Faculty
                    </button>
                    <button
                      type="button"
                      disabled={onCooldown}
                      onClick={() => void startAssessment(sk.skill_id)}
                      className="inline-flex items-center gap-1.5 rounded-xl disabled:bg-slate-300 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors"
                      style={onCooldown ? undefined : { backgroundColor: 'var(--sb-primary)' }}
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      {onCooldown ? `Cooldown (${cooldownMins}m)` : 'Take Proctored Quiz'}
                    </button>
                    <button
                      type="button"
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
                      <div className="font-semibold text-[#10243A] capitalize">
                        {sk.skill_name} ({sk.proficiency})
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 space-y-1">
                      <div className="text-slate-400">2. Attached Proof &amp; Proctoring Log</div>
                      {sk.evidenceItems.length === 0 && sk.assessments.length === 0 ? (
                        <div className="text-slate-500">None attached yet</div>
                      ) : (
                        <>
                          {sk.evidenceItems.map((ev) => (
                            <div key={ev.id} className="flex items-center gap-1 text-[#10243A]">
                              <CheckCircle2 className="h-3 w-3 text-[#16A6A1] shrink-0" />
                              <span className="truncate">{ev.reference_title}</span>
                            </div>
                          ))}
                          {sk.assessments.map((a) => (
                            <div
                              key={a.id}
                              className={`font-medium ${
                                a.integrity_status === 'invalidated'
                                  ? 'text-red-600'
                                  : a.passed
                                    ? 'text-emerald-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              Quiz: {a.score}% ({a.passed ? 'Passed' : a.integrity_status === 'invalidated' ? 'Invalidated' : 'Retry'})
                              {a.integrity_status && ` · Integrity: ${a.integrity_status}`}
                              {a.duration_seconds ? ` · ${a.duration_seconds}s` : ''}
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
