import { useEffect, useState } from 'react';
import { Database, Users, Shield, RefreshCw, Layers, ServerCrash, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api.js';
import { formatDate, formatUptime } from '../utils/format.js';

export function SystemPage() {
  const [health, setHealth] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadSystem = async () => {
    setLoading(true);
    try {
      const [h, l] = await Promise.all([api.getHealth(), api.getAuditLogs().catch(() => ({ items: [] }))]);
      setHealth(h);
      setLogs(l.items || []);
    } catch (err) {
      setHealth({ status: 'unreachable', error: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSystem();
  }, []);

  const pillars = [
    {
      num: '1',
      icon: Layers,
      title: 'How does each feature work?',
      color: 'text-indigo-600 bg-indigo-50',
      points: [
        'CSV/JSON upload or manual entry → Zod validation → 4-stage pipeline: Filter DELIVERED → Segment COD/E-Pay fees → 3-way PO/GRN/Invoice audit → Threshold check.',
        'Groq AI generates an executive briefing (with deterministic offline fallback so audits never fail).',
        'Full CRUD history, CSV/HTML/TXT export, and optional SMTP email delivery.',
      ],
    },
    {
      num: '2',
      icon: Database,
      title: 'Where is the data stored?',
      color: 'text-emerald-600 bg-emerald-50',
      points: [
        `MongoDB (${health?.database?.databaseName || 'reconflow'}) via Mongoose with strict schemas.`,
        'Collection 1: ReconciliationRun (KPIs, Output 1 matches, Output 2 fee breakdowns, discrepancies, review notes).',
        'Collection 2: AuditLog (append-only activity trail with 90-day TTL auto-expiry).',
      ],
    },
    {
      num: '3',
      icon: Users,
      title: '1,000 users at once?',
      color: 'text-sky-600 bg-sky-50',
      points: [
        'Stateless Express API (horizontal scaling behind load balancers).',
        `Mongoose connection pooling (min ${health?.database?.poolConfig?.minPoolSize || 5}, max ${health?.database?.poolConfig?.maxPoolSize || 50}) + compound indexes + lean projections.`,
        'Gzip compression, pagination (max 50/page), rate limiting, and Idempotency-Key deduplication.',
      ],
    },
    {
      num: '4',
      icon: Shield,
      title: 'Security holes?',
      color: 'text-amber-600 bg-amber-50',
      points: [
        'Helmet HTTP headers, strict CORS allowlist, and recursive NoSQL ($/.) operator sanitization.',
        'Zod schema validation, 2 MB memory-only CSV/JSON upload cap, and 1,000-row limit.',
        'HTML escaping against XSS, CSV formula injection guard, env-only secrets, and prod stack-trace hiding.',
      ],
    },
    {
      num: '5',
      icon: ServerCrash,
      title: 'Server crash → recovery?',
      color: 'text-rose-600 bg-rose-50',
      points: [
        'Graceful SIGTERM/SIGINT shutdown closes HTTP & MongoDB cleanly (10s forced-exit guard).',
        'Exponential-backoff MongoDB auto-reconnect keeps /api/health reporting live status (200 ok / 503 degraded).',
        'Uncaught error handlers + React ErrorBoundary + Docker/Render auto-restart policies.',
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">System Health & Architecture</h1>
          <p className="text-sm text-slate-600 mt-1">
            Live backend telemetry and how ReconFlow solves all 5 production-readiness pillars.
          </p>
        </div>
        <button onClick={loadSystem} className="btn-secondary" disabled={loading}>
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Status
        </button>
      </div>

      {/* Live Health Snapshot */}
      <div className="card p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
        <div>
          <div className="text-xs text-slate-500">API Status</div>
          <div className="font-semibold mt-0.5 uppercase text-emerald-700">
            {health?.status || 'loading...'}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">MongoDB State</div>
          <div className="font-semibold mt-0.5 capitalize">{health?.database?.state || '—'}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Server Uptime</div>
          <div className="font-semibold mt-0.5">{health ? formatUptime(health.uptimeSeconds) : '—'}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Memory (RSS / Heap)</div>
          <div className="font-semibold mt-0.5">
            {health?.runtime ? `${health.runtime.memoryRssMB} MB / ${health.runtime.heapUsedMB} MB` : '—'}
          </div>
        </div>
      </div>

      {/* 5 Production Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {pillars.map(({ num, icon: Icon, title, color, points }) => (
          <div key={num} className="card p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Pillar {num}</div>
                <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
              </div>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              {points.map((pt, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Audit Logs */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Recent Audit Log Events</h2>
        </div>
        <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
          {logs.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 text-center">No audit events recorded yet.</div>
          ) : (
            logs.map((log) => (
              <div key={log._id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
                <div>
                  <span className="font-semibold text-slate-800 mr-2">{log.action}</span>
                  <span className="text-slate-600">{log.summary}</span>
                </div>
                <span className="text-slate-400 shrink-0">{formatDate(log.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
