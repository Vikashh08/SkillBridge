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
  Trash2,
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

interface SyncedCredential {
  id: string;
  external_course_title: string;
  provider_name: string;
  credential_code: string;
}

export function CertificationsPage() {
  const [certs, setCerts] = useState<CertRow[]>([]);
  const [synced, setSynced] = useState<SyncedCredential[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [dupWarning, setDupWarning] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [org, setOrg] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [credId, setCredId] = useState('');
  const [credUrl, setCredUrl] = useState('');
  const [skillId, setSkillId] = useState('');
  const [docId, setDocId] = useState<string | null>(null);
  const [docName, setDocName] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [cRes, intgRes, taxRes] = await Promise.all([
      apiRequest<{ certifications: CertRow[] }>('/api/students/me/certifications'),
      apiRequest<{ syncedCredentials: SyncedCredential[] }>('/api/integrations'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
    ]);
    setCerts(cRes.certifications);
    setSynced(intgRes.syncedCredentials);
    setTaxonomy(taxRes.skills);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setOrg('');
    setIssueDate('');
    setExpiryDate('');
    setCredId('');
    setCredUrl('');
    setSkillId('');
    setDocId(null);
    setDocName(null);
    setDupWarning(null);
    setDrawerOpen(true);
  };

  const openEdit = (c: CertRow) => {
    setEditingId(c.id);
    setTitle(c.title);
    setOrg(c.issuing_organization);
    setIssueDate(c.issue_date?.slice(0, 10) ?? '');
    setExpiryDate(c.expiry_date?.slice(0, 10) ?? '');
    setCredId(c.credential_id ?? '');
    setCredUrl(c.credential_url ?? '');
    setSkillId(c.linked_skill_id ?? '');
    setDocId(null);
    setDocName(c.document_filename ?? null);
    setDupWarning(null);
    setDrawerOpen(true);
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
    setDocId(res.document.id);
    setDocName(res.document.original_filename);
  };

  const submitCert = async (allowDuplicate = false) => {
    setMsg(null);
    setDupWarning(null);
    const payload = {
      title,
      issuingOrganization: org,
      issueDate: issueDate || null,
      expiryDate: expiryDate || null,
      credentialId: credId.trim() || null,
      credentialUrl: credUrl.trim() || null,
      documentId: docId,
      skillId: skillId || null,
      allowDuplicate,
    };

    try {
      if (editingId) {
        await apiRequest(`/api/students/me/certifications/${editingId}`, {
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
      setDrawerOpen(false);
      await loadAll();
    } catch (err) {
      const m = err instanceof Error ? err.message : 'Failed to save certificate';
      if (m.toLowerCase().includes('duplicate')) {
        setDupWarning(m);
      } else {
        setMsg(m);
      }
    }
  };

  const handleVerifyLink = async (id: string) => {
    const res = await apiRequest<{ message: string }>(`/api/students/me/certifications/${id}/verify-link`, {
      method: 'POST',
    });
    setMsg(res.message);
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/students/me/certifications/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const expiryBadge = (expiry?: string | null) => {
    if (!expiry) return null;
    const days = Math.ceil((new Date(expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (days < 0) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 text-xs font-semibold">
          <AlertTriangle className="h-3 w-3" /> Expired
        </span>
      );
    }
    if (days <= 60) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold">
          <AlertTriangle className="h-3 w-3" /> Expires in {days}d
        </span>
      );
    }
    return null;
  };

  return (
    <DashboardLayout
      title="Resume & Portfolio"
      subtitle="Add training certificates, track expiration dates, and link them as proof for your skills."
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Add Certificate
        </button>
      }
    >
      <StudentHubTabs hub="portfolio" />

      {msg && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm font-medium text-[#0F766E]">
          {msg}
        </div>
      )}

      {certs.length === 0 && synced.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
          <BadgeCheck className="h-10 w-10 text-[#2767B5] mx-auto" />
          <h3 className="text-base font-bold text-[#12203A]">No certificates added yet</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Add course completions or industry certifications to strengthen your profile.
          </p>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Certificate
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-5">
            {certs.map((c) => (
              <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {c.verification_status === 'verified' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                          <CheckCircle2 className="h-3 w-3" /> Link Verified
                        </span>
                      )}
                      {expiryBadge(c.expiry_date)}
                    </div>
                    <h3 className="font-bold text-[#12203A] text-base mt-1.5">{c.title}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {c.issuing_organization}
                      {c.credential_id ? ` · ID: ${c.credential_id}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => openEdit(c)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#2767B5]">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => void handleDelete(c.id)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="text-xs text-slate-500">
                  {c.issue_date ? `Issued ${c.issue_date.slice(0, 10)}` : ''}
                  {c.expiry_date ? ` · Expires ${c.expiry_date.slice(0, 10)}` : ''}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    {c.linked_skill_name && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 text-[#0F766E] border border-teal-200 px-2.5 py-0.5 font-medium">
                        <Link2 className="h-3 w-3" /> {c.linked_skill_name}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {c.credential_url && (
                      <>
                        <a href={c.credential_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#2767B5] hover:underline font-semibold">
                          Verify URL <ExternalLink className="h-3 w-3" />
                        </a>
                        {c.verification_status !== 'verified' && (
                          <button onClick={() => void handleVerifyLink(c.id)} className="font-semibold text-[#1AA097] hover:underline">
                            Check Link
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {synced.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="font-bold text-sm text-[#12203A] mb-3">Synced External Courses ({synced.length})</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {synced.map((sc) => (
                  <div key={sc.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="font-semibold text-[#12203A]">{sc.external_course_title}</div>
                    <div className="text-slate-500 mt-0.5">{sc.provider_name} · {sc.credential_code}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Edit Certificate' : 'Add Certificate'}
        subtitle="Include a verification URL or PDF so employers can trust the credential."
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
              Save Anyway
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Certificate Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. AWS Cloud Practitioner"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Issued By *</label>
              <input
                required
                value={org}
                onChange={(e) => setOrg(e.target.value)}
                placeholder="Coursera / AWS"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Credential ID</label>
              <input
                value={credId}
                onChange={(e) => setCredId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Date</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Expiry Date (Optional)</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Verification URL</label>
            <input
              value={credUrl}
              onChange={(e) => setCredUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Link to Skill (Optional)</label>
            <select
              value={skillId}
              onChange={(e) => setSkillId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">None</option>
              {taxonomy.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <div className="font-semibold text-[#12203A] flex items-center gap-1.5">
              <FileUp className="h-3.5 w-3.5 text-[#1AA097]" /> Upload Certificate PDF (Optional)
            </div>
            <input
              type="file"
              accept=".pdf,.txt"
              onChange={(e) => void handleUploadDoc(e.target.files?.[0] ?? null)}
              className="w-full"
            />
            {docName && <div className="text-[#0F766E] font-medium">✓ {docName}</div>}
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-[#2767B5] hover:bg-blue-600 py-2.5 text-sm font-semibold text-white"
          >
            {editingId ? 'Save Changes' : 'Save Certificate'}
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
