import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Link2,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Trophy,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { SlideDrawer } from '../../components/student/SlideDrawer';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
import type { OnetSkill } from '../../types';

interface CertRow {
  id: string;
  title: string;
  issuing_organization: string;
  issue_date?: string | null;
  expiry_date?: string | null;
  credential_id?: string | null;
  credential_url?: string | null;
  document_filename?: string | null;
  linked_skill_id?: string | null;
  linked_skill_name?: string | null;
  verification_status: 'pending' | 'verified' | 'rejected';
}

type AchievementCategory =
  | 'competition'
  | 'hackathon'
  | 'publication'
  | 'award'
  | 'sports'
  | 'leadership'
  | 'workshop'
  | 'volunteering';

interface AchievementRow {
  id: string;
  title: string;
  category: AchievementCategory;
  organizer?: string | null;
  achieved_date?: string | null;
  description?: string | null;
  endorsement_status: 'self_reported' | 'pending_endorsement' | 'faculty_endorsed';
  linked_skill_id?: string | null;
  linked_skill_name?: string | null;
}

interface SyncedCredential {
  id: string;
  external_course_title: string;
  provider_name: string;
  credential_code: string;
}

const CATEGORIES: AchievementCategory[] = [
  'hackathon',
  'competition',
  'publication',
  'award',
  'sports',
  'leadership',
  'workshop',
  'volunteering',
];

export function CertificationsPage({
  defaultTab = 'certifications',
}: {
  defaultTab?: 'certifications' | 'achievements';
}) {
  const [activeTab, setActiveTab] = useState<'certifications' | 'achievements'>(defaultTab);
  const [certs, setCerts] = useState<CertRow[]>([]);
  const [achievements, setAchievements] = useState<AchievementRow[]>([]);
  const [synced, setSynced] = useState<SyncedCredential[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  // Cert drawer state
  const [certDrawerOpen, setCertDrawerOpen] = useState(false);
  const [editingCertId, setEditingCertId] = useState<string | null>(null);
  const [dupWarning, setDupWarning] = useState<string | null>(null);
  const [cTitle, setCTitle] = useState('');
  const [cOrg, setCOrg] = useState('');
  const [cIssueDate, setCIssueDate] = useState('');
  const [cExpiryDate, setCExpiryDate] = useState('');
  const [cCredId, setCCredId] = useState('');
  const [cCredUrl, setCCredUrl] = useState('');
  const [cSkillId, setCSkillId] = useState('');
  const [cDocId, setCDocId] = useState<string | null>(null);
  const [cDocName, setCDocName] = useState<string | null>(null);

  // Achievement drawer state
  const [achDrawerOpen, setAchDrawerOpen] = useState(false);
  const [editingAchId, setEditingAchId] = useState<string | null>(null);
  const [aTitle, setATitle] = useState('');
  const [aCat, setACat] = useState<AchievementCategory>('hackathon');
  const [aOrg, setAOrg] = useState('');
  const [aDate, setADate] = useState('');
  const [aDesc, setADesc] = useState('');
  const [aSkillId, setASkillId] = useState('');

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const loadAll = useCallback(async () => {
    const [cRes, aRes, intgRes, taxRes] = await Promise.all([
      apiRequest<{ certifications: CertRow[] }>('/api/students/me/certifications'),
      apiRequest<{ achievements: AchievementRow[] }>('/api/students/me/achievements'),
      apiRequest<{ syncedCredentials: SyncedCredential[] }>('/api/integrations'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
    ]);
    setCerts(cRes.certifications);
    setAchievements(aRes.achievements);
    setSynced(intgRes.syncedCredentials);
    setTaxonomy(taxRes.skills);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openAddCert = () => {
    setEditingCertId(null);
    setCTitle('');
    setCOrg('');
    setCIssueDate('');
    setCExpiryDate('');
    setCCredId('');
    setCCredUrl('');
    setCSkillId('');
    setCDocId(null);
    setCDocName(null);
    setDupWarning(null);
    setCertDrawerOpen(true);
  };

  const openEditCert = (c: CertRow) => {
    setEditingCertId(c.id);
    setCTitle(c.title);
    setCOrg(c.issuing_organization);
    setCIssueDate(c.issue_date?.slice(0, 10) ?? '');
    setCExpiryDate(c.expiry_date?.slice(0, 10) ?? '');
    setCCredId(c.credential_id ?? '');
    setCCredUrl(c.credential_url ?? '');
    setCSkillId(c.linked_skill_id ?? '');
    setCDocId(null);
    setCDocName(c.document_filename ?? null);
    setDupWarning(null);
    setCertDrawerOpen(true);
  };

  const handleUploadDoc = async (file: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('documentType', 'certificate');
    const res = await apiRequest<{ document: { id: string; original_filename: string } }>(
      '/api/portfolios/me/documents',
      { method: 'POST', body: fd },
    );
    setCDocId(res.document.id);
    setCDocName(res.document.original_filename);
  };

  const submitCert = async (allowDuplicate = false) => {
    setMsg(null);
    setDupWarning(null);
    const payload = {
      title: cTitle,
      issuingOrganization: cOrg,
      issueDate: cIssueDate || null,
      expiryDate: cExpiryDate || null,
      credentialId: cCredId.trim() || null,
      credentialUrl: cCredUrl.trim() || null,
      documentId: cDocId,
      skillId: cSkillId || null,
      allowDuplicate,
    };

    try {
      if (editingCertId) {
        await apiRequest(`/api/students/me/certifications/${editingCertId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setMsg('Certification updated.');
      } else {
        await apiRequest('/api/students/me/certifications', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMsg('Certification added.');
      }
      setCertDrawerOpen(false);
      await loadAll();
    } catch (err) {
      const m = err instanceof Error ? err.message : 'Failed to save certificate';
      if (m.toLowerCase().includes('duplicate')) setDupWarning(m);
      else setMsg(m);
    }
  };

  const openAddAch = () => {
    setEditingAchId(null);
    setATitle('');
    setACat('hackathon');
    setAOrg('');
    setADate('');
    setADesc('');
    setASkillId('');
    setAchDrawerOpen(true);
  };

  const openEditAch = (a: AchievementRow) => {
    setEditingAchId(a.id);
    setATitle(a.title);
    setACat(a.category);
    setAOrg(a.organizer ?? '');
    setADate(a.achieved_date?.slice(0, 10) ?? '');
    setADesc(a.description ?? '');
    setASkillId(a.linked_skill_id ?? '');
    setAchDrawerOpen(true);
  };

  const submitAch = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const payload = {
      title: aTitle,
      category: aCat,
      organizer: aOrg.trim() || null,
      achievedDate: aDate || null,
      description: aDesc.trim() || null,
      skillId: aSkillId || null,
    };
    if (editingAchId) {
      await apiRequest(`/api/students/me/achievements/${editingAchId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setMsg('Achievement updated.');
    } else {
      await apiRequest('/api/students/me/achievements', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMsg('Achievement added.');
    }
    setAchDrawerOpen(false);
    await loadAll();
  };

  const expiryBadge = (expiry?: string | null) => {
    if (!expiry) return null;
    const days = Math.ceil((new Date(expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (days < 0) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 text-xs font-semibold">
          <AlertTriangle className="h-3 w-3" /> Expired
        </span>
      );
    }
    if (days <= 60) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 text-xs font-semibold">
          <AlertTriangle className="h-3 w-3" /> Expires in {days}d
        </span>
      );
    }
    return null;
  };

  return (
    <DashboardLayout
      title="Portfolio"
      subtitle="Verify training credentials and showcase awards, hackathons, and leadership."
      actions={
        activeTab === 'certifications' ? (
          <button
            type="button"
            onClick={openAddCert}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--sb-primary)' }}
          >
            <Plus className="h-4 w-4" /> Add Certificate
          </button>
        ) : (
          <button
            type="button"
            onClick={openAddAch}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--sb-primary)' }}
          >
            <Plus className="h-4 w-4" /> Add Achievement
          </button>
        )
      }
    >
      <StudentHubTabs hub="portfolio" />
      {/* Clean Two-Tab Switcher matching UI 7 */}
      <div className="mb-6 border-b border-slate-200 flex gap-2">
        <button
          onClick={() => setActiveTab('certifications')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'certifications'
              ? 'border-[#176B87] text-[#176B87]'
              : 'border-transparent text-slate-500 hover:text-[#10243A]'
          }`}
        >
          <BadgeCheck className="h-4 w-4" /> Certifications ({certs.length})
        </button>
        <button
          onClick={() => setActiveTab('achievements')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'achievements'
              ? 'border-[#176B87] text-[#176B87]'
              : 'border-transparent text-slate-500 hover:text-[#10243A]'
          }`}
        >
          <Trophy className="h-4 w-4" /> Achievements ({achievements.length})
        </button>
      </div>

      {msg && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm font-medium text-[#176B87]">
          {msg}
        </div>
      )}

      {activeTab === 'certifications' && (
        <div className="space-y-6">
          {certs.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
              <BadgeCheck className="h-10 w-10 text-[#176B87] mx-auto" />
              <h3 className="text-base font-bold text-[#10243A]">No certifications added yet</h3>
              <p className="text-sm text-slate-500">Add a course completion or credential to strengthen skill evidence.</p>
              <button
                onClick={openAddCert}
                className="inline-flex items-center gap-2 rounded-xl bg-[#176B87] text-white px-4 py-2 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" /> Add Certificate
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-5">
              {certs.map((c) => (
                <div key={c.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {c.verification_status === 'verified' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                            <CheckCircle2 className="h-3 w-3" /> Verified
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-xs font-medium capitalize">
                            {c.verification_status}
                          </span>
                        )}
                        {expiryBadge(c.expiry_date)}
                      </div>
                      <h3 className="font-bold text-[#10243A] text-base mt-1.5">{c.title}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {c.issuing_organization} {c.issue_date ? `· Issued ${c.issue_date.slice(0, 10)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => openEditCert(c)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#176B87]">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={async () => {
                          await apiRequest(`/api/students/me/certifications/${c.id}`, { method: 'DELETE' });
                          await loadAll();
                        }}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      {c.linked_skill_name && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 text-[#176B87] border border-teal-200 px-2.5 py-0.5 font-medium">
                          <Link2 className="h-3 w-3" /> {c.linked_skill_name}
                        </span>
                      )}
                    </div>
                    {c.credential_url && (
                      <div className="flex items-center gap-3">
                        <a href={c.credential_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#176B87] hover:underline font-semibold">
                          Verify Link <ExternalLink className="h-3 w-3" />
                        </a>
                        {c.verification_status !== 'verified' && (
                          <button
                            onClick={async () => {
                              const r = await apiRequest<{ message: string }>(
                                `/api/students/me/certifications/${c.id}/verify-link`,
                                { method: 'POST' },
                              );
                              setMsg(r.message);
                              await loadAll();
                            }}
                            className="font-semibold text-[#16A6A1] hover:underline"
                          >
                            Check URL
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {synced.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h3 className="font-bold text-sm text-[#10243A] mb-3">Synced External Courses ({synced.length})</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {synced.map((sc) => (
                  <div key={sc.id} className="p-3 rounded-xl bg-[#F2F5F8] border border-slate-200 text-xs">
                    <div className="font-semibold text-[#10243A]">{sc.external_course_title}</div>
                    <div className="text-slate-500 mt-0.5">{sc.provider_name} · {sc.credential_code}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'achievements' && (
        <div className="space-y-4">
          {achievements.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
              <Trophy className="h-10 w-10 text-[#16A6A1] mx-auto" />
              <h3 className="text-base font-bold text-[#10243A]">No achievements listed yet</h3>
              <p className="text-sm text-slate-500">Showcase hackathons, competitions, awards, sports, or campus leadership.</p>
              <button
                onClick={openAddAch}
                className="inline-flex items-center gap-2 rounded-xl bg-[#176B87] text-white px-4 py-2 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" /> Add Achievement
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-5">
              {achievements.map((a) => (
                <div key={a.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#F2F5F8] text-[#176B87] px-2.5 py-0.5 text-xs font-semibold capitalize">
                          {a.category}
                        </span>
                        {a.endorsement_status === 'faculty_endorsed' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                            <CheckCircle2 className="h-3 w-3" /> Faculty Endorsed
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-[#10243A] text-base mt-1.5">{a.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {a.organizer ?? 'Independent'} {a.achieved_date ? `· ${a.achieved_date.slice(0, 4)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => openEditAch(a)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#176B87]">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={async () => {
                          await apiRequest(`/api/students/me/achievements/${a.id}`, { method: 'DELETE' });
                          await loadAll();
                        }}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {a.description && <p className="text-sm text-slate-600">{a.description}</p>}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    {a.linked_skill_name ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 text-[#176B87] px-2.5 py-0.5 font-medium">
                        <Link2 className="h-3 w-3" /> {a.linked_skill_name}
                      </span>
                    ) : (
                      <span />
                    )}
                    {a.endorsement_status === 'self_reported' && (
                      <button
                        onClick={async () => {
                          await apiRequest(`/api/students/me/achievements/${a.id}/request-endorsement`, { method: 'POST' });
                          setMsg('Endorsement request sent to faculty.');
                          await loadAll();
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#176B87] hover:underline"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" /> Request Endorsement
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Certificate Drawer */}
      <SlideDrawer
        open={certDrawerOpen}
        onClose={() => setCertDrawerOpen(false)}
        title={editingCertId ? 'Edit Certificate' : 'Add Certificate'}
      >
        {dupWarning && (
          <div className="mb-4 rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs space-y-2 text-amber-900">
            <div className="font-medium flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {dupWarning}
            </div>
            <button
              type="button"
              onClick={() => void submitCert(true)}
              className="rounded-lg bg-amber-600 text-white px-3 py-1 font-semibold"
            >
              Add Anyway
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCert(false);
          }}
          className="space-y-4"
        >
          <input required value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="Certificate Title *" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input required value={cOrg} onChange={(e) => setCOrg(e.target.value)} placeholder="Issuing Organization *" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input value={cCredId} onChange={(e) => setCCredId(e.target.value)} placeholder="Credential ID" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Issue Date</label>
              <input type="date" value={cIssueDate} onChange={(e) => setCIssueDate(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Expiry Date</label>
              <input type="date" value={cExpiryDate} onChange={(e) => setCExpiryDate(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            </div>
          </div>
          <input value={cCredUrl} onChange={(e) => setCCredUrl(e.target.value)} placeholder="Verification URL (https://...)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <select value={cSkillId} onChange={(e) => setCSkillId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="">Link to Skill (Optional)</option>
            {taxonomy.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <div className="font-semibold text-[#10243A] flex items-center gap-1.5">
              <FileUp className="h-3.5 w-3.5 text-[#16A6A1]" /> Certificate File (PDF)
            </div>
            <input type="file" accept=".pdf,.txt" onChange={(e) => void handleUploadDoc(e.target.files?.[0] ?? null)} className="w-full" />
            {cDocName && <div className="text-[#176B87] font-medium">✓ {cDocName}</div>}
          </div>
          <button type="submit" className="w-full rounded-xl bg-[#176B87] hover:bg-[#16A6A1] py-2.5 text-sm font-semibold text-white">
            {editingCertId ? 'Save Changes' : 'Save Certificate'}
          </button>
        </form>
      </SlideDrawer>

      {/* Achievement Drawer */}
      <SlideDrawer
        open={achDrawerOpen}
        onClose={() => setAchDrawerOpen(false)}
        title={editingAchId ? 'Edit Achievement' : 'Add Achievement'}
      >
        <form onSubmit={submitAch} className="space-y-4">
          <input required value={aTitle} onChange={(e) => setATitle(e.target.value)} placeholder="Award / Achievement Title *" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={aCat} onChange={(e) => setACat(e.target.value as AchievementCategory)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white capitalize">
              {CATEGORIES.map((c) => <option key={c} value={c} className="capitalize">{c}</option>)}
            </select>
            <input type="date" value={aDate} onChange={(e) => setADate(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <input value={aOrg} onChange={(e) => setAOrg(e.target.value)} placeholder="Event / Organizer" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <select value={aSkillId} onChange={(e) => setASkillId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="">Link to Skill (Optional)</option>
            {taxonomy.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <textarea rows={3} value={aDesc} onChange={(e) => setADesc(e.target.value)} placeholder="Description..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="w-full rounded-xl bg-[#176B87] hover:bg-[#16A6A1] py-2.5 text-sm font-semibold text-white">
            {editingAchId ? 'Save Changes' : 'Save Achievement'}
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
