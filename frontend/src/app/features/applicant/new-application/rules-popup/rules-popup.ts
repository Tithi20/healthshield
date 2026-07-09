import { Component, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface PolicyRule {
  number: number;
  id: string;
  text: string;
}

@Component({
  selector: 'app-rules-popup',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './rules-popup.html',
  styleUrl: './rules-popup.scss',
})
export class RulesPopup {
  @Output() close = new EventEmitter<void>();

  /**
   * All 26 underwriting rules — hardcoded so the popup loads instantly
   * with no API call and the text exactly matches the downloadable PDF.
   * If you update the PDF, update this array too (and vice versa).
   */
  readonly rules: PolicyRule[] = [
    // ── Age ─────────────────────────────────────────────────────────────────
    {
      number: 1,
      id: 'AGE-01',
      text: 'Minimum age to apply is 18 years. Applications from anyone under 18 will not be accepted.',
    },
    {
      number: 2,
      id: 'AGE-02',
      text: 'Maximum age for a new policy is 60 years. Applications from anyone above 60 are not accepted.',
    },
    {
      number: 3,
      id: 'AGE-03',
      text: 'Applicants between ages 56 and 60 are accepted but require senior management review before final approval.',
    },
    {
      number: 4,
      id: 'AGE-04',
      text: 'Your age plus the policy term you select cannot exceed 70 years. For example, a 58-year-old cannot select a 15-year term because 58 + 15 = 73, exceeding the limit.',
    },
    {
      number: 5,
      id: 'AGE-05',
      text: 'Your date of birth cannot be a future date. Applications with an impossible date of birth will be rejected.',
    },

    // ── Income ───────────────────────────────────────────────────────────────
    {
      number: 6,
      id: 'INC-01',
      text: 'Minimum annual income required is ₹3,00,000 (3 Lakhs). Applications below this income level are not eligible.',
    },
    {
      number: 7,
      id: 'INC-02',
      text: 'If your annual income is zero or not declared, additional financial verification will be required before any decision.',
    },
    {
      number: 8,
      id: 'INC-03',
      text: 'If you are declared unemployed, your application requires senior management review of your income source.',
    },
    {
      number: 9,
      id: 'INC-04',
      text: 'Retired applicants above age 55 must provide proof of pension or investment income above ₹3,00,000 per year.',
    },

    // ── Coverage ──────────────────────────────────────────────────────────────
    {
      number: 10,
      id: 'COV-01',
      text: 'Maximum health insurance coverage available is ₹15,00,000 (15 Lakhs). Applications above this amount will not be accepted.',
    },
    {
      number: 11,
      id: 'COV-02',
      text: 'Minimum health insurance coverage is ₹1,00,000 (1 Lakh). Applications below this amount will not be accepted.',
    },
    {
      number: 12,
      id: 'COV-03',
      text: 'Coverage cannot exceed 5 times your declared annual income. The overall cap of ₹15,00,000 also applies.',
    },
    {
      number: 13,
      id: 'COV-04',
      text: 'Coverage above ₹10,00,000 requires senior management sign-off and cannot be approved by the first-level reviewer.',
    },

    // ── Health ────────────────────────────────────────────────────────────────
    {
      number: 14,
      id: 'HLT-01',
      text: 'Applicants with 3 or more pre-existing medical conditions require senior management review before a final decision.',
    },
    {
      number: 15,
      id: 'HLT-02',
      text: 'Smokers with any pre-existing medical condition require senior management review due to the combined health risk.',
    },
    {
      number: 16,
      id: 'HLT-03',
      text: 'Smokers above age 50 are ineligible for standard health insurance without specialist pulmonary clearance.',
    },
    {
      number: 17,
      id: 'HLT-04',
      text: 'A history of cancer, organ transplant, or HIV/AIDS makes an application ineligible for standard health insurance under this scheme.',
    },
    {
      number: 18,
      id: 'HLT-05',
      text: 'A BMI below 16 (severe underweight) or above 35 (severe obesity) will require senior management review before a final decision.',
    },
    {
      number: 19,
      id: 'HLT-06',
      text: 'Declared alcohol use is a moderate risk factor that will be noted during the underwriting review.',
    },

    // ── Policy Term ───────────────────────────────────────────────────────────
    {
      number: 20,
      id: 'TRM-01',
      text: 'Maximum policy term is 30 years. Applications requesting a longer term will not be accepted.',
    },
    {
      number: 21,
      id: 'TRM-02',
      text: 'Minimum policy term is 1 year. Applications requesting a shorter term will not be accepted.',
    },
    {
      number: 22,
      id: 'TRM-03',
      text: 'If your coverage exceeds ₹5,00,000, your policy term must be at least 5 years.',
    },

    // ── Nominee ───────────────────────────────────────────────────────────────
    {
      number: 23,
      id: 'NOM-01',
      text: 'Declaring a nominee is mandatory. Applications without a nominee cannot be processed or approved.',
    },
    {
      number: 24,
      id: 'NOM-02',
      text: 'If multiple nominees are declared, their combined share percentage must total exactly 100%.',
    },
    {
      number: 25,
      id: 'NOM-03',
      text: 'Your nominee cannot be yourself. The nominee name and date of birth must belong to a different individual.',
    },

    // ── Data Integrity ────────────────────────────────────────────────────────
    {
      number: 26,
      id: 'INT-01',
      text: 'PAN number must follow the format: 5 capital letters + 4 digits + 1 capital letter (example: ABCDE1234F). Invalid formats will be flagged.',
    },
    // Note: INT-02 and INT-03 are backend-only checks (Aadhaar and email).
    // They are included in the PDF but omitted here since the applicant
    // cannot self-correct them from this popup — the form already validates them.
  ];

  // All 26 as a flat count for the header
  get ruleCount(): number {
    return this.rules.length;
  }

  /** Close when the dark backdrop is clicked (not the modal itself) */
  onOverlayClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('rules-overlay')) {
      this.close.emit();
    }
  }

  /**
   * Trigger browser download of the static PDF.
   * The file must be placed at: frontend/src/assets/policy-rules.pdf
   */
  downloadPdf(): void {
    const link = document.createElement('a');
    link.href = '/policy-rules.pdf'; 
    link.download = 'HealthShield-Policy-Rules.pdf';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
