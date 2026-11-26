import { Download, Search, Upload } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest, formatINR, formatShortDate } from '../lib/api.ts';
import type { Category, StudentRegistryEntry, User } from '../types.ts';

interface AdminDashboardViewProps {
  user: User;
  token: string;
  categories: Category[];
  onRefreshCategories: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function AdminDashboardView({
  user,
  token,
  categories,
  onRefreshCategories,
  onToast,
}: AdminDashboardViewProps) {
  const isSuperAdmin = user.role === 'super_admin';
  const [tab, setTab] = useState<'overview' | 'students' | 'registry' | 'products' | 'reports' | 'audit'>(
    'overview'
  );

  const [stats, setStats] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [students, setStudents] = useState<User[]>([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [registry, setRegistry] = useState<StudentRegistryEntry[]>([]);
  const [registryQuery, setRegistryQuery] = useState('');
  const [csvText, setCsvText] = useState('');
  const [newReg, setNewReg] = useState({
    enrollmentNumber: '',
    officialName: '',
    branch: 'Information Technology',
    admissionYear: '2024',
    studentStatus: 'Active',
  });

  const [adminProducts, setAdminProducts] = useState<any[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [reports, setReports] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [settingsRows, setSettingsRows] = useState<{ key: string; value: string }[]>([]);

  const loadOverview = async () => {
    try {
      const res = await apiRequest<{ stats: any; analytics: any }>('/api/admin/stats', { token });
      setStats(res.stats);
      setAnalytics(res.analytics);
    } catch (err: any) {
      onToast(err.message || 'Failed to load admin stats', 'error');
    }
  };

  const loadStudents = async () => {
    const res = await apiRequest<{ students: User[] }>(
      `/api/admin/students?q=${encodeURIComponent(studentQuery)}`,
      { token }
    );
    setStudents(res.students);
  };

  const loadRegistry = async () => {
    const res = await apiRequest<{ registry: StudentRegistryEntry[] }>(
      `/api/admin/registry?q=${encodeURIComponent(registryQuery)}`,
      { token }
    );
    setRegistry(res.registry);
  };

  const loadProducts = async () => {
    const res = await apiRequest<{ products: any[] }>('/api/admin/products', { token });
    setAdminProducts(res.products);
  };

  const loadReports = async () => {
    const res = await apiRequest<{ reports: any[] }>('/api/admin/reports', { token });
    setReports(res.reports);
  };

  const loadAuditAndSettings = async () => {
    if (!isSuperAdmin) return;
    const [logsRes, setRes] = await Promise.all([
      apiRequest<{ logs: any[] }>('/api/admin/audit-logs', { token }),
      apiRequest<{ settings: { key: string; value: string }[] }>('/api/admin/settings', { token }),
    ]);
    setAuditLogs(logsRes.logs);
    setSettingsRows(setRes.settings);
  };

  useEffect(() => {
    loadOverview();
    loadStudents();
    loadRegistry();
    loadProducts();
    loadReports();
    if (isSuperAdmin) loadAuditAndSettings();
  }, [token]);

  const handleUpdateStudent = async (id: string, patch: Record<string, string>) => {
    try {
      await apiRequest(`/api/admin/students/${id}`, { method: 'PATCH', token, body: patch });
      onToast('Student account updated.', 'success');
      await Promise.all([loadStudents(), loadOverview()]);
    } catch (err: any) {
      onToast(err.message || 'Update failed', 'error');
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvText(reader.result);
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ imported: number; skipped: number }>('/api/admin/registry/import', {
        method: 'POST',
        token,
        body: { csvContent: csvText },
      });
      onToast(`Imported ${res.imported} student records (${res.skipped} skipped).`, 'success');
      setCsvText('');
      await loadRegistry();
    } catch (err: any) {
      onToast(err.message || 'CSV import failed', 'error');
    }
  };

  const handleAddSingleRegistry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/registry/add', { method: 'POST', token, body: newReg });
      onToast('Registry record saved.', 'success');
      setNewReg({
        enrollmentNumber: '',
        officialName: '',
        branch: 'Information Technology',
        admissionYear: '2024',
        studentStatus: 'Active',
      });
      await loadRegistry();
    } catch (err: any) {
      onToast(err.message || 'Failed to add registry record', 'error');
    }
  };

  const handleDownloadCsvTemplate = () => {
    const csv = `enrollmentNumber,officialName,branch,admissionYear,studentStatus\n0101IT241070,Priya Sen,Information Technology,2024,Active\n0101CS241071,Harshvardhan Patel,Computer Science and Engineering,2024,Active\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'uit_rgpv_student_registry_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleModerateProduct = async (id: string, status: 'active' | 'paused' | 'removed') => {
    try {
      await apiRequest(`/api/admin/products/${id}/moderate`, { method: 'PATCH', token, body: { status } });
      onToast(`Listing status set to ${status}.`, 'success');
      await Promise.all([loadProducts(), loadOverview()]);
    } catch (err: any) {
      onToast(err.message || 'Moderation failed', 'error');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        token,
        body: { name: newCatName, description: newCatDesc },
      });
      setNewCatName('');
      setNewCatDesc('');
      onToast('Category created.', 'success');
      onRefreshCategories();
    } catch (err: any) {
      onToast(err.message || 'Failed to create category', 'error');
    }
  };

  const handleResolveReport = async (
    reportId: string,
    status: 'resolved' | 'dismissed',
    removeTargetProduct = false,
    suspendTargetUser = false
  ) => {
    try {
      await apiRequest(`/api/admin/reports/${reportId}`, {
        method: 'PATCH',
        token,
        body: {
          status,
          resolutionNote: `Reviewed by ${user.fullName}`,
          removeTargetProduct,
          suspendTargetUser,
        },
      });
      onToast(`Report ${status}.`, 'success');
      await Promise.all([loadReports(), loadProducts(), loadStudents(), loadOverview()]);
    } catch (err: any) {
      onToast(err.message || 'Resolution failed', 'error');
    }
  };

  const handleSaveSetting = async (key: string, value: string) => {
    try {
      await apiRequest('/api/admin/settings', { method: 'PATCH', token, body: { [key]: value } });
      onToast(`Setting "${key}" updated.`, 'success');
      await loadAuditAndSettings();
    } catch (err: any) {
      onToast(err.message || 'Failed to update setting', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-24 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {isSuperAdmin ? 'Super Administrator Console' : 'Administrator Console'}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0F1E36] dark:text-white">
            UIT CampusMart Operations
          </h1>
        </div>
      </div>

      {/* KPI Summary Grid */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Total Students', val: stats.totalStudents },
            { label: 'Verified Students', val: stats.verifiedStudents },
            { label: 'Pending Verification', val: stats.pendingVerification },
            { label: 'Suspended Accounts', val: stats.suspendedAccounts },
            { label: 'Active Products', val: stats.activeProducts },
            { label: 'Sold Products', val: stats.soldProducts },
            { label: 'Total Listings', val: stats.totalListings },
            { label: 'Open Reports', val: stats.reportedListings },
          ].map((k) => (
            <div
              key={k.label}
              className="p-4 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
              <p className="font-mono text-2xl font-bold text-[#0F1E36] dark:text-white tabular-nums mt-1">
                {k.val}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Admin Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg overflow-x-auto">
        {(
          [
            { id: 'overview', label: 'Analytics' },
            { id: 'students', label: 'Students' },
            { id: 'registry', label: 'Enrollment Registry & CSV' },
            { id: 'products', label: 'Products & Categories' },
            { id: 'reports', label: `Reports (${reports.filter((r) => r.status === 'open').length})` },
            ...(isSuperAdmin ? ([{ id: 'audit', label: 'Audit Logs & Settings' }] as const) : []),
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-white dark:bg-[#0A1220] text-[#0F1E36] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ANALYTICS OVERVIEW */}
      {tab === 'overview' && analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
            <h2 className="font-display text-base font-semibold mb-4">Most Popular Categories</h2>
            <div className="space-y-3">
              {analytics.popularCategories.map((c: any) => (
                <div key={c.name} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700 dark:text-slate-300">{c.name}</span>
                  <span className="font-mono font-semibold tabular-nums">{c.count} listings</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
            <h2 className="font-display text-base font-semibold mb-4">Most Active Sellers</h2>
            <div className="space-y-3">
              {analytics.activeSellers.map((s: any) => (
                <div key={s.id} className="flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-[#0F1E36] dark:text-white">{s.fullName}</p>
                    <p className="text-xs text-slate-500">
                      {s.branch} · {s.admissionYear}
                    </p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums">{s.listingCount} items</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
            <h2 className="font-display text-base font-semibold mb-3">Product Listing Trends</h2>
            <div className="space-y-2 text-sm">
              {analytics.listingTrends.map((t: any) => (
                <div key={t.month} className="flex justify-between font-mono tabular-nums">
                  <span>{t.month}</span>
                  <span>{t.count} listings</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
            <h2 className="font-display text-base font-semibold mb-3">Monthly Student Registrations</h2>
            <div className="space-y-2 text-sm">
              {analytics.monthlyRegistrations.length === 0 ? (
                <p className="text-xs text-slate-500">No student registrations recorded yet.</p>
              ) : (
                analytics.monthlyRegistrations.map((m: any) => (
                  <div key={m.month} className="flex justify-between font-mono tabular-nums">
                    <span>{m.month}</span>
                    <span>{m.count} students</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* STUDENT MANAGEMENT */}
      {tab === 'students' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Search by enrollment number, name, or branch..."
                className="w-full pl-9 pr-3 py-2 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
            </div>
            <button
              type="button"
              onClick={loadStudents}
              className="px-4 py-2 bg-[#0F1E36] dark:bg-emerald-600 text-white text-sm rounded-lg"
            >
              Search
            </button>
          </div>

          <div className="bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-[#1E2D45] text-slate-500">
                <tr>
                  <th className="py-3 px-4">Enrollment No.</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Branch / Batch</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2D45]">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-[#16233A]">
                    <td className="py-3 px-4 font-mono font-medium">{s.enrollmentNumber}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0F1E36] dark:text-white">{s.fullName}</p>
                      <p className="text-slate-500">{s.email}</p>
                    </td>
                    <td className="py-3 px-4">
                      {s.branch} · {s.admissionYear}
                    </td>
                    <td className="py-3 px-4 capitalize">{s.role.replace('_', ' ')}</td>
                    <td className="py-3 px-4 capitalize">{s.verificationStatus.replace('_', ' ')}</td>
                    <td className="py-3 px-4 capitalize">{s.accountStatus}</td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {s.verificationStatus !== 'verified' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStudent(s.id, { verificationStatus: 'verified' })}
                          className="px-2.5 py-1 bg-emerald-700 text-white rounded"
                        >
                          Verify
                        </button>
                      )}
                      {s.role !== 'super_admin' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateStudent(s.id, {
                              accountStatus: s.accountStatus === 'active' ? 'suspended' : 'active',
                            })
                          }
                          className="px-2.5 py-1 border border-slate-200 dark:border-[#1E2D45] rounded hover:text-rose-600"
                        >
                          {s.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                      {isSuperAdmin && s.role !== 'super_admin' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateStudent(s.id, {
                              role: s.role === 'admin' ? 'student' : 'admin',
                            })
                          }
                          className="px-2.5 py-1 border border-slate-200 dark:border-[#1E2D45] rounded"
                        >
                          {s.role === 'admin' ? 'Demote' : 'Make Admin'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ENROLLMENT REGISTRY & CSV IMPORT */}
      {tab === 'registry' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleImportCsv}
              className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold">Batch CSV Student Registry Import</h2>
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template CSV</span>
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Columns: enrollmentNumber, officialName, branch, admissionYear, studentStatus (Active | Graduated | Suspended)
              </p>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload .csv file</span>
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="hidden" />
              </label>
              <textarea
                rows={4}
                required
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="0101IT241070,Priya Sen,Information Technology,2024,Active"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-700 text-white text-xs font-medium rounded-lg"
              >
                Import CSV Records
              </button>
            </form>

            <form
              onSubmit={handleAddSingleRegistry}
              className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl space-y-3"
            >
              <h2 className="font-display text-base font-semibold">Add Single Enrollment Record</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={newReg.enrollmentNumber}
                  onChange={(e) => setNewReg({ ...newReg, enrollmentNumber: e.target.value })}
                  placeholder="Enrollment (0101IT241068)"
                  className="px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs font-mono uppercase"
                />
                <input
                  type="text"
                  required
                  value={newReg.officialName}
                  onChange={(e) => setNewReg({ ...newReg, officialName: e.target.value })}
                  placeholder="Official Student Name"
                  className="px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs"
                />
                <input
                  type="text"
                  required
                  value={newReg.branch}
                  onChange={(e) => setNewReg({ ...newReg, branch: e.target.value })}
                  placeholder="Branch"
                  className="px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    required
                    value={newReg.admissionYear}
                    onChange={(e) => setNewReg({ ...newReg, admissionYear: e.target.value })}
                    className="px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs font-mono"
                  />
                  <select
                    value={newReg.studentStatus}
                    onChange={(e) => setNewReg({ ...newReg, studentStatus: e.target.value })}
                    className="px-2 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs"
                  >
                    <option value="Active">Active</option>
                    <option value="Graduated">Graduated</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0F1E36] dark:bg-emerald-600 text-white text-xs font-medium rounded-lg"
              >
                Save Registry Record
              </button>
            </form>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={registryQuery}
              onChange={(e) => setRegistryQuery(e.target.value)}
              placeholder="Filter official registry by enrollment or name..."
              className="w-full max-w-md px-3 py-2 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
            />
            <button
              type="button"
              onClick={loadRegistry}
              className="px-4 py-2 bg-[#0F1E36] text-white text-xs font-medium rounded-lg"
            >
              Filter
            </button>
          </div>

          <div className="bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-[#1E2D45] text-slate-500">
                <tr>
                  <th className="py-3 px-4">Enrollment No.</th>
                  <th className="py-3 px-4">Official Name</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Year</th>
                  <th className="py-3 px-4">Registry Status</th>
                  <th className="py-3 px-4">Claimed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2D45]">
                {registry.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-mono font-medium">{r.enrollmentNumber}</td>
                    <td className="py-2.5 px-4">{r.officialName}</td>
                    <td className="py-2.5 px-4">{r.branch}</td>
                    <td className="py-2.5 px-4 font-mono">{r.admissionYear}</td>
                    <td className="py-2.5 px-4">
                      <select
                        value={r.studentStatus}
                        onChange={async (e) => {
                          await apiRequest(`/api/admin/registry/${r.id}`, {
                            method: 'PATCH',
                            token,
                            body: { studentStatus: e.target.value },
                          });
                          onToast('Registry status updated.', 'success');
                          loadRegistry();
                        }}
                        className="px-2 py-1 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded text-xs"
                      >
                        <option value="Active">Active</option>
                        <option value="Graduated">Graduated</option>
                        <option value="Suspended">Suspended</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-4">{r.claimedBy ? 'Claimed' : 'Unclaimed'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PRODUCTS & CATEGORIES */}
      {tab === 'products' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCategory}
            className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl flex flex-wrap items-end gap-3"
          >
            <div>
              <label className="block text-xs font-medium mb-1">New Category Name</label>
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g. Lab Coats & Drafters"
                className="px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium mb-1">Description</label>
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Short category summary..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs"
              />
            </div>
            <button type="submit" className="px-4 py-2 bg-emerald-700 text-white text-xs font-medium rounded-lg">
              Add Category ({categories.length})
            </button>
          </form>

          <div className="bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-[#1E2D45] text-slate-500">
                <tr>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Seller (Enrollment)</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2D45]">
                {adminProducts.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-medium max-w-xs truncate">{p.title}</td>
                    <td className="py-2.5 px-4">{p.categoryName}</td>
                    <td className="py-2.5 px-4">
                      {p.sellerName} (<span className="font-mono">{p.sellerEnrollment}</span>)
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums">{formatINR(p.sellingPrice, p.productType)}</td>
                    <td className="py-2.5 px-4 capitalize">{p.status}</td>
                    <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {p.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => handleModerateProduct(p.id, 'active')}
                          className="px-2.5 py-1 bg-emerald-700 text-white rounded"
                        >
                          Approve
                        </button>
                      )}
                      {p.status !== 'removed' && (
                        <button
                          type="button"
                          onClick={() => handleModerateProduct(p.id, 'removed')}
                          className="px-2.5 py-1 bg-rose-600 text-white rounded"
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl text-sm text-slate-500">
              No reports filed.
            </div>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">
                    <span className="uppercase font-semibold">{r.status}</span> · Reported by {r.reporterName} (
                    <span className="font-mono">{r.reporterEnrollment}</span>) · {formatShortDate(r.createdAt)}
                  </p>
                  <p className="text-sm font-semibold text-[#0F1E36] dark:text-white">
                    {r.targetType === 'product' ? `Product: ${r.productTitle}` : `User: ${r.targetUserName}`} — {r.reason}
                  </p>
                  {r.details && <p className="text-xs text-slate-600 dark:text-slate-300">{r.details}</p>}
                </div>
                {r.status === 'open' && (
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {r.targetType === 'product' && (
                      <button
                        type="button"
                        onClick={() => handleResolveReport(r.id, 'resolved', true, false)}
                        className="px-3 py-1.5 bg-rose-600 text-white text-xs font-medium rounded-lg"
                      >
                        Remove Listing & Resolve
                      </button>
                    )}
                    {r.targetType === 'user' && (
                      <button
                        type="button"
                        onClick={() => handleResolveReport(r.id, 'resolved', false, true)}
                        className="px-3 py-1.5 bg-rose-600 text-white text-xs font-medium rounded-lg"
                      >
                        Suspend User & Resolve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleResolveReport(r.id, 'dismissed')}
                      className="px-3 py-1.5 border border-slate-200 dark:border-[#1E2D45] text-xs font-medium rounded-lg"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SUPER ADMIN AUDIT LOGS & SETTINGS */}
      {tab === 'audit' && isSuperAdmin && (
        <div className="space-y-6">
          <div className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl space-y-3">
            <h2 className="font-display text-base font-semibold">Platform Settings</h2>
            <div className="space-y-3">
              {settingsRows.map((s) => (
                <div key={s.key} className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <span className="text-xs font-mono w-64 text-slate-600 dark:text-slate-300">{s.key}</span>
                  <input
                    type="text"
                    defaultValue={s.value}
                    onBlur={(e) => {
                      if (e.target.value !== s.value) handleSaveSetting(s.key, e.target.value);
                    }}
                    className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl overflow-x-auto">
            <div className="p-4 border-b border-slate-200 dark:border-[#1E2D45]">
              <h2 className="font-display text-base font-semibold">Immutable Admin Audit Logs</h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-[#1E2D45] text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2D45]">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 px-4 font-mono tabular-nums">{formatShortDate(l.createdAt)}</td>
                    <td className="py-2.5 px-4">
                      {l.actorName} ({l.actorRole})
                    </td>
                    <td className="py-2.5 px-4 font-mono">{l.action}</td>
                    <td className="py-2.5 px-4 font-mono">
                      {l.targetType} {l.targetId || ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
