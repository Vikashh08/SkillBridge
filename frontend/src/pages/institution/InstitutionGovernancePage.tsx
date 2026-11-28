import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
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

export function InstitutionGovernancePage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);

  const loadGovernance = useCallback(async () => {
    const [uRes, lRes] = await Promise.all([
      apiRequest<{ users: AdminUserRow[] }>('/api/admin/users'),
      apiRequest<{ auditLogs: AuditLogRow[] }>('/api/admin/audit-logs'),
    ]);
    setUsers(uRes.users);
    setLogs(lRes.auditLogs);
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

  return (
    <DashboardLayout
      title="Access Governance, Role Approvals & Audit Logs"
      subtitle="Verify privileged accounts, manage account status, and review security-sensitive system events"
    >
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
