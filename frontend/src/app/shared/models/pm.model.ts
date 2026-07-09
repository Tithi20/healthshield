// Mirrors the backend UnderwritingService output exactly.

export type ViolationLevel = 'HARD_REJECT' | 'ESCALATE' | 'FLAG';

export interface RuleViolation {
  ruleId: string;
  level: ViolationLevel;
  category: string;
  message: string;
  value?: string | number;
  threshold?: string;
}

export interface UnderwritingResult {
  pmCanApprove: boolean;
  mustEscalate: boolean;
  mustReject: boolean;
  autoRejectReason: string | null;
  violations: RuleViolation[];
  hardRejectCount: number;
  escalateCount: number;
  flagCount: number;
}

// ── Dashboard ────────────────────────────────────────────────────────────────

export interface PmDashboardStats {
  pending: number;
  approvedThisMonth: number;
  rejectedThisMonth: number;
  escalated: number;
}

export interface PmPendingPreview {
  id: string;
  application_number: string;
  submitted_at: string | null;
  risk_score: number | null;
  risk_level: 'low' | 'medium' | 'high' | null;
  full_name: string;
  coverage_amount: number | null;
}

export interface PmDashboardResponse {
  stats: PmDashboardStats;
  recentPending: PmPendingPreview[];
}

// ── Queue ────────────────────────────────────────────────────────────────────

export interface PmQueueItem {
  id: string;
  application_number: string;
  status: string;
  submitted_at: string | null;
  risk_score: number | null;
  risk_level: 'low' | 'medium' | 'high' | null;
  full_name: string;
  email: string;
  coverage_amount: number | null;
}

export interface PmQueueResponse {
  applications: PmQueueItem[];
}

// ── Review ───────────────────────────────────────────────────────────────────

export interface PmApplicationHeader {
  id: string;
  applicationNumber: string;
  status: string;
  submittedAt: string | null;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
}

export interface PmReviewSections {
  basicDetails: Record<string, any>;
  occupationDetails: Record<string, any>;
  healthInformation: Record<string, any>;
  insuranceCoverage: Record<string, any>;
  nomineeDetails: Record<string, any>;
}

export interface PmRiskFactor {
  text: string;
  type: 'ok' | 'warn' | 'bad';
}

export interface PmEscalationTrigger {
  reason: string;
  explanation: string;
}

export interface PmScoreContributor {
  contributor: string;
  points: number;
  sign: '+' | '-';
}

export interface PmAiAnalysis {
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'unknown';
  summary: string;
  riskFactors: PmRiskFactor[];
  escalationTriggers: PmEscalationTrigger[];
  scoreBreakdown: PmScoreContributor[];
  recommendation: string;
  llmProvider: string;
}

export interface PmReviewResponse {
  application: PmApplicationHeader;
  sections: PmReviewSections;
  aiAnalysis: PmAiAnalysis;
  underwriting: UnderwritingResult;
}

// ── Decision ─────────────────────────────────────────────────────────────────

export type PmDecisionType = 'approved' | 'rejected' | 'escalated';

export interface PmDecisionRequest {
  decision: PmDecisionType;
  reason?: string; // required when decision === 'rejected'
  escalationReason?: string; // required when decision === 'escalated'
  remarks?: string;
}

export interface PmDecisionResult {
  applicationId: string;
  applicationNumber: string;
  newStatus: string;
  decision: PmDecisionType;
}

// ── Decision History ─────────────────────────────────────────────────────────

export interface PmDecisionHistoryItem {
  id: string;
  decision: PmDecisionType;
  reason: string | null;
  escalation_reason: string | null;
  remarks: string | null;
  risk_score: number | null;
  risk_level: string | null;
  created_at: string;
  application_number: string;
  full_name: string;
  coverage_amount: number | null;
}

export interface PmDecisionHistoryResponse {
  decisions: PmDecisionHistoryItem[];
}

// ── Escalation reasons (shared constant for dropdown) ───────────────────────

export const ESCALATION_REASONS: string[] = [
  'High risk score',
  'Coverage amount exceeds approval limit',
  'Complex medical history',
  'Income or financial verification required',
  'Policy exception required',
  'Fraud or identity concern',
  'Incomplete or conflicting information',
  'Complex case',
  'Other',
];

export interface PmFaqItem {
  question: string;
  answer: string[];
}

export interface PmFaqResponse {
  faq: PmFaqItem[];
}
