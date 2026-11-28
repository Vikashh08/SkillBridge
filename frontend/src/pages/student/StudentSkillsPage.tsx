import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { OnetSkill } from '../../types';

interface StudentSkillRow {
  id: string;
  skill_id: string;
  skill_name: string;
  external_id: string;
  category: string;
  proficiency: string;
  evidence_status: string;
  source_phrase?: string;
  evidence_text?: string;
}

interface PendingExtraction {
  id: string;
  source_text: string;
  evidence_span: string;
  skill_id: string;
  skill_name: string;
  external_id: string;
  confidence: number;
  model_version: string;
}

export function StudentSkillsPage() {
  const [skills, setSkills] = useState<StudentSkillRow[]>([]);
  const [extractions, setExtractions] = useState<PendingExtraction[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [proficiency, setProficiency] = useState('intermediate');
  const [evidenceStatus, setEvidenceStatus] = useState('self_reported');
  const [evidenceText, setEvidenceText] = useState('');

  const loadAll = useCallback(async () => {
    const [sk, ex, tax] = await Promise.all([
      apiRequest<{ skills: StudentSkillRow[] }>('/api/students/me/skills'),
      apiRequest<{ extractions: PendingExtraction[] }>('/api/students/me/skill-extractions'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
    ]);
    setSkills(sk.skills);
    setExtractions(ex.extractions);
    setTaxonomy(tax.skills);
    if (tax.skills.length > 0 && !selectedSkillId) {
      setSelectedSkillId(tax.skills[0].id);
    }
  }, [selectedSkillId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleReview = async (id: string, action: 'confirm' | 'reject') => {
    await apiRequest(`/api/students/me/skill-extractions/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, proficiency: 'intermediate' }),
    });
    await loadAll();
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSkillId) return;
    await apiRequest('/api/students/me/skills', {
      method: 'POST',
      body: JSON.stringify({
        skillId: selectedSkillId,
        proficiency,
        evidenceStatus,
        evidenceText: evidenceText || undefined,
      }),
    });
    setEvidenceText('');
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/students/me/skills/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  return (
    <DashboardLayout
      title="My O*NET Skills & Extraction Review"
      subtitle="AI-extracted resume skills require your explicit confirmation before entering your verified profile"
    >
      {/* Pending AI Extractions */}
      {extractions.length > 0 && (
        <div className="mb-8 bg-amber-50 border border-amber-200 rounded-xl p-6">
          <h2 className="text-base font-bold text-[#12203A]">
            Pending Resume Extractions Requiring Review ({extractions.length})
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            SkillBridge never silently adds extracted phrases. Confirm accurate O*NET mappings or reject false matches.
          </p>
          <div className="mt-4 space-y-3">
            {extractions.map((ex) => (
              <div
                key={ex.id}
                className="bg-white rounded-lg p-4 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#12203A]">{ex.skill_name}</span>
                    <span className="text-xs text-slate-500">O*NET {ex.external_id}</span>
                    <span className="rounded bg-[#1AA097]/15 text-[#1AA097] px-2 py-0.5 text-xs font-medium">
                      {Math.round(Number(ex.confidence) * 100)}% confidence
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Original phrase: <span className="font-medium">&ldquo;{ex.source_text}&rdquo;</span>
                    {ex.evidence_span && ` · Context: "${ex.evidence_span}"`}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => void handleReview(ex.id, 'confirm')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1AA097] hover:bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Check className="h-3.5 w-3.5" /> Confirm
                  </button>
                  <button
                    onClick={() => void handleReview(ex.id, 'reject')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Add Skill Form */}
        <form
          onSubmit={handleAddSkill}
          className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-sm h-fit space-y-4"
        >
          <h2 className="font-bold text-[#12203A]">Add Confirmed O*NET Skill</h2>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Standardized O*NET Skill</label>
            <select
              value={selectedSkillId}
              onChange={(e) => setSelectedSkillId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {taxonomy.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.external_id})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Proficiency</label>
              <select
                value={proficiency}
                onChange={(e) => setProficiency(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
                <option value="expert">Expert</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Evidence Type</label>
              <select
                value={evidenceStatus}
                onChange={(e) => setEvidenceStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="self_reported">Self-reported</option>
                <option value="project_evidenced">Project evidenced</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Supporting Evidence</label>
            <textarea
              rows={2}
              value={evidenceText}
              onChange={(e) => setEvidenceText(e.target.value)}
              placeholder="e.g., Built PostgreSQL API in CS-310 capstone"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Save Skill
          </button>
        </form>

        {/* Confirmed Skills Table */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-[#12203A] mb-4">Confirmed Skills ({skills.length})</h2>
          <div className="space-y-3">
            {skills.map((s) => (
              <div
                key={s.id}
                className="flex items-start justify-between gap-4 p-4 rounded-lg bg-[#F1F5F9] border border-slate-200"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#12203A]">{s.skill_name}</span>
                    <span className="text-xs text-slate-500">O*NET {s.external_id}</span>
                    <span className="rounded-full bg-[#2767B5]/10 text-[#2767B5] px-2.5 py-0.5 text-xs font-medium capitalize">
                      {s.proficiency}
                    </span>
                    <span className="rounded-full bg-[#1AA097]/15 text-[#1AA097] px-2.5 py-0.5 text-xs font-medium">
                      {s.evidence_status.replace('_', ' ')}
                    </span>
                  </div>
                  {s.evidence_text && (
                    <p className="text-xs text-slate-600 mt-1.5">Evidence: {s.evidence_text}</p>
                  )}
                </div>
                <button
                  onClick={() => void handleDelete(s.id)}
                  className="text-slate-400 hover:text-red-600 p-1"
                  title="Remove skill"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
