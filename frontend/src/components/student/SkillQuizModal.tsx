import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../api/client';

export interface ProctoredQuestion {
  id: string;
  topic?: string;
  prompt: string;
  options: string[];
}

export interface QuizReviewItem {
  id: string;
  topic?: string;
  prompt: string;
  selectedIndex: number | null;
  correctIndex: number;
  correctOption: string;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizStartPayload {
  sessionId: string;
  startedAt: string;
  expiresAt: string;
  durationSeconds: number;
  passThreshold: number;
  maxViolations: number;
  violationCount: number;
  skill: {
    id: string;
    name: string;
    category: string;
    skill_group?: string;
  };
  questions: ProctoredQuestion[];
}

export interface QuizSubmitResult {
  score: number;
  passed: boolean;
  passThreshold: number;
  correctCount: number;
  totalQuestions: number;
  integrityStatus: 'clean' | 'flagged' | 'invalidated';
  violationCount: number;
  durationSeconds: number;
  cooldownUntil: string | null;
  review: QuizReviewItem[];
}

type ModalPhase = 'briefing' | 'active' | 'submitting' | 'result' | 'invalidated';
type TelemetryEventType =
  | 'tab_switch'
  | 'window_blur'
  | 'copy_attempt'
  | 'context_menu'
  | 'devtools_shortcut'
  | 'fullscreen_exit';

function formatCountdown(totalSec: number): string {
  const s = Math.max(0, totalSec);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SkillQuizModal({
  quiz,
  onClose,
  onCompleted,
}: {
  quiz: QuizStartPayload;
  onClose: () => void;
  onCompleted: (result: QuizSubmitResult | null, summaryMessage: string) => void;
}) {
  const [phase, setPhase] = useState<ModalPhase>('briefing');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [violationCount, setViolationCount] = useState(quiz.violationCount ?? 0);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    Math.max(
      1,
      Math.round((new Date(quiz.expiresAt).getTime() - Date.now()) / 1000),
    ),
  );
  const [result, setResult] = useState<QuizSubmitResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const lastViolationAtRef = useRef(0);
  const enteredFullscreenRef = useRef(false);
  const autoSubmittedRef = useRef(false);

  const exitFullscreenSafe = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  const reportViolation = useCallback(
    async (eventType: TelemetryEventType, detail: string) => {
      const now = Date.now();
      // Debounce duplicate blur + visibility events occurring together within 1200ms
      if (now - lastViolationAtRef.current < 1200) return;
      lastViolationAtRef.current = now;

      try {
        const res = await apiRequest<{
          invalidated: boolean;
          violationCount: number;
          maxViolations: number;
        }>(`/api/students/me/assessments/${quiz.skill.id}/telemetry`, {
          method: 'POST',
          body: JSON.stringify({
            sessionId: quiz.sessionId,
            eventType,
            detail,
          }),
        });
        setViolationCount(res.violationCount);
        setWarningMsg(
          `Integrity Warning (${res.violationCount}/${res.maxViolations}): ${detail}`,
        );
        if (res.invalidated) {
          exitFullscreenSafe();
          setPhase('invalidated');
          onCompleted(
            null,
            `${quiz.skill.name} assessment invalidated due to repeated proctoring violations.`,
          );
        }
      } catch {
        // Ignore transient network errors while preserving client UX
      }
    },
    [quiz.skill.id, quiz.skill.name, quiz.sessionId, exitFullscreenSafe, onCompleted],
  );

  const handleSubmit = useCallback(async () => {
    if (phase === 'submitting' || phase === 'result' || phase === 'invalidated') return;
    setPhase('submitting');
    setSubmitError(null);
    exitFullscreenSafe();
    try {
      const res = await apiRequest<QuizSubmitResult>(
        `/api/students/me/assessments/${quiz.skill.id}`,
        {
          method: 'POST',
          body: JSON.stringify({
            sessionId: quiz.sessionId,
            answers: answersRef.current,
          }),
        },
      );
      setResult(res);
      setPhase('result');
      onCompleted(
        res,
        res.passed
          ? `Verified ${quiz.skill.name} with ${res.score}% (${res.correctCount}/${res.totalQuestions})!`
          : `Scored ${res.score}% (${res.correctCount}/${res.totalQuestions}). ${res.passThreshold}% required; retry unlocked after cooldown.`,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Submission failed';
      setSubmitError(message);
      if (message.toLowerCase().includes('invalidated')) {
        setPhase('invalidated');
      } else {
        setPhase('active');
      }
    }
  }, [phase, quiz.skill.id, quiz.skill.name, quiz.sessionId, exitFullscreenSafe, onCompleted]);

  // Countdown timer synced to server expiresAt
  useEffect(() => {
    if (phase !== 'active') return;
    const interval = window.setInterval(() => {
      const secs = Math.max(
        0,
        Math.round((new Date(quiz.expiresAt).getTime() - Date.now()) / 1000),
      );
      setRemainingSeconds(secs);
      if (secs <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void handleSubmit();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase, quiz.expiresAt, handleSubmit]);

  // Anti-cheat proctoring listeners during active quiz
  useEffect(() => {
    if (phase !== 'active') return;

    const onVisibility = () => {
      if (document.hidden) {
        void reportViolation('tab_switch', 'Browser tab hidden or switched away from quiz.');
      }
    };
    const onBlur = () => {
      void reportViolation('window_blur', 'Window focus lost (switched window or external tool).');
    };
    const onFullscreenChange = () => {
      if (enteredFullscreenRef.current && !document.fullscreenElement) {
        enteredFullscreenRef.current = false;
        void reportViolation('fullscreen_exit', 'Exited full-screen proctored mode early.');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      if (
        e.key === 'F12' ||
        (mod && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
        (mod && ['c', 'x', 'v', 'u', 'p'].includes(key))
      ) {
        e.preventDefault();
        void reportViolation(
          key === 'c' || key === 'x' || key === 'v' ? 'copy_attempt' : 'devtools_shortcut',
          `Blocked shortcut (${e.key.toUpperCase()}) during proctored session.`,
        );
        return;
      }
      if (['1', '2', '3', '4'].includes(e.key)) {
        const currentQ = quiz.questions[currentIdx];
        const idx = Number(e.key) - 1;
        if (currentQ && idx < currentQ.options.length) {
          setAnswers((prev) => ({ ...prev, [currentQ.id]: idx }));
        }
      } else if (e.key === 'ArrowRight' && currentIdx < quiz.questions.length - 1) {
        setCurrentIdx((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && currentIdx > 0) {
        setCurrentIdx((i) => i - 1);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [phase, quiz.questions, currentIdx, reportViolation]);

  const startProctoredMode = async () => {
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        enteredFullscreenRef.current = true;
      }
    } catch {
      // Headless or browser policy fallback still monitors tab visibility & blur
    }
    setPhase('active');
  };

  const currentQuestion = quiz.questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount >= quiz.questions.length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onCopy={(e) => {
        if (phase === 'active') {
          e.preventDefault();
          void reportViolation('copy_attempt', 'Copying quiz text is disabled.');
        }
      }}
      onContextMenu={(e) => {
        if (phase === 'active') {
          e.preventDefault();
          void reportViolation('context_menu', 'Right-click context menu is disabled during quiz.');
        }
      }}
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top Modal Header */}
        <div
          className="text-white px-6 py-4 flex items-center justify-between gap-4"
          style={{ backgroundColor: '#10243A' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#16A6A1]/20 border border-[#16A6A1]/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5 text-[#16A6A1]" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-teal-300 font-semibold">
                Proctored Skill Verification
              </div>
              <h2 className="text-base font-bold truncate">{quiz.skill.name}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {phase === 'active' && (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                    remainingSeconds <= 30
                      ? 'bg-red-500/20 text-red-200 border border-red-400/40'
                      : remainingSeconds <= 90
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                        : 'bg-white/10 text-white border border-white/20'
                  }`}
                >
                  <Timer className="h-3.5 w-3.5" />
                  {formatCountdown(remainingSeconds)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    violationCount === 0
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  {violationCount}/{quiz.maxViolations} Flags
                </span>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                exitFullscreenSafe();
                onClose();
              }}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Close assessment"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Phase 1: Honor & Anti-Cheat Briefing */}
        {phase === 'briefing' && (
          <div className="p-6 space-y-5 overflow-y-auto">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-2xl bg-[#F2F5F8] border border-slate-200 p-3">
                <div className="text-[11px] font-semibold text-slate-500">Questions</div>
                <div className="text-lg font-bold text-[#10243A] mt-0.5">
                  {quiz.questions.length} MCQs
                </div>
              </div>
              <div className="rounded-2xl bg-[#F2F5F8] border border-slate-200 p-3">
                <div className="text-[11px] font-semibold text-slate-500">Time Limit</div>
                <div className="text-lg font-bold text-[#10243A] mt-0.5">
                  {Math.round(quiz.durationSeconds / 60)} Mins
                </div>
              </div>
              <div className="rounded-2xl bg-[#F2F5F8] border border-slate-200 p-3">
                <div className="text-[11px] font-semibold text-slate-500">Passing Score</div>
                <div className="text-lg font-bold text-[#16A6A1] mt-0.5">
                  {quiz.passThreshold}%
                </div>
              </div>
              <div className="rounded-2xl bg-[#F2F5F8] border border-slate-200 p-3">
                <div className="text-[11px] font-semibold text-slate-500">Security</div>
                <div className="text-lg font-bold text-[#176B87] mt-0.5">Proctored</div>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5 text-xs text-slate-700">
              <div className="font-bold text-[#10243A] flex items-center gap-2 text-sm">
                <Lock className="h-4 w-4 text-amber-600" />
                Assessment Integrity Guardrails
              </div>
              <ul className="space-y-1.5 list-disc pl-5 leading-relaxed">
                <li>
                  Questions and answer choices are <strong>uniquely randomized</strong> per session
                  with strict server-side timing.
                </li>
                <li>
                  <strong>Do not switch browser tabs, open other apps, or exit full-screen.</strong>{' '}
                  {quiz.maxViolations} focus violations automatically invalidate your attempt and lock
                  retries for 15 minutes.
                </li>
                <li>
                  Copying prompts, right-clicking, and DevTools shortcuts are disabled and logged.
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void startProctoredMode()}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm"
                style={{ backgroundColor: 'var(--sb-primary)' }}
              >
                <Sparkles className="h-4 w-4" /> Start Proctored Assessment
              </button>
            </div>
          </div>
        )}

        {/* Phase 2: Active Question Canvas */}
        {(phase === 'active' || phase === 'submitting') && currentQuestion && (
          <div className="p-6 space-y-5 overflow-y-auto select-none">
            {warningMsg && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs font-semibold text-amber-900 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                <span>{warningMsg}</span>
              </div>
            )}

            {submitError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {submitError}
              </div>
            )}

            {/* Question Step Navigator */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {quiz.questions.map((item, idx) => {
                  const isCurrent = idx === currentIdx;
                  const isAnswered = answers[item.id] !== undefined;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-8 w-8 rounded-lg text-xs font-bold border transition-all ${
                        isCurrent
                          ? 'bg-[#10243A] text-white border-[#10243A] scale-105'
                          : isAnswered
                            ? 'bg-teal-50 text-[#0F766E] border-teal-300'
                            : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-medium text-slate-500">
                {answeredCount} of {quiz.questions.length} answered
              </span>
            </div>

            {/* Active Question Card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#176B87]/10 text-[#176B87] px-3 py-0.5 text-[11px] font-bold">
                  {currentQuestion.topic || quiz.skill.name}
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  Question {currentIdx + 1} of {quiz.questions.length} · Keys 1–4
                </span>
              </div>

              <h3 className="text-base font-bold text-[#10243A] leading-snug">
                {currentQuestion.prompt}
              </h3>

              <div className="space-y-2.5">
                {currentQuestion.options.map((opt, oIdx) => {
                  const selected = answers[currentQuestion.id] === oIdx;
                  const letter = String.fromCharCode(65 + oIdx);
                  return (
                    <button
                      key={oIdx}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [currentQuestion.id]: oIdx }))
                      }
                      className={`w-full text-left flex items-start gap-3 p-3.5 rounded-xl border text-sm transition-all ${
                        selected
                          ? 'bg-[#176B87]/10 border-[#176B87] text-[#10243A] font-semibold shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`h-6 w-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                          selected
                            ? 'bg-[#176B87] text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="leading-relaxed">{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Navigation */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>

              {currentIdx < quiz.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIdx((i) => Math.min(quiz.questions.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-[#10243A] hover:bg-[#1b3554] px-4 py-2 text-xs font-semibold text-white"
                >
                  Next Question <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!allAnswered || phase === 'submitting'}
                  onClick={() => void handleSubmit()}
                  className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: 'var(--sb-primary)' }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {phase === 'submitting'
                    ? 'Grading Securely...'
                    : allAnswered
                      ? 'Submit Final Assessment'
                      : `Answer all ${quiz.questions.length} to submit`}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Phase 3: Invalidated Session */}
        {phase === 'invalidated' && (
          <div className="p-8 text-center space-y-4">
            <div className="h-14 w-14 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="h-8 w-8" />
            </div>
            <h3 className="text-lg font-bold text-[#10243A]">
              Assessment Invalidated (Proctoring Lock)
            </h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Multiple integrity violations (switching tabs/windows, blocked shortcuts, or exiting
              full-screen) were detected during your session. A 15-minute cooldown has been applied
              before you can re-attempt <strong>{quiz.skill.name}</strong>.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#10243A] text-white px-5 py-2.5 text-xs font-semibold"
            >
              Return to Skill Verification
            </button>
          </div>
        )}

        {/* Phase 4: Graded Result & Review */}
        {phase === 'result' && result && (
          <div className="p-6 space-y-5 overflow-y-auto">
            <div
              className={`rounded-2xl p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                result.passed
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-amber-50/70 border-amber-200'
              }`}
            >
              <div className="flex items-start gap-3">
                {result.passed ? (
                  <Award className="h-8 w-8 text-emerald-600 shrink-0" />
                ) : (
                  <Clock className="h-8 w-8 text-amber-600 shrink-0" />
                )}
                <div>
                  <div className="text-base font-bold text-[#10243A]">
                    {result.passed
                      ? `Verified in ${quiz.skill.name}!`
                      : `Scored ${result.score}% (${result.passThreshold}% needed)`}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {result.correctCount} of {result.totalQuestions} correct · Completed in{' '}
                    {result.durationSeconds}s · Integrity:{' '}
                    <span className="font-semibold capitalize">{result.integrityStatus}</span>
                  </div>
                </div>
              </div>
              <div className="text-3xl font-extrabold text-[#10243A] shrink-0">
                {result.score}%
              </div>
            </div>

            {/* Post-Submission Answer Review */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Answer Breakdown &amp; Explanations
              </div>
              {result.review.map((rev, idx) => (
                <div
                  key={rev.id}
                  className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                    rev.isCorrect
                      ? 'bg-white border-emerald-200'
                      : 'bg-red-50/40 border-red-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[#10243A]">
                      {idx + 1}. {rev.prompt}
                    </span>
                    {rev.isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                    )}
                  </div>
                  {!rev.isCorrect && (
                    <div className="text-emerald-700 font-medium">
                      Correct answer: {rev.correctOption}
                    </div>
                  )}
                  <p className="text-slate-600">{rev.explanation}</p>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--sb-primary)' }}
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
