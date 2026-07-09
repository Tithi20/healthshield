import { Injectable } from '@nestjs/common';

// ─────────────────────────────────────────────────────────────────────────────
// Types exported so pm.model.ts and mm.model.ts can import them
// ─────────────────────────────────────────────────────────────────────────────

export type ViolationLevel = 'HARD_REJECT' | 'ESCALATE' | 'FLAG';

export interface RuleViolation {
  ruleId: string; // e.g. 'AGE_001'
  level: ViolationLevel;
  category: string; // 'Age' | 'Income' | 'Coverage' | 'Health' | 'Policy Term' | 'Nominee' | 'Data Integrity'
  message: string; // human-readable, shown in UI panel
  value?: string | number; // what the applicant submitted
  threshold?: string; // what the rule requires
}

export interface UnderwritingResult {
  // Decision flags
  pmCanApprove: boolean; // true only when zero HARD_REJECT + zero ESCALATE
  mustEscalate: boolean; // true when ESCALATE violations exist and no HARD_REJECT
  mustReject: boolean; // true when any HARD_REJECT exists

  autoRejectReason: string | null; // short summary when mustReject is true

  // Full sorted violation list  (HARD_REJECT → ESCALATE → FLAG)
  violations: RuleViolation[];

  // Counts
  hardRejectCount: number;
  escalateCount: number;
  flagCount: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────────────────────

@Injectable()
export class UnderwritingService {
  /**
   * evaluate()
   *
   * Pass the merged spread of all 5 DB section rows:
   *   { ...basicDetails, ...occupationDetails, ...healthInformation,
   *     ...insuranceCoverage, ...nomineeDetails }
   *
   * Returns a fully populated UnderwritingResult.
   * 100% synchronous — no await, no DB, no network.
   */
  evaluate(fields: Record<string, any>): UnderwritingResult {
    const v: RuleViolation[] = [];

    const push = (
      ruleId: string,
      level: ViolationLevel,
      category: string,
      message: string,
      value?: string | number,
      threshold?: string,
    ) => v.push({ ruleId, level, category, message, value, threshold });

    // ── derived values ──────────────────────────────────────────────────────
    const age = this.calcAge(fields.date_of_birth);
    const income = this.n(fields.annual_income);
    const coverage = this.n(fields.coverage_amount);
    const policyTerm = this.n(fields.policy_term_years);
    const bmi = this.n(fields.bmi);
    const smoker = this.bool(fields.smoker);
    const alcoholic = this.bool(fields.alcoholic);
    const conditions = this.parseConditions(fields.pre_existing_conditions);
    const condCount = conditions.length;
    const nomineeName = String(fields.nominee_name ?? '').trim();
    const applicant = String(fields.full_name ?? '').trim();
    const share = this.n(fields.share_percentage);
    const employment = String(fields.employment_type ?? '')
      .toLowerCase()
      .trim();
    const dobRaw = String(fields.date_of_birth ?? '').trim();
    const pan = String(fields.pan_number ?? '').trim();
    const aadhaar = String(fields.aadhaar_number ?? '').replace(/\s/g, '');
    const email = String(fields.email ?? '').trim();

    // ══════════════════════════════════════════════════════════════════════════
    // CATEGORY 1 — AGE  (AGE_001 … AGE_005)
    // ══════════════════════════════════════════════════════════════════════════

    if (age !== null && age < 18)
      push(
        'AGE_001',
        'HARD_REJECT',
        'Age',
        `Applicant age ${age} is below the minimum entry age of 18.`,
        age,
        '≥ 18 years',
      );

    if (age !== null && age > 60)
      push(
        'AGE_002',
        'HARD_REJECT',
        'Age',
        `Applicant age ${age} exceeds the maximum entry age of 60.`,
        age,
        '≤ 60 years',
      );

    if (age !== null && age >= 56 && age <= 60)
      push(
        'AGE_003',
        'ESCALATE',
        'Age',
        `Applicant is ${age} years old (senior band 56–60). Requires Main Manager review.`,
        age,
        '< 56 for direct PM approval',
      );

    if (dobRaw) {
      const dob = new Date(dobRaw);
      if (!isNaN(dob.getTime()) && dob > new Date())
        push(
          'AGE_004',
          'HARD_REJECT',
          'Age',
          `Date of birth "${dobRaw}" is a future date — impossible.`,
          dobRaw,
        );
    }

    if (age !== null && policyTerm > 0 && age + policyTerm > 70)
      push(
        'AGE_005',
        'ESCALATE',
        'Age',
        `Age (${age}) + policy term (${policyTerm} yrs) = ${age + policyTerm}, exceeds the 70-year ceiling.`,
        `${age} + ${policyTerm} = ${age + policyTerm}`,
        '≤ 70',
      );

    // ══════════════════════════════════════════════════════════════════════════
    // CATEGORY 2 — INCOME  (INC_001 … INC_004)
    // ══════════════════════════════════════════════════════════════════════════

    if (income > 0 && income < 300000)
      push(
        'INC_001',
        'HARD_REJECT',
        'Income',
        `Annual income ₹${this.inr(income)} is below the minimum required ₹3,00,000.`,
        income,
        '≥ ₹3,00,000',
      );

    if (income === 0)
      push(
        'INC_002',
        'ESCALATE',
        'Income',
        'Annual income is not declared or is zero. Financial verification required.',
        0,
        '> 0',
      );

    if (employment === 'unemployed')
      push(
        'INC_003',
        'ESCALATE',
        'Income',
        'Applicant is declared unemployed. Income source must be verified.',
        'unemployed',
      );

    if (employment === 'retired' && age !== null && age > 55)
      push(
        'INC_004',
        'ESCALATE',
        'Income',
        `Retired applicant at age ${age}. Pension or investment income must be confirmed.`,
        'retired',
      );

    // ══════════════════════════════════════════════════════════════════════════
    // CATEGORY 3 — COVERAGE  (COV_001 … COV_004, COV_003B)
    // ══════════════════════════════════════════════════════════════════════════

    if (coverage > 1500000)
      push(
        'COV_001',
        'HARD_REJECT',
        'Coverage',
        `Coverage ₹${this.inr(coverage)} exceeds the maximum of ₹15,00,000.`,
        coverage,
        '≤ ₹15,00,000',
      );

    if (coverage > 0 && coverage < 100000)
      push(
        'COV_002',
        'HARD_REJECT',
        'Coverage',
        `Coverage ₹${this.inr(coverage)} is below the minimum of ₹1,00,000.`,
        coverage,
        '≥ ₹1,00,000',
      );

    if (income > 0 && coverage > income * 5)
      push(
        'COV_003',
        'HARD_REJECT',
        'Coverage',
        `Coverage ₹${this.inr(coverage)} exceeds 5× income (₹${this.inr(income * 5)}). Hard underwriting limit.`,
        `${(coverage / income).toFixed(1)}× income`,
        '≤ 5× income',
      );

    if (income > 0) {
      const ratio = coverage / income;
      if (ratio >= 3 && ratio <= 5)
        push(
          'COV_003B',
          'FLAG',
          'Coverage',
          `Coverage is ${ratio.toFixed(1)}× annual income — elevated but within limits. PM should note this.`,
          `${ratio.toFixed(1)}× income`,
          '< 3× for clean approval',
        );
    }

    if (coverage > 1000000)
      push(
        'COV_004',
        'ESCALATE',
        'Coverage',
        `Coverage ₹${this.inr(coverage)} exceeds ₹10,00,000. Main Manager sign-off required.`,
        coverage,
        '≤ ₹10,00,000 for PM approval',
      );

    // ══════════════════════════════════════════════════════════════════════════
    // CATEGORY 4 — HEALTH  (HLT_001 … HLT_006)
    // ══════════════════════════════════════════════════════════════════════════

    if (condCount >= 3)
      push(
        'HLT_001',
        'ESCALATE',
        'Health',
        `${condCount} pre-existing conditions (${conditions.join(', ')}). Complex medical history — MM review required.`,
        condCount,
        '< 3 for PM approval',
      );

    if (condCount === 2)
      push(
        'HLT_001B',
        'FLAG',
        'Health',
        `2 pre-existing conditions (${conditions.join(', ')}). PM should review carefully.`,
        condCount,
      );

    if (smoker && condCount >= 1)
      push(
        'HLT_002',
        'ESCALATE',
        'Health',
        `Smoker with ${condCount} condition(s). Compound health risk — MM review required.`,
        `smoker + ${condCount} condition(s)`,
      );

    if (smoker && age !== null && age > 50)
      push(
        'HLT_003',
        'HARD_REJECT',
        'Health',
        `Smoker aged ${age} (above 50). Ineligible for standard health insurance without specialist clearance.`,
        `smoker, age ${age}`,
        'Smokers must be ≤ 50',
      );

    const critical = [
      'cancer',
      'transplant',
      'hiv',
      'aids',
      'organ transplant',
    ];
    const critMatches = conditions.filter((c) =>
      critical.some((cc) => c.toLowerCase().includes(cc)),
    );
    if (critMatches.length > 0)
      push(
        'HLT_004',
        'HARD_REJECT',
        'Health',
        `Declared: ${critMatches.join(', ')}. Ineligible for standard health insurance.`,
        critMatches.join(', '),
      );

    if (bmi > 0 && bmi < 16)
      push(
        'HLT_005A',
        'ESCALATE',
        'Health',
        `BMI ${bmi} is severely underweight (< 16). Medical assessment required.`,
        bmi,
        '≥ 16',
      );

    if (bmi > 35)
      push(
        'HLT_005B',
        'ESCALATE',
        'Health',
        `BMI ${bmi} is severely obese (> 35). Medical assessment required.`,
        bmi,
        '≤ 35',
      );

    if (bmi > 30 && bmi <= 35)
      push(
        'HLT_005C',
        'FLAG',
        'Health',
        `BMI ${bmi} is in the obese range (30–35). Moderate risk factor.`,
        bmi,
        '≤ 30 for clean profile',
      );

    if (alcoholic)
      push(
        'HLT_006',
        'FLAG',
        'Health',
        'Applicant has declared alcohol use. Moderate risk factor — PM should note.',
        'alcoholic: yes',
      );

    // ══════════════════════════════════════════════════════════════════════════
    // CATEGORY 5 — POLICY TERM  (TRM_001 … TRM_003)
    // ══════════════════════════════════════════════════════════════════════════

    if (policyTerm > 30)
      push(
        'TRM_001',
        'HARD_REJECT',
        'Policy Term',
        `Policy term ${policyTerm} years exceeds the maximum of 30.`,
        policyTerm,
        '≤ 30 years',
      );

    if (policyTerm > 0 && policyTerm < 1)
      push(
        'TRM_002',
        'HARD_REJECT',
        'Policy Term',
        `Policy term ${policyTerm} years is below the minimum of 1.`,
        policyTerm,
        '≥ 1 year',
      );

    if (coverage > 500000 && policyTerm > 0 && policyTerm < 5)
      push(
        'TRM_003',
        'ESCALATE',
        'Policy Term',
        `Coverage ₹${this.inr(coverage)} with only ${policyTerm}-year term creates high short-term exposure. MM review required.`,
        `₹${this.inr(coverage)}, ${policyTerm} yr`,
        'Term ≥ 5 yrs when coverage > ₹5L',
      );

    // ══════════════════════════════════════════════════════════════════════════
    // CATEGORY 6 — NOMINEE  (NOM_001 … NOM_003)
    // ══════════════════════════════════════════════════════════════════════════

    if (!nomineeName)
      push(
        'NOM_001',
        'ESCALATE',
        'Nominee',
        'No nominee declared. A nominee is mandatory for policy issuance.',
        'none',
      );

    if (nomineeName && share > 0 && share !== 100)
      push(
        'NOM_002',
        'FLAG',
        'Nominee',
        `Nominee share is ${share}% — should total 100%. Please verify.`,
        `${share}%`,
        '100%',
      );

    if (nomineeName && applicant) {
      const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
      if (norm(nomineeName) === norm(applicant))
        push(
          'NOM_003',
          'FLAG',
          'Nominee',
          `Nominee name "${nomineeName}" is the same as the applicant. Nominee must be a different person.`,
          nomineeName,
        );
    }

    // ══════════════════════════════════════════════════════════════════════════
    // CATEGORY 7 — DATA INTEGRITY  (INT_001 … INT_003)
    // ══════════════════════════════════════════════════════════════════════════

    if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(pan))
      push(
        'INT_001',
        'FLAG',
        'Data Integrity',
        `PAN "${pan}" does not match the required format (AAAAA9999A).`,
        pan,
        'XXXXX9999X',
      );

    if (aadhaar && aadhaar.replace(/\D/g, '').length !== 12)
      push(
        'INT_002',
        'FLAG',
        'Data Integrity',
        `Aadhaar "${aadhaar}" is ${aadhaar.replace(/\D/g, '').length} digits — must be exactly 12.`,
        aadhaar,
        '12 digits',
      );

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      push(
        'INT_003',
        'FLAG',
        'Data Integrity',
        `Email "${email}" does not appear to be a valid address.`,
        email,
        'valid email',
      );

    // ══════════════════════════════════════════════════════════════════════════
    // Build result
    // ══════════════════════════════════════════════════════════════════════════

    const order: Record<ViolationLevel, number> = {
      HARD_REJECT: 0,
      ESCALATE: 1,
      FLAG: 2,
    };
    v.sort((a, b) => order[a.level] - order[b.level]);

    const hardRejectCount = v.filter((x) => x.level === 'HARD_REJECT').length;
    const escalateCount = v.filter((x) => x.level === 'ESCALATE').length;
    const flagCount = v.filter((x) => x.level === 'FLAG').length;

    const mustReject = hardRejectCount > 0;
    const mustEscalate = !mustReject && escalateCount > 0;
    const pmCanApprove = !mustReject && !mustEscalate;

    const autoRejectReason = mustReject
      ? v
          .filter((x) => x.level === 'HARD_REJECT')
          .map((x) => x.message)
          .slice(0, 2)
          .join(' | ')
      : null;

    return {
      pmCanApprove,
      mustEscalate,
      mustReject,
      autoRejectReason,
      violations: v,
      hardRejectCount,
      escalateCount,
      flagCount,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────────

  /** Parse DOB string → age in completed years, or null */
  private calcAge(dob: any): number | null {
    if (!dob) return null;
    const birth = new Date(dob);
    if (isNaN(birth.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  }

  /** Parse pre_existing_conditions string → string[] (empty when "None") */
  private parseConditions(raw: any): string[] {
    if (!raw) return [];
    const s = raw.toString().trim();
    if (!s || /^none$/i.test(s) || /^nil$/i.test(s)) return [];
    return s
      .split(/[,;|]+/)
      .map((x: string) => x.trim())
      .filter((x: string) => x && !/^none$/i.test(x));
  }

  /** Safely coerce any value to number; returns 0 on null/undefined/NaN */
  private n(v: any): number {
    if (v === null || v === undefined || v === '') return 0;
    const num = Number(v);
    return isNaN(num) ? 0 : num;
  }

  /** Coerce DB boolean (0/1/true/false/'1') → boolean */
  private bool(v: any): boolean {
    return v === 1 || v === true || v === '1' || v === 'yes' || v === 'Yes';
  }

  /** Format number as Indian Rupee string (e.g. 1500000 → "15,00,000") */
  private inr(n: number): string {
    return n.toLocaleString('en-IN');
  }
}
