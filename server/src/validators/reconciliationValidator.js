import { z } from 'zod';

const configFields = {
  tolerance: z.coerce.number().min(0).max(1000).default(0.01),
  minPayoutThreshold: z.coerce.number().min(0).max(10000000).default(1000),
};

export const demoRunSchema = z.object({
  runName: z.string().trim().min(2).max(140).optional(),
  ...configFields,
});

export const manualOrderSchema = z.object({
  runName: z.string().trim().min(2).max(140).default('Manual Reconciliation Entry'),
  ...configFields,
  orders: z
    .array(
      z.object({
        order_id: z.string().trim().min(1).max(80),
        invoice_number: z.string().trim().min(1).max(80),
        po_number: z.string().trim().min(1).max(80),
        customer_name: z.string().trim().max(120).default('B2B Customer'),
        platform_name: z.string().trim().max(60).default('Moglix'),
        order_status: z.enum(['DELIVERED', 'NON_DELIVERED', 'REFUNDED', 'CANCELLED', 'IN_TRANSIT']),
        payment_method: z.enum(['COD', 'EPAYMENT']),
        gross_amount: z.coerce.number().min(0).max(100000000),
        item_id: z.string().trim().max(80).default('ITEM-01'),
        item_description: z.string().trim().max(160).default('B2B Item'),
        po_qty: z.coerce.number().min(0).max(1000000).optional(),
        grn_qty: z.coerce.number().min(0).max(1000000).optional(),
        inv_qty: z.coerce.number().min(0).max(1000000).optional(),
        po_unit_price: z.coerce.number().min(0).max(100000000).optional(),
        inv_unit_price: z.coerce.number().min(0).max(100000000).optional(),
        missing_grn: z.boolean().optional(),
        missing_po: z.boolean().optional(),
      })
    )
    .min(1, 'At least one order is required.')
    .max(500, 'Maximum 500 orders per manual request.'),
});

export const updateRunSchema = z.object({
  runName: z.string().trim().min(2).max(140).optional(),
  reviewState: z.enum(['OPEN', 'APPROVED', 'ON_HOLD', 'RESOLVED']).optional(),
  reviewNotes: z.string().trim().max(2000).optional(),
});

export const emailSchema = z.object({
  recipientEmail: z.string().trim().email('Please provide a valid email address.'),
});

export const uploadOptionsSchema = z.object({
  runName: z.string().trim().min(2).max(140).optional(),
  ...configFields,
});

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(['MATCHED', 'REQUIRES_REVIEW', 'HELD_BELOW_THRESHOLD']).optional(),
  reviewState: z.enum(['OPEN', 'APPROVED', 'ON_HOLD', 'RESOLVED']).optional(),
  search: z.string().trim().max(100).optional(),
});
