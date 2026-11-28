import React, { useCallback, useEffect, useState } from 'react';
import { Activity, BellRing, Check, FileCheck2, Link2, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';

interface AdminUserRow {
  id: string;
  email: string;
  full_name: string;
  status: 'active' | 'suspended' | 'pending_verification';
  roles: Array<{
    roleAssignmentId: string;
    role: string;
    approvalStatus: 'pending' | 'approved' | 'rejected';
    organizationName: string | null;
  }>;
}

interface AuditLogRow {
  id: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  created_at: string;
}

interface PendingDocRow {
  id: string;
  student_name: string;
  student_email: string;
  document_type: string;
  original_filename: string;
  verification_status: string;
  verification_method: string | null;
  sha256_digest: string | null;
}

interface IntegrationRow {
  id: string;
  provider_name: string;
  integration_type: 'lti_1_3' | 'rest_api' | 'webhook';
  endpoint_url: string | null;
  status: string;
  last_synced_at: string | null;
}

interface SystemHealth {
  database: { status: string; latencyMs: number };
  aiService: { status: string; model_version?: string };
  storage: { writable: boolean; path: string };
  governance: {
    pendingRoleApprovals: number;
    pendingDocumentVerifications: number;
    totalAuditEvents: number;
  };
}

export function InstitutionGovernancePage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [pendingDocs, setPendingDocs] = useState<PendingDocRow[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationRow[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [sweepMsg, setSweepMsg] = useState<string | null>(null);

  // Add integration form
  const [providerName, setProviderName] = useState('');
  const [integrationType, setIntegrationType] = useState<'lti_1_3' | 'rest_api' | 'webhook'>('lti_1_3');
  const [endpointUrl, setEndpointUrl] = useState('');

  const loadGovernance = useCallback(async () => {
    const [uRes, lRes, dRes, iRes, hRes] = await Promise.all([
      apiRequest<{ users: AdminUserRow[] }>('/api/admin/users'),
      apiRequest<{ auditLogs: AuditLogRow[] }>('/api/admin/audit-logs'),
      apiRequest<{ documents: PendingDocRow[] }>('/api/portfolios/pending-verifications'),
      apiRequest<{ integrations: IntegrationRow[] }>('/api/integrations'),
      apiRequest<SystemHealth>('/api/admin/system-health'),
    ]);
    setUsers(uRes.users);
    setLogs(lRes.auditLogs);
    setPendingDocs(dRes.documents);
    setIntegrations(iRes.integrations);
    setHealth(hRes);
  }, []);

  useEffect(() => {
    void loadGovernance();
  }, [loadGovernance]);

  const updateUserStatus = async (userId: string, status: AdminUserRow['status']) => {
    await apiRequest(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadGovernance();
  };

  const updateRoleApproval = async (
    roleAssignmentId: string,
    approvalStatus: 'approved' | 'rejected',
  ) => {
    await apiRequest(`/api/admin/roles/${roleAssignmentId}/approval`, {
      method: 'PATCH',
      body: JSON.stringify({ approvalStatus }),
    });
    await loadGovernance();
  };

  const verifyDocument = async (docId: string, status: 'verified' | 'rejected') => {
    await apiRequest(`/api/portfolios/documents/${docId}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        verificationMethod: 'SHA-256 checksum & registrar review',
      }),
    });
    await loadGovernance();
  };

  const addIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/integrations', {
      method: 'POST',
      body: JSON.stringify({ providerName, integrationType, endpointUrl }),
    });
    setProviderName('');
    setEndpointUrl('');
    await loadGovernance();
  };

  const syncIntegration = async (id: string) => {
    await apiRequest(`/api/integrations/${id}/sync`, { method: 'POST' });
    await loadGovernance();
  };

  const sweepDeadlines = async () => {
    const res = await apiRequest<{ alertsCreated: number }>('/api/notifications/sweep-deadlines', {
      method: 'POST',
    });
    setSweepMsg(`Deadline alert sweep created ${res.alertsCreated} notification(s).`);
  };

  return (
    <DashboardLayout
      title="Access Governance, Credential Verification & System Health"
      subtitle="Verify privileged roles, inspect SHA-256 credentials, manage LMS integrations, and monitor platform health"
    >
      {/* System Health Bar */}
      {health && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500 flex items-center justify-between">
              <span>PostgreSQL</span>
              <Activity className="h-4 w-4 text-[#1AA097]" />
            </div>
            <div className="text-lg font-bold text-[#12203A] mt-1 capitalize">
              {health.database.status} ({health.database.latencyMs}ms)
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">AI Matching Engine</div>
            <div className="text-lg font-bold text-[#12203A] mt-1 capitalize">
              {health.aiService.status}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {health.aiService.model_version ?? 'offline'}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">Pending Verifications</div>
            <div className="text-lg font-bold text-amber-600 mt-1">
              {health.governance.pendingRoleApprovals} roles · {health.governance.pendingDocumentVerifications} docs
            </div>
          </div>
          <div className="bg-[#12203A] text-white rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <div className="text-xs text-slate-300">Opportunity Deadline Alerts</div>
            <button
              onClick={() => void sweepDeadlines()}
              className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <BellRing className="h-3.5 w-3.5" /> Sweep Deadlines Now
            </button>
          </div>
        </div>
      )}

      {sweepMsg && (
        <div className="mb-6 rounded-lg bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-2.5 text-sm text-[#12203A]">
          {sweepMsg}
        </div>
      )}

      {/* Credential Verification Queue */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-6">
        <h2 className="font-bold text-[#12203A] mb-3 flex items-center gap-2">
          <FileCheck2 className="h-4 w-4 text-[#1AA097]" /> Credential &amp; Certificate Verification Queue
        </h2>
        <div className="space-y-3">
          {pendingDocs.map((doc) => (
            <div
              key={doc.id}
              className="p-4 rounded-lg bg-[#F1F5F9] border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="font-semibold text-sm text-[#12203A]">
                  {doc.original_filename}{' '}
                  <span className="text-xs font-normal text-slate-500 capitalize">
                    ({doc.document_type.replace('_', ' ')})
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Owner: {doc.student_name} ({doc.student_email}) · Status:{' '}
                  <span className="font-semibold capitalize">{doc.verification_status}</span>
                </div>
                {doc.sha256_digest && (
                  <div className="text-[11px] font-mono text-slate-500 mt-1 truncate">
                    SHA-256: {doc.sha256_digest}
                  </div>
                )}
              </div>
              {doc.verification_status === 'pending' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => void verifyDocument(doc.id, 'verified')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1AA097] hover:bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Check className="h-3.5 w-3.5" /> Verify
                  </button>
                  <button
                    onClick={() => void verifyDocument(doc.id, 'rejected')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* External Learning Platform Integrations */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-6 grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <h2 className="font-bold text-[#12203A] mb-3 flex items-center gap-2">
            <Link2 className="h-4 w-4 text-[#2767B5]" /> External Learning Platform Integrations
          </h2>
          <div className="space-y-2.5">
            {integrations.map((intg) => (
              <div
                key={intg.id}
                className="p-3.5 rounded-lg bg-[#F1F5F9] border border-slate-200 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-sm text-[#12203A]">{intg.provider_name}</div>
                  <div className="text-xs text-slate-500">
                    {intg.integration_type.toUpperCase()} · Last synced:{' '}
                    {intg.last_synced_at ? new Date(intg.last_synced_at).toLocaleString() : 'Never'}
                  </div>
                </div>
                <button
                  onClick={() => void syncIntegration(intg.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#12203A] text-white px-3 py-1.5 text-xs font-semibold"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Sync
                </button>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={addIntegration} className="lg:col-span-5 space-y-3 pt-1">
          <div className="font-bold text-sm text-[#12203A]">Add LMS / Learning Connector</div>
          <input
            required
            value={providerName}
            onChange={(e) => setProviderName(e.target.value)}
            placeholder="e.g., edX Campus Connector"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={integrationType}
            onChange={(e) => setIntegrationType(e.target.value as typeof integrationType)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="lti_1_3">LTI 1.3</option>
            <option value="rest_api">REST API</option>
            <option value="webhook">Webhook</option>
          </select>
          <input
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
            placeholder="https://lms.example.edu/lti"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Connect Platform
          </button>
        </form>
      </div>

      {/* User Role Approvals */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-6">
        <h2 className="font-bold text-[#12203A] mb-4">User Accounts &amp; Role Verification</h2>
        <div className="space-y-3">
          {users.map((u) => (
            <div
              key={u.id}
              className="p-4 rounded-lg bg-[#F1F5F9] border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div>
                <div className="font-semibold text-[#12203A]">
                  {u.full_name} <span className="text-xs font-normal text-slate-500">({u.email})</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {u.roles.map((r) => (
                    <span
                      key={r.roleAssignmentId}
                      className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-0.5 text-xs"
                    >
                      <span className="font-semibold capitalize">{r.role}</span>
                      <span
                        className={
                          r.approvalStatus === 'approved'
                            ? 'text-[#1AA097]'
                            : r.approvalStatus === 'pending'
                            ? 'text-amber-600 font-semibold'
                            : 'text-red-600'
                        }
                      >
                        {r.approvalStatus}
                      </span>
                      {r.approvalStatus === 'pending' && (
                        <>
                          <button
                            onClick={() => void updateRoleApproval(r.roleAssignmentId, 'approved')}
                            className="text-[#1AA097] font-bold hover:underline"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => void updateRoleApproval(r.roleAssignmentId, 'rejected')}
                            className="text-red-600 font-bold hover:underline"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <select
                value={u.status}
                onChange={(e) => void updateUserStatus(u.id, e.target.value as AdminUserRow['status'])}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white shrink-0"
              >
                <option value="active">Active</option>
                <option value="pending_verification">Pending Verification</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Trail */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h2 className="font-bold text-[#12203A] mb-3 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-[#2767B5]" /> Security Audit Trail
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200">
                <th className="py-2">Timestamp</th>
                <th className="py-2">Actor</th>
                <th className="py-2">Action</th>
                <th className="py-2">Resource</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-slate-100">
                  <td className="py-2 text-slate-500">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="py-2 font-medium text-[#12203A]">
                    {l.actor_email ?? 'system'} ({l.actor_role ?? '—'})
                  </td>
                  <td className="py-2 font-mono text-[#2767B5]">{l.action}</td>
                  <td className="py-2 text-slate-600">
                    {l.resource_type} {l.resource_id ? `(${l.resource_id.slice(0, 8)}...)` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
