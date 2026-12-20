const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 25000);

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
      const msg = typeof data === 'object' && data?.error ? data.error : `Request failed (${res.status})`;
      throw new ApiError(msg, res.status, data?.details || null);
    }

    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ApiError('Request timed out. The server may be waking up — please retry.', 408);
    }
    if (err instanceof ApiError) throw err;
    throw new ApiError('Unable to reach backend API. Verify the server is running and connected.', 0);
  } finally {
    clearTimeout(timeout);
  }
}

export const api = {
  baseUrl: API_BASE,

  getHealth: () => request('/health'),

  getDashboardStats: () => request('/reconciliations/stats/dashboard'),

  getAuditLogs: () => request('/reconciliations/audit-logs'),

  listRuns: ({ page = 1, limit = 10, status = '', reviewState = '', search = '' } = {}) => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (status) params.set('status', status);
    if (reviewState) params.set('reviewState', reviewState);
    if (search) params.set('search', search);
    return request(`/reconciliations/runs?${params.toString()}`);
  },

  getRunById: (id) => request(`/reconciliations/runs/${encodeURIComponent(id)}`),

  runDemo: (payload, idempotencyKey) =>
    request('/reconciliations/runs/demo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(payload),
    }),

  runManual: (payload, idempotencyKey) =>
    request('/reconciliations/runs/manual', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(payload),
    }),

  uploadReport: (formData, idempotencyKey) =>
    request('/reconciliations/runs/upload', {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
      body: formData,
    }),

  updateRun: (id, updates) =>
    request(`/reconciliations/runs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    }),

  deleteRun: (id) =>
    request(`/reconciliations/runs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  emailRun: (id, recipientEmail) =>
    request(`/reconciliations/runs/${encodeURIComponent(id)}/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipientEmail }),
    }),

  getExportUrl: (id, format = 'csv') =>
    `${API_BASE}/reconciliations/runs/${encodeURIComponent(id)}/export?format=${encodeURIComponent(format)}`,
};
