import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { generateHumanId } from '../../utils/otp';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import { emitToOrg } from '../../sockets/socketServer';

const router = Router();

const requestBorrowSchema = z.object({
  lenderOrgId: z.string().uuid(),
  partTitle: z.string().trim().min(3).max(180),
  partNumber: z.string().trim().max(64).optional().nullable(),
  quantity: z.number().int().min(1).default(1),
  upiHoldAmount: z.number().min(0).default(0),
  borrowerNote: z.string().max(1000).default(''),
});

const approveBorrowSchema = z.object({
  upiReference: z.string().trim().min(1),
});

const returnBorrowSchema = z.object({
  replacementPartNumber: z.string().trim().max(64).optional().nullable(),
  lenderNote: z.string().max(1000).default(''),
});

router.post(
  '/request',
  requireAuth,
  requireRole('factory'),
  requireVerifiedEntity,
  validateBody(requestBorrowSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { lenderOrgId, partTitle, partNumber, quantity, upiHoldAmount, borrowerNote } = req.body;

      const { data: borrowerOrg } = await supabaseAdmin
        .from('organisations')
        .select('id, name')
        .eq('id', req.user!.organisationId)
        .single();
      if (!borrowerOrg) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'Borrower organisation not found');

      const { data: lenderOrg } = await supabaseAdmin
        .from('organisations')
        .select('id, name, contact_phone')
        .eq('id', lenderOrgId)
        .single();
      if (!lenderOrg) throw new AppError(404, 'LENDER_NOT_FOUND', 'Lender organisation not found');

      const dueAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

      // Create UPI hold (mock authorization)
      const upiReference = `upi_hold_${Date.now().toString(36)}`;
      const { data: upiHold, error: upiErr } = await supabaseAdmin
        .from('upi_holds')
        .insert({
          upi_reference: upiReference,
          amount: upiHoldAmount,
          status: 'held',
          metadata: { borrowerOrgId: req.user!.organisationId, lenderOrgId, partTitle },
        })
        .select('id')
        .single();
      if (upiErr || !upiHold) throw new AppError(400, 'UPI_HOLD_FAILED', upiErr?.message || 'UPI hold failed');

      const { data: loan, error } = await supabaseAdmin
        .from('borrow_loans')
        .insert({
          loan_number: generateHumanId('BOR'),
          borrower_org_id: borrowerOrg.id,
          lender_org_id: lenderOrg.id,
          part_title: partTitle,
          part_number: partNumber?.toUpperCase() ?? null,
          quantity,
          upi_hold_amount: upiHoldAmount,
          upi_hold_id: upiHold.id,
          upi_hold_status: 'held',
          due_at: dueAt,
          borrower_note: borrowerNote,
          status: 'requested',
        })
        .select('*')
        .single();

      if (error || !loan) throw new AppError(400, 'BORROW_REQUEST_FAILED', error?.message || 'Failed to create borrow request');

      await supabaseAdmin.from('notifications').insert({
        user_id: req.user!.userId,
        type: 'borrow_requested',
        title: 'Borrow Request Sent',
        message: `You requested to borrow ${partTitle} x${quantity} from ${lenderOrg.name}. IOU ${loan.loan_number} created.`,
        reference_type: 'borrow_loan',
        reference_id: loan.id,
      });

      emitToOrg(lenderOrg.id, 'borrow_loan:requested', {
        loanId: loan.id,
        loanNumber: loan.loan_number,
        partTitle,
        quantity,
        upiHoldAmount,
        borrowerOrg: { id: borrowerOrg.id, name: borrowerOrg.name },
      });

      sendSuccess(
        res,
        { loan, upiHold },
        `Borrow request sent to ${lenderOrg.name}. IOU created — replacement due in 48 hours.`,
        201
      );
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/approve',
  requireAuth,
  requireRole('factory'),
  requireVerifiedEntity,
  validateBody(approveBorrowSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { upiReference } = req.body;

      const { data: loan } = await supabaseAdmin
        .from('borrow_loans')
        .select('*')
        .eq('id', req.params.id)
        .eq('lender_org_id', req.user!.organisationId)
        .single();
      if (!loan) throw new AppError(404, 'LOAN_NOT_FOUND', 'Borrow loan not found or not yours to approve');
      if (loan.status !== 'requested') {
        throw new AppError(422, 'LOAN_NOT_REQUESTED', 'Loan is not in requested state');
      }

      const { data: updated } = await supabaseAdmin
        .from('borrow_loans')
        .update({ status: 'active', lender_note: `UPI ref: ${upiReference}` })
        .eq('id', loan.id)
        .select('*')
        .single();

      await supabaseAdmin
        .from('upi_holds')
        .update({ upi_reference: upiReference, status: 'held' })
        .eq('borrow_loan_id', loan.id);

      emitToOrg(loan.borrower_org_id, 'borrow_loan:approved', {
        loanId: loan.id,
        loanNumber: loan.loan_number,
        status: 'active',
      });

      sendSuccess(res, { loan: updated }, 'Borrow request approved. Part lent — IOU active for 48 hours.');
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/return',
  requireAuth,
  requireRole('factory'),
  requireVerifiedEntity,
  validateBody(returnBorrowSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { replacementPartNumber, lenderNote } = req.body;

      const { data: loan } = await supabaseAdmin
        .from('borrow_loans')
        .select('*, upi_holds(*)')
        .eq('id', req.params.id)
        .eq('borrower_org_id', req.user!.organisationId)
        .single();
      if (!loan) throw new AppError(404, 'LOAN_NOT_FOUND', 'Borrow loan not found or not yours to return');
      if (!['active', 'overdue'].includes(loan.status)) {
        throw new AppError(422, 'LOAN_NOT_ACTIVE', 'Loan is not active or overdue');
      }

      const { data: updated } = await supabaseAdmin
        .from('borrow_loans')
        .update({
          status: 'returned',
          replaced_at: new Date().toISOString(),
          lender_note: lenderNote,
        })
        .eq('id', loan.id)
        .select('*')
        .single();

      // Release UPI hold (refund)
      await supabaseAdmin
        .from('upi_holds')
        .update({ status: 'released', released_at: new Date().toISOString() })
        .eq('borrow_loan_id', loan.id);

      emitToOrg(loan.lender_org_id, 'borrow_loan:returned', {
        loanId: loan.id,
        loanNumber: loan.loan_number,
        status: 'returned',
        replacementPartNumber,
      });

      sendSuccess(res, { loan: updated }, 'Replacement part returned. UPI hold released.');
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/my',
  requireAuth,
  requireRole('factory'),
  requireVerifiedEntity,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      let query = supabaseAdmin
        .from('borrow_loans')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (req.user!.role === 'factory') {
        query = query.or(`borrower_org_id.eq.${req.user!.organisationId},lender_org_id.eq.${req.user!.organisationId}`);
      }

      const { data, error } = await query;
      if (error) throw new AppError(400, 'FETCH_FAILED', error.message);

      // Enrich with org names
      const orgIds = new Set<string>();
      (data || []).forEach((l) => {
        orgIds.add(l.borrower_org_id);
        orgIds.add(l.lender_org_id);
      });
      const { data: orgs } = await supabaseAdmin
        .from('organisations')
        .select('id, name')
        .in('id', Array.from(orgIds));
      const orgMap = new Map((orgs || []).map((o) => [o.id, o.name]));
      const enriched = (data || []).map((l) => ({
        ...l,
        borrowerOrgName: orgMap.get(l.borrower_org_id),
        lenderOrgName: orgMap.get(l.lender_org_id),
      }));

      sendSuccess(res, enriched);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
