import Groq from 'groq-sdk';
import { env, isGroqConfigured } from '../config/env.js';

const formatINR = (val) =>
  `INR ${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const buildFallbackSummary = (audit) => {
  const m = audit.metrics;
  const lines = [
    `EXECUTIVE ACCOUNTING AUDIT & SETTLEMENT SUMMARY`,
    `Overall Status: ${audit.overallStatus}`,
    `- Total Gross Delivered Value: ${formatINR(m.totalGrossDelivered)}`,
    `- Total Platform Deductions: ${formatINR(m.totalDeductions)}`,
    `- Net Remittance Payable to Vendor: ${formatINR(m.totalNetPayable)}`,
    `- Payment Segmentation: COD Net = ${formatINR(m.codTotalNet)} (${m.codCount} orders) | E-Payment Net = ${formatINR(m.epaymentTotalNet)} (${m.epaymentCount} orders)`,
    `- Settlement Threshold (${formatINR(audit.config.minPayoutThreshold)}): ${m.isThresholdMet ? 'MET' : 'NOT MET (Payout Held)'}`,
    `- Fulfillment Pipeline: ${m.deliveredCount} delivered retained | ${m.discardedCount} non-delivered/refunded discarded`,
  ];

  if (audit.discrepancies.length > 0) {
    lines.push('', 'FLAGGED EXCEPTIONS REQUIRING REVIEW:');
    audit.discrepancies.forEach((d, idx) => {
      const itemTag = d.itemId ? ` [Item ${d.itemId}]` : '';
      const invTag = d.invoiceNumber ? ` [${d.invoiceNumber}]` : '';
      lines.push(`  ${idx + 1}. ${d.discrepancyType}${invTag}${itemTag}: ${d.description}`);
    });
    lines.push(
      '',
      'RECOMMENDATION: Hold payment release on flagged invoices and confirm with warehouse (GRN) and vendor (pricing/quantity) before authorization.'
    );
  } else if (!m.isThresholdMet) {
    lines.push(
      '',
      'RECOMMENDATION: All delivered orders matched cleanly, but total net payable is below the minimum payout threshold. Roll over to the next settlement cycle.'
    );
  } else {
    lines.push(
      '',
      `RECOMMENDATION: All PO, GRN, and invoice items matched within ${audit.config.tolerance} tolerance. Safe for Accounts Manager payout authorization.`
    );
  }

  return lines.join('\n');
};

export const generateExecutiveSummary = async (audit) => {
  if (!isGroqConfigured()) {
    return {
      summaryText: buildFallbackSummary(audit),
      summarySource: 'DETERMINISTIC_FALLBACK',
      summaryModel: null,
    };
  }

  const client = new Groq({ apiKey: env.groqApiKey, timeout: 10000 });
  const candidateModels = [...new Set([env.groqModel, 'llama-3.1-8b-instant', 'llama-3.3-70b-versatile'])];
  const m = audit.metrics;

  const prompt = [
    'You are an expert B2B Accounting AI Assistant. Write a concise, accurate executive briefing for an Accounts Manager.',
    `Overall Status: ${audit.overallStatus}`,
    `Total Gross Delivered: ${formatINR(m.totalGrossDelivered)}`,
    `Total Platform Deductions: ${formatINR(m.totalDeductions)}`,
    `Net Remittance Payable: ${formatINR(m.totalNetPayable)}`,
    `COD Net: ${formatINR(m.codTotalNet)} (${m.codCount} orders) | E-Payment Net: ${formatINR(m.epaymentTotalNet)} (${m.epaymentCount} orders)`,
    `Delivered: ${m.deliveredCount} | Discarded: ${m.discardedCount}`,
    `Threshold (${formatINR(audit.config.minPayoutThreshold)}): ${m.isThresholdMet ? 'MET' : 'NOT MET'}`,
    `Discrepancies (${audit.discrepancies.length}): ${JSON.stringify(audit.discrepancies.slice(0, 20))}`,
    'Include: (1) Key settlement summary, (2) COD vs E-Payment insight, (3) Actionable next steps.',
  ].join('\n');

  for (const model of candidateModels) {
    try {
      const completion = await client.chat.completions.create({
        model,
        temperature: 0.2,
        max_tokens: 450,
        messages: [
          { role: 'system', content: 'You are a concise, precise B2B Accounting Audit Assistant.' },
          { role: 'user', content: prompt },
        ],
      });
      const text = completion?.choices?.[0]?.message?.content?.trim();
      if (text) {
        return { summaryText: text, summarySource: 'GROQ_AI', summaryModel: model };
      }
    } catch (err) {
      console.warn(`[GROQ] Model '${model}' unavailable: ${err?.message || 'unknown error'}`);
    }
  }

  return {
    summaryText: buildFallbackSummary(audit),
    summarySource: 'DETERMINISTIC_FALLBACK',
    summaryModel: null,
  };
};
