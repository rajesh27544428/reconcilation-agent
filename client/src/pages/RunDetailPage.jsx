import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Mail, Save, Trash2, AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { api } from '../services/api.js';
import { formatDate, formatINR } from '../utils/format.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { KpiCard } from '../components/KpiCard.jsx';

export function RunDetailPage({ runId, onBack, notify }) {
  const [run, setRun] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('matches');
  const [reviewState, setReviewState] = useState('OPEN');
  const [reviewNotes, setReviewNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const loadRun = async () => {
    setLoading(true);
    try {
      const data = await api.getRunById(runId);
      setRun(data);
      setReviewState(data.reviewState || 'OPEN');
      setReviewNotes(data.reviewNotes || '');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRun();
  }, [runId]);

  const handleSaveReview = async () => {
    setSaving(true);
    try {
      const updated = await api.updateRun(runId, { reviewState, reviewNotes });
      setRun(updated);
      notify('success', 'Review status & notes saved to MongoDB.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Permanently delete this reconciliation run?')) return;
    try {
      await api.deleteRun(runId);
      notify('success', 'Run deleted.');
      onBack();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleSendEmail = async (e) => {
    e.preventDefault();
    setSendingEmail(true);
    try {
      await api.emailRun(runId, recipientEmail.trim());
      notify('success', `Executive report emailed to ${recipientEmail}.`);
      setRecipientEmail('');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSendingEmail(false);
    }
  };

  if (loading) {
    return <div className="card p-10 text-center text-sm text-slate-500">Loading reconciliation report...</div>;
  }

  if (!run) {
    return (
      <div className="card p-10 text-center space-y-3">
        <p className="text-sm text-slate-600">Reconciliation run not found.</p>
        <button onClick={onBack} className="btn-secondary">Back to History</button>
      </div>
    );
  }

  const m = run.metrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="space-y-1">
          <button onClick={onBack} className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to History
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">{run.runName}</h1>
            <StatusBadge value={run.overallStatus} />
            <StatusBadge value={run.reviewState} />
          </div>
          <p className="text-xs text-slate-500">
            Source: {run.sourceType.replaceAll('_', ' ')} · Created {formatDate(run.createdAt)} · Execution {m.executionTimeMs} ms
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a href={api.getExportUrl(run._id, 'csv')} className="btn-secondary text-xs py-1.5">
            <Download className="w-3.5 h-3.5" /> CSV
          </a>
          <a href={api.getExportUrl(run._id, 'html')} className="btn-secondary text-xs py-1.5">
            <Download className="w-3.5 h-3.5" /> HTML
          </a>
          <a href={api.getExportUrl(run._id, 'txt')} className="btn-secondary text-xs py-1.5">
            <Download className="w-3.5 h-3.5" /> TXT
          </a>
          <button onClick={handleDelete} className="btn-danger text-xs">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Gross Delivered" value={formatINR(m.totalGrossDelivered)} subtitle={`${m.deliveredCount} kept · ${m.discardedCount} discarded`} accent="indigo" />
        <KpiCard title="Platform Deductions" value={formatINR(m.totalDeductions)} subtitle="Referral + Closing + Ship + PG + GST" accent="amber" />
        <KpiCard title="Net Remittance" value={formatINR(m.totalNetPayable)} subtitle={`COD ${formatINR(m.codTotalNet)} · E-Pay ${formatINR(m.epaymentTotalNet)}`} accent="emerald" />
        <KpiCard
          title="Threshold Check"
          value={m.isThresholdMet ? 'MET' : 'HELD'}
          subtitle={`Min threshold ${formatINR(run.config.minPayoutThreshold)}`}
          accent={m.isThresholdMet ? 'emerald' : 'rose'}
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'matches', label: `Output 1: Invoices (${run.output1InvoiceMatches.length})` },
          { id: 'fees', label: `Output 2: Fee Breakdown (${run.output2FeeDeductions.length})` },
          { id: 'discrepancies', label: `Discrepancies (${run.discrepancies.length})` },
          { id: 'discarded', label: `Discarded (${run.discardedRecords.length})` },
          { id: 'summary', label: 'AI Executive Summary' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition ${
              tab === item.id ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'matches' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Invoice</th>
                <th className="px-4 py-3 text-left">PO</th>
                <th className="px-4 py-3 text-left">Method</th>
                <th className="px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Net Payable</th>
                <th className="px-4 py-3 text-left">Payment Voucher</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {run.output1InvoiceMatches.map((row) => (
                <tr key={row.invoiceNumber}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {row.invoiceNumber}
                    <div className="text-xs text-slate-400">{row.customerName}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{row.poNumber}</td>
                  <td className="px-4 py-3"><StatusBadge value={row.paymentMethod} /></td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatINR(row.grossInvoiceAmount)}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatINR(row.netRemittancePayable)}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{row.paymentVoucherId}</td>
                  <td className="px-4 py-3"><StatusBadge value={row.reconciliationStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'fees' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Invoice</th>
                <th className="px-4 py-3 text-left">Method</th>
                <th className="px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Referral (10%)</th>
                <th className="px-4 py-3 text-right">Closing</th>
                <th className="px-4 py-3 text-right">Shipping</th>
                <th className="px-4 py-3 text-right">PG / COD</th>
                <th className="px-4 py-3 text-right">GST (18%)</th>
                <th className="px-4 py-3 text-right">Total Ded.</th>
                <th className="px-4 py-3 text-right">Net Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {run.output2FeeDeductions.map((d) => (
                <tr key={d.invoiceNumber}>
                  <td className="px-4 py-3 font-medium text-slate-900">{d.invoiceNumber}</td>
                  <td className="px-4 py-3"><StatusBadge value={d.paymentMethod} /></td>
                  <td className="px-4 py-3 text-right">{formatINR(d.grossInvoiceValue)}</td>
                  <td className="px-4 py-3 text-right">{formatINR(d.referralFee)}</td>
                  <td className="px-4 py-3 text-right">{formatINR(d.closingFee)}</td>
                  <td className="px-4 py-3 text-right">{formatINR(d.shippingLogisticsFee)}</td>
                  <td className="px-4 py-3 text-right">{formatINR(d.paymentGatewayFee)}</td>
                  <td className="px-4 py-3 text-right">{formatINR(d.gstOnPlatformFee)}</td>
                  <td className="px-4 py-3 text-right font-medium text-amber-700">{formatINR(d.totalPlatformDeductions)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-700">{formatINR(d.netPayableToVendor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'discrepancies' && (
        <div className="card p-5 space-y-3">
          {run.discrepancies.length === 0 ? (
            <div className="flex items-center gap-2 text-emerald-700 text-sm">
              <CheckCircle2 className="w-5 h-5" />
              No discrepancies detected — all PO, GRN, and invoice items matched within ₹{run.config.tolerance} tolerance.
            </div>
          ) : (
            run.discrepancies.map((d, idx) => (
              <div key={idx} className="flex items-start gap-3 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-amber-900">
                    {d.discrepancyType}
                    {d.invoiceNumber ? ` · ${d.invoiceNumber}` : ''}
                    {d.itemId ? ` · Item ${d.itemId}` : ''}
                  </div>
                  <div className="text-amber-800 text-xs mt-0.5">{d.description}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'discarded' && (
        <div className="card overflow-x-auto">
          {run.discardedRecords.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">All uploaded orders were delivered and included.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">Order ID</th>
                  <th className="px-4 py-3 text-left">Invoice</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-left">Exclusion Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {run.discardedRecords.map((rec) => (
                  <tr key={rec.orderId}>
                    <td className="px-4 py-3 font-medium">{rec.orderId}</td>
                    <td className="px-4 py-3 text-xs">{rec.invoiceNumber}</td>
                    <td className="px-4 py-3"><StatusBadge value={rec.orderStatus} /></td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatINR(rec.grossAmount)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{rec.exclusionReason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'summary' && (
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Executive Audit Briefing
            </div>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              {run.summarySource === 'GROQ_AI' ? `Groq AI (${run.summaryModel})` : 'Deterministic Engine Fallback'}
            </span>
          </div>
          <pre className="whitespace-pre-wrap text-sm font-sans text-slate-700 bg-slate-50 p-4 rounded-lg border border-slate-200 leading-relaxed">
            {run.summaryText}
          </pre>
        </div>
      )}

      {/* Review Update + Optional Email */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Accounts Manager Sign-Off (Update Record)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select className="input" value={reviewState} onChange={(e) => setReviewState(e.target.value)}>
              <option value="OPEN">OPEN</option>
              <option value="APPROVED">APPROVED</option>
              <option value="ON_HOLD">ON HOLD</option>
              <option value="RESOLVED">RESOLVED</option>
            </select>
            <input
              className="input sm:col-span-2"
              placeholder="Add verification notes for audit trail..."
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end">
            <button onClick={handleSaveReview} disabled={saving} className="btn-primary text-xs">
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Review Decision'}
            </button>
          </div>
        </div>

        <form onSubmit={handleSendEmail} className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Email Executive Summary (Optional SMTP)</h2>
          <p className="text-xs text-slate-500">
            Requires SMTP_USER &amp; SMTP_PASS in server environment. Otherwise safely disabled without errors.
          </p>
          <div className="flex gap-2">
            <input
              type="email"
              required
              className="input"
              placeholder="reviewer@example.com"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
            />
            <button type="submit" disabled={sendingEmail} className="btn-secondary shrink-0 text-xs">
              <Mail className="w-3.5 h-3.5" />
              {sendingEmail ? 'Sending...' : 'Send'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
