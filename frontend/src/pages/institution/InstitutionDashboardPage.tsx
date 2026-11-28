import { useEffect, useState } from 'react';
import { BarChart3, Building2, Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { API_BASE, apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';

interface InstitutionAnalytics {
  institution: { name: string; academic_year: string; domain: string } | null;
  departmentCoverage: Array<{
    department: string;
    course_count: number;
    outcome_count: number;
    mapped_skills_count: number;
  }>;
  skillAlignment: Array<{
    id: string;
    name: string;
    external_id: string;
    industry_job_demand: number;
    courses_covering: number;
    students_confirmed: number;
  }>;
  employabilityIndicators: {
    active_students: number;
    total_applications: number;
    shortlisted_or_selected: number;
    avg_application_match_score: number;
  };
  metricDefinitions: Record<string, string>;
}

interface BenchmarkRow {
  id: string;
  institution_name: string;
  academic_year: string;
  course_count: number;
  confirmed_skills_covered: number;
  active_students: number;
  avg_confirmed_skills_per_student: number;
}

export function InstitutionDashboardPage() {
  const [data, setData] = useState<InstitutionAnalytics | null>(null);
  const [benchmarks, setBenchmarks] = useState<BenchmarkRow[]>([]);
  const [privacyNotice, setPrivacyNotice] = useState('');

  useEffect(() => {
    apiRequest<InstitutionAnalytics>('/api/analytics/institution')
      .then(setData)
      .catch(() => setData(null));
    apiRequest<{ benchmarks: BenchmarkRow[]; privacyNotice: string }>('/api/analytics/benchmarking')
      .then((b) => {
        setBenchmarks(b.benchmarks);
        setPrivacyNotice(b.privacyNotice);
      })
      .catch(() => setBenchmarks([]));
  }, []);

  const emp = data?.employabilityIndicators;

  return (
    <DashboardLayout
      title="Institution Skill Demand, Curriculum & Benchmarking"
      subtitle={`${data?.institution?.name ?? 'Institution'} · Academic Year ${data?.institution?.academic_year ?? '2026-2027'}`}
    >
      <div className="flex justify-end mb-4">
        <a
          href={`${API_BASE}/api/analytics/institution/export`}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <Download className="h-4 w-4" /> Export Institutional CSV Report
        </a>
      </div>

      {/* Aggregated KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Active Students</div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{emp?.active_students ?? '—'}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Submitted Applications</div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{emp?.total_applications ?? '—'}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Shortlisted / Selected</div>
          <div className="text-3xl font-bold text-[#1AA097] mt-2">{emp?.shortlisted_or_selected ?? '—'}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Mean Application Match Score</div>
          <div className="text-3xl font-bold text-[#2767B5] mt-2">
            {emp ? `${emp.avg_application_match_score}%` : '—'}
          </div>
        </div>
      </div>

      {/* Industry Demand vs Curriculum Coverage Chart */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-6">
        <h2 className="font-bold text-[#12203A] mb-1 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#2767B5]" />
          Industry Skill Demand vs. Curriculum &amp; Student Coverage
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Aggregated view across active job postings, confirmed course outcome mappings, and student profiles.
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.skillAlignment ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="industry_job_demand" name="Industry Job Demand" fill="#2767B5" radius={[4, 4, 0, 0]} />
              <Bar dataKey="courses_covering" name="Courses Covering" fill="#1AA097" radius={[4, 4, 0, 0]} />
              <Bar dataKey="students_confirmed" name="Students Confirmed" fill="#12203A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Phase 3: Institution-Wide Benchmarking */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm mb-6">
        <h2 className="font-bold text-[#12203A] mb-1 flex items-center gap-2">
          <Building2 className="h-5 w-5 text-[#1AA097]" />
          Multi-Institution Benchmarking
        </h2>
        <p className="text-xs text-slate-500 mb-4">{privacyNotice}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-2">Institution</th>
                <th className="py-2">Academic Year</th>
                <th className="py-2">Mapped Courses</th>
                <th className="py-2">Confirmed O*NET Skills</th>
                <th className="py-2">Active Students</th>
                <th className="py-2">Avg Skills / Student</th>
              </tr>
            </thead>
            <tbody>
              {benchmarks.map((b) => (
                <tr key={b.id} className="border-b border-slate-100">
                  <td className="py-2.5 font-semibold text-[#12203A]">{b.institution_name}</td>
                  <td className="py-2.5 text-slate-600">{b.academic_year ?? '—'}</td>
                  <td className="py-2.5">{b.course_count}</td>
                  <td className="py-2.5 text-[#1AA097] font-semibold">{b.confirmed_skills_covered}</td>
                  <td className="py-2.5">{b.active_students}</td>
                  <td className="py-2.5 text-[#2767B5] font-semibold">
                    {b.avg_confirmed_skills_per_student}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-[#12203A] mb-3">Department Curriculum Coverage</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-2">Department</th>
                <th className="py-2">Courses</th>
                <th className="py-2">Outcomes</th>
                <th className="py-2">Confirmed O*NET Skills</th>
              </tr>
            </thead>
            <tbody>
              {data?.departmentCoverage.map((dept) => (
                <tr key={dept.department} className="border-b border-slate-100">
                  <td className="py-2.5 font-semibold text-[#12203A]">{dept.department}</td>
                  <td className="py-2.5">{dept.course_count}</td>
                  <td className="py-2.5">{dept.outcome_count}</td>
                  <td className="py-2.5 text-[#1AA097] font-semibold">{dept.mapped_skills_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-[#12203A] mb-3">Transparent Metric Definitions</h2>
          <dl className="space-y-3 text-xs">
            {data &&
              Object.entries(data.metricDefinitions).map(([key, def]) => (
                <div key={key} className="p-3 rounded-lg bg-[#F1F5F9]">
                  <dt className="font-semibold text-[#12203A] font-mono">{key}</dt>
                  <dd className="text-slate-600 mt-1">{def}</dd>
                </div>
              ))}
          </dl>
        </div>
      </div>
    </DashboardLayout>
  );
}
