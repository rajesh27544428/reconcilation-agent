import { useEffect, useState } from 'react';
import {
  IndianRupee,
  TrendingDown,
  Wallet,
  AlertTriangle,
  PlayCircle,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { api } from '../services/api.js';
import { formatDate, formatINR, createIdempotencyKey } from '../utils/format.js';
import { KpiCard } from '../components/KpiCard.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

const PIE_COLORS = ['#10b981', '#f59e0b', '#f43f5e'];

export function DashboardPage({ onNavigate, onOpenRun, notify }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [runningDemo, setRunningDemo] = useState(false);
  const [error, setError] = useState('');

  const loadStats = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getDashboardStats();
      setStats(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleQuickDemo = async () => {
    setRunningDemo(true);
    try {
      const { run } = await api.runDemo({}, createIdempotencyKey());
      notify('success', `Benchmark audit completed — Status: ${run.overallStatus}`);
      onOpenRun(run._id);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setRunningDemo(false);
    }
  };

  const totals = stats?.totals || {};
  const statusData = [
    { name: 'Matched', value: stats?.statusCounts?.MATCHED || 0 },
    { name: 'Requires Review', value: stats?.statusCounts?.REQUIRES_REVIEW || 0 },
    { name: 'Held (< Threshold)', value: stats?.statusCounts?.HELD_BELOW_THRESHOLD || 0 },
  ].filter((d) => d.value > 0);

  const paymentData = [
    { name: 'COD Net', amount: Number(totals.codTotalNet || 0) },
    { name: 'E-Payment Net', amount: Number(totals.epaymentTotalNet || 0) },
    { name: 'Deductions', amount: Number(totals.totalDeductions || 0) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">B2B Reconciliation Dashboard</h1>
          <p className="text-sm text-slate-600 mt-1">
            Automated Moglix / Amazon sales filtering, COD vs E-Payment deductions, and 3-way PO/GRN/Invoice auditing.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={loadStats} className="btn-secondary" disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button onClick={handleQuickDemo} className="btn-primary" disabled={runningDemo}>
            <PlayCircle className="w-4 h-4" />
            {runningDemo ? 'Running Demo...' : 'Run Benchmark Demo'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Gross Delivered"
          value={formatINR(totals.totalGrossDelivered)}
          subtitle={`${totals.totalDeliveredOrders || 0} delivered · ${totals.totalDiscardedOrders || 0} discarded`}
          icon={IndianRupee}
          accent="indigo"
        />
        <KpiCard
          title="Platform Deductions"
          value={formatINR(totals.totalDeductions)}
          subtitle="Commission, closing, shipping, PG & 18% GST"
          icon={TrendingDown}
          accent="amber"
        />
        <KpiCard
          title="Net Vendor Payable"
          value={formatINR(totals.totalNetPayable)}
          subtitle={`COD ${totals.codCount || 0} · E-Pay ${totals.epaymentCount || 0} orders`}
          icon={Wallet}
          accent="emerald"
        />
        <KpiCard
          title="Audit Exceptions"
          value={totals.totalDiscrepancies || 0}
          subtitle={`Across ${totals.totalRuns || 0} saved reconciliation runs`}
          icon={AlertTriangle}
          accent="rose"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-5 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Payment Flow Split (COD vs E-Payment vs Fees)</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Cumulative settlement amounts persisted in MongoDB</p>
          {totals.totalRuns > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentData}>
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip formatter={(val) => formatINR(val)} />
                  <Bar dataKey="amount" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center bg-slate-50 rounded-lg border border-dashed border-slate-200 p-6">
              <p className="text-sm font-medium text-slate-700">No reconciliation runs yet</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Click &ldquo;Run Benchmark Demo&rdquo; to populate the dashboard with the 7-order Moglix dataset.
              </p>
              <button onClick={handleQuickDemo} className="btn-primary" disabled={runningDemo}>
                <PlayCircle className="w-4 h-4" />
                Run First Audit
              </button>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h2 className="text-base font-semibold text-slate-900">Run Status Distribution</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Outcome breakdown across runs</p>
          {statusData.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3}>
                    {statusData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-200">
              No status data yet
            </div>
          )}
        </div>
      </div>

      {/* Recent Runs */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Recent Reconciliation Runs</h2>
          <button
            onClick={() => onNavigate('history')}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
          >
            View all <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Run Name</th>
                <th className="px-5 py-3 text-left">Source</th>
                <th className="px-5 py-3 text-right">Gross Delivered</th>
                <th className="px-5 py-3 text-right">Net Payable</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-left">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(stats?.recentRuns || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No runs saved yet. Start a benchmark demo, upload a CSV, or enter orders manually.
                  </td>
                </tr>
              ) : (
                stats.recentRuns.map((run) => (
                  <tr
                    key={run._id}
                    onClick={() => onOpenRun(run._id)}
                    className="hover:bg-slate-50 cursor-pointer transition"
                  >
                    <td className="px-5 py-3 font-medium text-indigo-700">{run.runName}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">{run.sourceType.replaceAll('_', ' ')}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatINR(run.metrics?.totalGrossDelivered)}</td>
                    <td className="px-5 py-3 text-right font-medium tabular-nums">
                      {formatINR(run.metrics?.totalNetPayable)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge value={run.overallStatus} />
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">{formatDate(run.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
