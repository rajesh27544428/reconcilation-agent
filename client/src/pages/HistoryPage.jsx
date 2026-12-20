import { useEffect, useState } from 'react';
import { Search, Trash2, Eye, ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../services/api.js';
import { formatDate, formatINR } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function HistoryPage({ onOpenRun, notify }) {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [reviewFilter, setReviewFilter] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadRuns = async (page = 1) => {
    setLoading(true);
    try {
      const data = await api.listRuns({
        page,
        limit: 10,
        status: statusFilter,
        reviewState: reviewFilter,
        search: debouncedSearch,
      });
      setItems(data.items || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRuns(1);
  }, [statusFilter, reviewFilter, debouncedSearch]);

  const handleDelete = async (e, id, name) => {
    e.stopPropagation();
    if (!window.confirm(`Delete reconciliation run "${name}"? This cannot be undone.`)) return;
    setDeletingId(id);
    try {
      await api.deleteRun(id);
      notify('success', 'Reconciliation run deleted.');
      loadRuns(pagination.page);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">History & Audit Records</h1>
        <p className="text-sm text-slate-600 mt-1">
          Paginated, indexed MongoDB archive of all reconciliation runs ({pagination.total} total).
        </p>
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="input pl-9"
            placeholder="Search by run name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Audit Statuses</option>
          <option value="MATCHED">Matched</option>
          <option value="REQUIRES_REVIEW">Requires Review</option>
          <option value="HELD_BELOW_THRESHOLD">Held (&lt; Threshold)</option>
        </select>
        <select className="input" value={reviewFilter} onChange={(e) => setReviewFilter(e.target.value)}>
          <option value="">All Review States</option>
          <option value="OPEN">Open</option>
          <option value="APPROVED">Approved</option>
          <option value="ON_HOLD">On Hold</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Run Name</th>
                <th className="px-5 py-3 text-left">Orders</th>
                <th className="px-5 py-3 text-right">Net Payable</th>
                <th className="px-5 py-3 text-left">Audit Status</th>
                <th className="px-5 py-3 text-left">Review</th>
                <th className="px-5 py-3 text-left">Date</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                    Loading reconciliation history...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                    No matching reconciliation runs found.
                  </td>
                </tr>
              ) : (
                items.map((run) => (
                  <tr
                    key={run._id}
                    onClick={() => onOpenRun(run._id)}
                    className="hover:bg-slate-50 cursor-pointer transition"
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-indigo-700">{run.runName}</div>
                      <div className="text-xs text-slate-400">{run.sourceType.replaceAll('_', ' ')}</div>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {run.metrics?.deliveredCount || 0} del / {run.metrics?.discardedCount || 0} disc
                    </td>
                    <td className="px-5 py-3 text-right font-medium tabular-nums">
                      {formatINR(run.metrics?.totalNetPayable)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge value={run.overallStatus} />
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge value={run.reviewState} />
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">{formatDate(run.createdAt)}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenRun(run._id);
                          }}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200"
                          title="Inspect run"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => handleDelete(e, run._id, run.runName)}
                          disabled={deletingId === run._id}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-50"
                          title="Delete run"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              className="btn-secondary py-1 px-2.5 text-xs"
              disabled={pagination.page <= 1}
              onClick={() => loadRuns(pagination.page - 1)}
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              className="btn-secondary py-1 px-2.5 text-xs"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => loadRuns(pagination.page + 1)}
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
