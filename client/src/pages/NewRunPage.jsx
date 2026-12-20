import { useState } from 'react';
import { UploadCloud, PlayCircle, Plus, Trash2, Download, FileSpreadsheet } from 'lucide-react';
import { api } from '../services/api.js';
import { createIdempotencyKey } from '../utils/format.js';

const EMPTY_ORDER = () => ({
  order_id: `MOG-ORD-${Math.floor(1000 + Math.random() * 9000)}`,
  invoice_number: `INV-2026-${Math.floor(100 + Math.random() * 900)}`,
  po_number: `PO-${Math.floor(1000 + Math.random() * 9000)}`,
  customer_name: 'Industrial Corp',
  order_status: 'DELIVERED',
  payment_method: 'EPAYMENT',
  gross_amount: 5000,
  item_id: 'ITEM-01',
  item_description: 'Safety Equipment',
  po_qty: 10,
  grn_qty: 10,
  inv_qty: 10,
  po_unit_price: 500,
  inv_unit_price: 500,
  missing_grn: false,
});

export function NewRunPage({ onOpenRun, notify }) {
  const [tab, setTab] = useState('upload');
  const [runName, setRunName] = useState('');
  const [threshold, setThreshold] = useState(1000);
  const [tolerance, setTolerance] = useState(0.01);
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [orders, setOrders] = useState([EMPTY_ORDER()]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const handleFileChange = (file) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.json')) {
      setFormError('Please select a .csv or .json file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError('File exceeds the 2 MB upload limit.');
      return;
    }
    setFormError('');
    setSelectedFile(file);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setFormError('Please choose a CSV or JSON report file first.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (runName.trim()) formData.append('runName', runName.trim());
      formData.append('minPayoutThreshold', String(threshold));
      formData.append('tolerance', String(tolerance));

      const { run } = await api.uploadReport(formData, createIdempotencyKey());
      notify('success', `Reconciled '${selectedFile.name}' — Status: ${run.overallStatus}`);
      onOpenRun(run._id);
    } catch (err) {
      setFormError(err.message);
      notify('error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSubmit = async () => {
    setSubmitting(true);
    setFormError('');
    try {
      const { run } = await api.runDemo(
        {
          ...(runName.trim() ? { runName: runName.trim() } : {}),
          minPayoutThreshold: Number(threshold),
          tolerance: Number(tolerance),
        },
        createIdempotencyKey()
      );
      notify('success', `Benchmark audit complete — Status: ${run.overallStatus}`);
      onOpenRun(run._id);
    } catch (err) {
      setFormError(err.message);
      notify('error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const updateOrder = (idx, field, value) => {
    setOrders((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, [field]: value };
        if (field === 'inv_qty' || field === 'inv_unit_price') {
          const qty = Number(next.inv_qty) || 0;
          const price = Number(next.inv_unit_price) || 0;
          next.gross_amount = Math.round(qty * price * 100) / 100;
        }
        return next;
      })
    );
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError('');
    try {
      const payload = {
        runName: runName.trim() || 'Manual B2B Order Audit',
        minPayoutThreshold: Number(threshold),
        tolerance: Number(tolerance),
        orders: orders.map((o) => ({
          ...o,
          gross_amount: Number(o.gross_amount),
          po_qty: Number(o.po_qty),
          grn_qty: o.missing_grn ? undefined : Number(o.grn_qty),
          inv_qty: Number(o.inv_qty),
          po_unit_price: Number(o.po_unit_price),
          inv_unit_price: Number(o.inv_unit_price),
          missing_grn: Boolean(o.missing_grn),
        })),
      };
      const { run } = await api.runManual(payload, createIdempotencyKey());
      notify('success', `Manual audit saved — Status: ${run.overallStatus}`);
      onOpenRun(run._id);
    } catch (err) {
      setFormError(err.message);
      notify('error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Run New Reconciliation</h1>
        <p className="text-sm text-slate-600 mt-1">
          Upload a monthly CSV/JSON report, enter orders manually, or launch the built-in Moglix 7-order benchmark.
        </p>
      </div>

      {/* Shared Policy Settings */}
      <div className="card p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Run Name (optional)</label>
          <input
            className="input"
            placeholder="e.g., October 2026 Moglix Audit"
            value={runName}
            onChange={(e) => setRunName(e.target.value)}
            maxLength={140}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Min Payout Threshold (₹)</label>
          <input
            type="number"
            min="0"
            step="100"
            className="input"
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Price Tolerance (₹)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            className="input"
            value={tolerance}
            onChange={(e) => setTolerance(e.target.value)}
          />
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'upload', label: 'Upload CSV / JSON' },
          { id: 'manual', label: 'Manual Order Entry' },
          { id: 'demo', label: 'Built-in Demo Benchmark' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setTab(item.id);
              setFormError('');
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              tab === item.id ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {formError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{formError}</div>
      )}

      {/* Tab 1: Upload */}
      {tab === 'upload' && (
        <form onSubmit={handleUploadSubmit} className="card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Upload Sales Report</h2>
              <p className="text-xs text-slate-500">Supports .csv and .json files up to 2 MB (max 1,000 rows).</p>
            </div>
            <a
              href="/sample_sales_report.csv"
              download="sample_sales_report.csv"
              className="btn-secondary text-xs py-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download Sample CSV
            </a>
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFileChange(e.dataTransfer.files?.[0]);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 cursor-pointer transition text-center ${
              dragActive ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-slate-50 hover:border-indigo-400'
            }`}
          >
            <input
              type="file"
              accept=".csv,.json"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
            {selectedFile ? (
              <>
                <FileSpreadsheet className="w-10 h-10 text-emerald-600 mb-2" />
                <p className="text-sm font-semibold text-slate-900">{selectedFile.name}</p>
                <p className="text-xs text-slate-500 mt-1">{(selectedFile.size / 1024).toFixed(1)} KB — Click to change file</p>
              </>
            ) : (
              <>
                <UploadCloud className="w-10 h-10 text-indigo-500 mb-2" />
                <p className="text-sm font-medium text-slate-800">Drag & drop your CSV or JSON file here</p>
                <p className="text-xs text-slate-500 mt-1">or click to browse from your computer</p>
              </>
            )}
          </label>

          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={submitting || !selectedFile}>
              <PlayCircle className="w-4 h-4" />
              {submitting ? 'Reconciling...' : 'Upload & Reconcile'}
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Manual Entry */}
      {tab === 'manual' && (
        <form onSubmit={handleManualSubmit} className="space-y-4">
          {orders.map((order, idx) => (
            <div key={idx} className="card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">Order #{idx + 1}</h3>
                {orders.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setOrders((prev) => prev.filter((_, i) => i !== idx))}
                    className="btn-danger py-1 text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs text-slate-600">Order ID</label>
                  <input className="input mt-1" value={order.order_id} onChange={(e) => updateOrder(idx, 'order_id', e.target.value)} required />
                </div>
                <div>
                  <label className="text-xs text-slate-600">Invoice #</label>
                  <input className="input mt-1" value={order.invoice_number} onChange={(e) => updateOrder(idx, 'invoice_number', e.target.value)} required />
                </div>
                <div>
                  <label className="text-xs text-slate-600">PO #</label>
                  <input className="input mt-1" value={order.po_number} onChange={(e) => updateOrder(idx, 'po_number', e.target.value)} required />
                </div>
                <div>
                  <label className="text-xs text-slate-600">Customer</label>
                  <input className="input mt-1" value={order.customer_name} onChange={(e) => updateOrder(idx, 'customer_name', e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-slate-600">Order Status</label>
                  <select className="input mt-1" value={order.order_status} onChange={(e) => updateOrder(idx, 'order_status', e.target.value)}>
                    <option value="DELIVERED">DELIVERED</option>
                    <option value="REFUNDED">REFUNDED</option>
                    <option value="NON_DELIVERED">NON_DELIVERED</option>
                    <option value="CANCELLED">CANCELLED</option>
                    <option value="IN_TRANSIT">IN_TRANSIT</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-600">Payment Method</label>
                  <select className="input mt-1" value={order.payment_method} onChange={(e) => updateOrder(idx, 'payment_method', e.target.value)}>
                    <option value="EPAYMENT">EPAYMENT</option>
                    <option value="COD">COD</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-600">PO Qty / GRN Qty / Inv Qty</label>
                  <div className="grid grid-cols-3 gap-1 mt-1">
                    <input type="number" min="0" className="input px-2" value={order.po_qty} onChange={(e) => updateOrder(idx, 'po_qty', e.target.value)} title="PO Qty" />
                    <input type="number" min="0" className="input px-2" disabled={order.missing_grn} value={order.grn_qty} onChange={(e) => updateOrder(idx, 'grn_qty', e.target.value)} title="GRN Qty" />
                    <input type="number" min="0" className="input px-2" value={order.inv_qty} onChange={(e) => updateOrder(idx, 'inv_qty', e.target.value)} title="Invoice Qty" />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate-600">PO Price / Inv Price (₹)</label>
                  <div className="grid grid-cols-2 gap-1 mt-1">
                    <input type="number" min="0" step="0.01" className="input px-2" value={order.po_unit_price} onChange={(e) => updateOrder(idx, 'po_unit_price', e.target.value)} title="PO Price" />
                    <input type="number" min="0" step="0.01" className="input px-2" value={order.inv_unit_price} onChange={(e) => updateOrder(idx, 'inv_unit_price', e.target.value)} title="Invoice Price" />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={order.missing_grn}
                    onChange={(e) => updateOrder(idx, 'missing_grn', e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Simulate Missing Warehouse GRN
                </label>
                <span className="text-xs font-medium text-slate-600">
                  Invoice Gross: <strong className="text-slate-900">₹{Number(order.gross_amount || 0).toLocaleString('en-IN')}</strong>
                </span>
              </div>
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => setOrders((prev) => [...prev, EMPTY_ORDER()])} className="btn-secondary">
              <Plus className="w-4 h-4" />
              Add Another Order
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              <PlayCircle className="w-4 h-4" />
              {submitting ? 'Processing...' : `Run Audit (${orders.length} order${orders.length > 1 ? 's' : ''})`}
            </button>
          </div>
        </form>
      )}

      {/* Tab 3: Demo */}
      {tab === 'demo' && (
        <div className="card p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Moglix 7-Order Benchmark Dataset</h2>
          <p className="text-sm text-slate-600">
            Tests every core scenario from the original Python prototype in a single click:
          </p>
          <ul className="text-sm text-slate-700 space-y-1.5 list-disc pl-5">
            <li><strong>PO-9001 (COD, ₹5,000)</strong> &amp; <strong>PO-9002 (E-Payment, ₹8,000)</strong> — Clean matched orders</li>
            <li><strong>PO-9003 (E-Payment, ₹3,000)</strong> — Partial delivery (100 ordered, 60 received) &amp; overbilling</li>
            <li><strong>PO-9004 (COD, ₹6,750)</strong> — Unit price mismatch (PO ₹1,200 vs Invoice ₹1,350)</li>
            <li><strong>PO-9005 (E-Payment, ₹4,500)</strong> — Missing warehouse GRN confirmation</li>
            <li><strong>PO-9006 (E-Payment, ₹2,200)</strong> — Refunded order excluded from payout calculations</li>
            <li><strong>PO-9007 (E-Payment, ₹100)</strong> — Low-value order verifying deduction &amp; threshold handling</li>
          </ul>
          <div className="pt-2 flex justify-end">
            <button onClick={handleDemoSubmit} className="btn-primary" disabled={submitting}>
              <PlayCircle className="w-4 h-4" />
              {submitting ? 'Running Benchmark...' : 'Launch Benchmark Reconciliation'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
