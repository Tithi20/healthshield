// Import underwriting types from the shared model (created in Milestone 4)
import { UnderwritingResult } from './underwriting.model';

// ── Dashboard ─────────────────────────────────────────────────────────────────

export interface MmDashboardStats {
  totalEscalated: number;
  pendingFinal: number;
  finalApprovals: number;
  finalRejections: number;
}

export interface MmPendingPreview {
  id: string;
  application_number: string;
  status: string;
  reviewed_at: string | null;
  risk_score: number | null;
  risk_level: 'low' | 'medium' | 'high' | null;
  escalation_reason: string | null;
  full_name: string;
  coverage_amount: number | null;
}

export interface MmDashboardResponse {
  stats: MmDashboardStats;
  recentPending: MmPendingPreview[];
}

// ── Queue ─────────────────────────────────────────────────────────────────────

export interface MmQueueItem {
  id: string;
  application_number: string;
  status: string;
  reviewed_at: string | null;
  risk_score: number | null;
  risk_level: 'low' | 'medium' | 'high' | null;
  escalation_reason: string | null;
  full_name: string;
  email: string;
  coverage_amount: number | null;
  reviewed_by_name: string | null;
}

export interface MmQueueResponse {
  applications: MmQueueItem[];
}

// ── Review ────────────────────────────────────────────────────────────────────

export interface MmApplicationHeader {
  id: string;
  applicationNumber: string;
  status: string;
  submittedAt: string | null;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
}

export interface MmPmDecisionSummary {
  reviewedByName: string;
  decision: string;
  escalationReason: string | null;
  remarks: string | null;
  decidedAt: string | null;
}

export interface MmReviewSections {
  basicDetails: Record<string, any>;
  occupationDetails: Record<string, any>;
  healthInformation: Record<string, any>;
  insuranceCoverage: Record<string, any>;
  nomineeDetails: Record<string, any>;
}

/**
 * MmAiAnalysis — the new 3-section structure returned by generateMmAnalysis().
 *
 * This REPLACES the old 4-section PM-style shape (riskScore, riskFactors,
 * escalationTriggers, scoreBreakdown). The MM analysis is shorter and more
 * decisive because the MM is making a final call, not an exploratory review.
 *
 * finalRecommendation always starts with "APPROVE" or "REJECT" in capitals.
 */
export interface MmAiAnalysis {
  snapshot: string; // max 4 sentences, pure facts about the applicant
  keyFlags: string[]; // 3–5 one-sentence bullets, most critical first
  finalRecommendation: string; // max 5 sentences, starts with APPROVE or REJECT
  llmProvider: string; // 'gemini-2.5-flash' | 'llama-3.3-70b' | 'unavailable'
}

export interface MmReviewResponse {
  application: MmApplicationHeader;
  pmDecisionSummary: MmPmDecisionSummary | null;
  sections: MmReviewSections;
  underwriting: UnderwritingResult; // rule violations panel
  aiAnalysis: MmAiAnalysis; // 3-section MM analysis
}

// ── Decision ──────────────────────────────────────────────────────────────────

export type MmDecisionType = 'approved' | 'rejected';

export interface MmDecisionRequest {
  decision: MmDecisionType;
  reason?: string; // required when decision === 'rejected'
  remarks?: string;
}

export interface MmDecisionResult {
  applicationId: string;
  applicationNumber: string;
  newStatus: string;
  decision: MmDecisionType;
}

// ── Decision History ──────────────────────────────────────────────────────────

export interface MmDecisionHistoryItem {
  id: string;
  decision: MmDecisionType;
  reason: string | null;
  remarks: string | null;
  risk_score: number | null;
  risk_level: string | null;
  created_at: string;
  application_number: string;
  full_name: string;
  coverage_amount: number | null;
  pm_decision: string | null;
  pm_escalation_reason: string | null;
  pm_remarks: string | null;
  pm_decided_at: string | null;
  pm_name: string | null;
}

export interface MmDecisionHistoryResponse {
  decisions: MmDecisionHistoryItem[];
}

export interface MmFaqItem {
  question: string;
  answer:   string[];   // array of bullet-point strings
}
 
export interface MmFaqResponse {
  faq: MmFaqItem[];
}
 
