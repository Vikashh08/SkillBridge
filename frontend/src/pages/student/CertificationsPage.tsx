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
import type { OnetSkill } from '../../types';

interface CertRow {
  id: string;
  title: string;
  issuing_organization: string;
  issue_date?: string | null;
  expiry_date?: string | null;
  credential_id?: string | null;
  credential_url?: string | null;
  document_id?: string | null;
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

  const resetForm = () => {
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
        setMsg('Certification saved and linked to Skill Evidence.');
      }
      resetForm();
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCert(false);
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
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-bold">
          <AlertTriangle className="h-3 w-3" /> Expired
        </span>
      );
    }
    if (days <= 60) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">
          <AlertTriangle className="h-3 w-3" /> Expires in {days}d
        </span>
      );
    }
    return null;
  };

  return (
    <DashboardLayout
      title="Certifications & Training"
      subtitle="Upload certificates, track expiration dates, verify issuer URLs, detect duplicates, and attach O*NET skill evidence"
    >
      {msg && (
        <div className="mb-5 rounded-xl bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-3 text-sm font-medium text-[#12203A]">
          {msg}
        </div>
      )}

      {dupWarning && (
        <div className="mb-5 rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-medium text-amber-900 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {dupWarning}
          </div>
          <button
            type="button"
            onClick={() => void submitCert(true)}
            className="rounded-lg bg-amber-600 text-white px-3 py-1.5 text-xs font-semibold shrink-0"
          >
            Add Anyway
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <BadgeCheck className="h-4 w-4 text-[#2767B5]" />
              {editingId ? 'Edit Certification' : 'Add Certification'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs text-slate-500 hover:underline">
                Cancel
              </button>
            )}
          </div>

          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Certificate Title (e.g. AWS Solutions Architect)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              required
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              placeholder="Issuing Organization"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={credId}
              onChange={(e) => setCredId(e.target.value)}
              placeholder="Credential ID"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Issue Date</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Expiry Date (Optional)</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <input
            value={credUrl}
            onChange={(e) => setCredUrl(e.target.value)}
            placeholder="Credential Verification URL (https://...)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />

          <select
            value={skillId}
            onChange={(e) => setSkillId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
          >
            <option value="">Map to O*NET Skill Evidence (Optional)</option>
            {taxonomy.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.external_id})
              </option>
            ))}
          </select>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <div className="font-semibold text-[#12203A] flex items-center gap-1.5">
              <FileUp className="h-3.5 w-3.5 text-[#1AA097]" /> Certificate Document (PDF)
            </div>
            <input
              type="file"
              accept=".pdf,.txt"
              onChange={(e) => void handleUploadDoc(e.target.files?.[0] ?? null)}
              className="w-full text-[11px]"
            />
            {docName && <div className="text-[#1AA097] font-medium">✓ Attached: {docName}</div>}
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> {editingId ? 'Update Certificate' : 'Save Certification'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
            <h2 className="font-bold text-[#12203A]">Your Certifications ({certs.length})</h2>
            {certs.length === 0 ? (
              <p className="text-sm text-slate-500">No certifications added yet.</p>
            ) : (
              certs.map((c) => (
                <div key={c.id} className="p-4 rounded-xl bg-[#F1F5F9] border border-slate-200 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#12203A] text-sm">{c.title}</span>
                        {c.verification_status === 'verified' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
                            <CheckCircle2 className="h-3 w-3" /> Link Verified
                          </span>
                        ) : (
                          <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-600">
                            {c.verification_status}
                          </span>
                        )}
                        {expiryBadge(c.expiry_date)}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {c.issuing_organization}
                        {c.credential_id ? ` · ID: ${c.credential_id}` : ''}
                        {c.issue_date ? ` · Issued: ${c.issue_date.slice(0, 10)}` : ''}
                        {c.expiry_date ? ` · Expires: ${c.expiry_date.slice(0, 10)}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          setEditingId(c.id);
                          setTitle(c.title);
                          setOrg(c.issuing_organization);
                          setIssueDate(c.issue_date?.slice(0, 10) ?? '');
                          setExpiryDate(c.expiry_date?.slice(0, 10) ?? '');
                          setCredId(c.credential_id ?? '');
                          setCredUrl(c.credential_url ?? '');
                          setSkillId(c.linked_skill_id ?? '');
                        }}
                        className="p-1 text-slate-400 hover:text-[#2767B5]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => void handleDelete(c.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {c.linked_skill_name && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1AA097]/15 text-[#0F766E] px-2.5 py-0.5 text-[11px] font-medium">
                          <Link2 className="h-3 w-3" /> {c.linked_skill_name}
                        </span>
                      )}
                      {c.document_filename && (
                        <span className="text-[11px] text-slate-500">PDF: {c.document_filename}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {c.credential_url && (
                        <>
                          <a
                            href={c.credential_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#2767B5] hover:underline font-medium"
                          >
                            Issuer Link <ExternalLink className="h-3 w-3" />
                          </a>
                          {c.verification_status !== 'verified' && (
                            <button
                              onClick={() => void handleVerifyLink(c.id)}
                              className="font-semibold text-[#1AA097] hover:underline"
                            >
                              Verify Link
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <h3 className="font-bold text-[#12203A] text-sm mb-3">
              Synced External LMS Credentials ({synced.length})
            </h3>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {synced.map((sc) => (
                <div key={sc.id} className="p-3 rounded-xl bg-[#F1F5F9] border border-slate-200 text-xs">
                  <div className="font-semibold text-[#12203A]">{sc.external_course_title}</div>
                  <div className="text-slate-600 mt-0.5">
                    {sc.provider_name} · Code: {sc.credential_code}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
