/**
 * underwriting.model.ts
 *
 * Shared frontend types for the underwriting rules engine result.
 * These mirror the backend UnderwritingService types exactly.
 *
 * Used by:
 *   - pm.model.ts  (PmReviewResponse.underwriting)
 *   - mm.model.ts  (MmReviewResponse.underwriting)
 *   - underwriting-panel component (@Input)
 */

export type ViolationLevel = 'HARD_REJECT' | 'ESCALATE' | 'FLAG';

export interface RuleViolation {
  ruleId: string; // e.g. 'AGE_001', 'HLT_003'
  level: ViolationLevel;
  category: string; // 'Age' | 'Income' | 'Coverage' | 'Health' | 'Policy Term' | 'Nominee' | 'Data Integrity'
  message: string; // human-readable explanation
  value?: string | number; // what the applicant submitted
  threshold?: string; // what the rule requires
}

export interface UnderwritingResult {
  // ── Decision flags ─────────────────────────────────────────────────────────
  pmCanApprove: boolean; // true only when zero HARD_REJECT + zero ESCALATE
  mustEscalate: boolean; // true when ESCALATE violations exist and no HARD_REJECT
  mustReject: boolean; // true when any HARD_REJECT exists

  autoRejectReason: string | null; // short summary when mustReject is true

  // ── Full sorted violation list ─────────────────────────────────────────────
  violations: RuleViolation[]; // sorted: HARD_REJECT → ESCALATE → FLAG

  // ── Summary counts ─────────────────────────────────────────────────────────
  hardRejectCount: number;
  escalateCount: number;
  flagCount: number;
}
