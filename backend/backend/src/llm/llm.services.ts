import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

export const PM_FAQ_QUESTIONS: string[] = [
  'How is the risk score calculated?',
  'When should I escalate an application instead of approving it?',
  'What happens after I approve an application — does the applicant know immediately?',
  'What does the lock warning on escalation actually mean?',
  'What if I realise I made the wrong decision after confirming it?',
  'What are the 9 standard escalation reasons and when does each apply?',
  'Why does the AI sometimes recommend escalation even for a low risk score?',
  'Can I go back and re-review an application after deciding on it?',
  'What is the difference between "Escalated" and "Rejected"?',
  'How long does an application typically stay in my queue before I need to act?',
  'What should I check before approving a high-coverage application?',
  'Does the applicant see the internal AI risk analysis I see?',
  'What happens if I reject an application by mistake?',
  'How is the OCR-extracted data different from what the applicant originally submitted?',
  "What is my responsibility versus the Main Manager's responsibility in this workflow?",
];

export const MM_FAQ_QUESTIONS: string[] = [
  'What is my role as the Main Manager and how does it differ from the Policy Manager?',
  'Which applications appear in my queue — escalated only, or PM-approved ones too?',
  'What should I look at first when reviewing an escalated application?',
  'When should I approve an application that was escalated to me?',
  'When should I reject an application — what makes a rejection justified?',
  'What does the Policy Rules Check panel tell me and should it change my decision?',
  'What is the significance of the PM escalation reason shown in the decision summary?',
  "Can I override a Policy Manager's decision, and in what direction?",
  'What happens after I give final approval — does the applicant get notified?',
  'What happens after I give final rejection — does the applicant know the reason?',
  'Can I send an application back to the Policy Manager for re-review?',
  'What does the AI Final Recommendation mean — is it binding on my decision?',
  'How do I handle applications where the AI says APPROVE but the rules panel flags violations?',
  'What is the difference between "Escalation Risk" and "Auto-Reject" in the rules panel?',
  'Where can I see a history of all my past final decisions?',
];

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly geminiKey: string;
  private readonly groqKey: string;

  constructor(private config: ConfigService) {
    this.geminiKey = this.config.getOrThrow<string>('GEMINI_API_KEY');
    this.groqKey = this.config.get<string>('GROQ_API_KEY') ?? '';
  }

  //Application PDF extraction
  async extractFieldsFromPdf(rawText: string): Promise<any> {
    const prompt = this.buildExtractionPrompt(rawText);

    // ── Try Gemini first ──────────────────────────────────────────────────
    try {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
      const res = await axios.post(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.geminiKey,
          },
          timeout: 15000,
        },
      );

      const raw = res.data.candidates[0].content.parts[0].text as string;
      const parsed = this.safeParseJson(raw);
      if (parsed)
        return {
          ...parsed,
          llmProvider: 'gemini-2.5-flash',
          fallbackUsed: false,
        };
    } catch (err: any) {
      if (err.response?.status === 429) {
        this.logger.warn('Gemini rate limited — switching to Groq');
      } else {
        this.logger.error('Gemini error:', err.message);
      }
    }

    // ── Fallback: Groq ────────────────────────────────────────────────────
    if (this.groqKey) {
      try {
        const res = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.2,
            max_tokens: 2048,
          },
          {
            headers: {
              Authorization: `Bearer ${this.groqKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 15000,
          },
        );

        const raw = res.data.choices[0].message.content as string;
        const parsed = this.safeParseJson(raw);
        if (parsed)
          return {
            ...parsed,
            llmProvider: 'llama-3.3-70b',
            fallbackUsed: true,
          };
      } catch (err: any) {
        this.logger.error('Groq error:', err.message);
      }
    }

    // ── Both failed — return static fallback ──────────────────────────────
    this.logger.warn('Both LLMs unavailable — returning static fallback');
    return this.applicantStaticFallback();
  }

  //Policy Manager Risks

  async generatePmAnalysis(fields: Record<string, any>): Promise<any> {
    const prompt = this.buildPmPrompt(fields);

    try {
      const res = await axios.post(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.geminiKey,
          },
          timeout: 15000,
        },
      );

      const raw = res.data.candidates[0].content.parts[0].text as string;
      const parsed = this.safeParseJson(raw);
      if (parsed) return { ...parsed, llmProvider: 'gemini-2.5-flash' };
    } catch (err: any) {
      if (err.response?.status === 429) {
        this.logger.warn(
          'Gemini rate limited (PM analysis) — switching to Groq',
        );
      } else {
        this.logger.error('Gemini PM analysis error:', err.message);
      }
    }

    if (this.groqKey) {
      try {
        const res = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.3,
            max_tokens: 2048,
          },
          {
            headers: {
              Authorization: `Bearer ${this.groqKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 15000,
          },
        );

        const raw = res.data.choices[0].message.content as string;
        const parsed = this.safeParseJson(raw);
        if (parsed) return { ...parsed, llmProvider: 'llama-3.3-70b' };
      } catch (err: any) {
        this.logger.error('Groq PM analysis error:', err.message);
      }
    }

    this.logger.warn(
      'Both LLMs unavailable (PM analysis) — returning static fallback',
    );
    return this.pmStaticFallback();
  }

  async generateFaqAnswers(): Promise<
    { question: string; answer: string[] }[]
  > {
    const prompt = this.buildFaqPrompt();

    try {
      const res = await axios.post(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 4096 },
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.geminiKey,
          },
          timeout: 20000,
        },
      );

      const raw = res.data.candidates[0].content.parts[0].text as string;
      const parsed = this.safeParseJson(raw);
      if (parsed && Array.isArray(parsed.faq) && parsed.faq.length > 0)
        return parsed.faq;
    } catch (err: any) {
      if (err.response?.status === 429) {
        this.logger.warn('Gemini rate limited (FAQ) — switching to Groq');
      } else {
        this.logger.error('Gemini FAQ generation error:', err.message);
      }
    }

    if (this.groqKey) {
      try {
        const res = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.4,
            max_tokens: 4096,
          },
          {
            headers: {
              Authorization: `Bearer ${this.groqKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 20000,
          },
        );

        const raw = res.data.choices[0].message.content as string;
        const parsed = this.safeParseJson(raw);
        if (parsed && Array.isArray(parsed.faq) && parsed.faq.length > 0)
          return parsed.faq;
      } catch (err: any) {
        this.logger.error('Groq FAQ generation error:', err.message);
      }
    }

    this.logger.warn(
      'Both LLMs unavailable (FAQ) — returning static fallback answers',
    );
    return this.faqStaticFallback();
  }

  async generateMmFaqAnswers(): Promise<
    { question: string; answer: string[] }[]
  > {
    const prompt = this.buildMmFaqPrompt();

    try {
      const res = await axios.post(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 4096 },
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.geminiKey,
          },
          timeout: 20000,
        },
      );

      const raw = res.data.candidates[0].content.parts[0].text as string;
      const parsed = this.safeParseJson(raw);
      if (parsed && Array.isArray(parsed.faq) && parsed.faq.length > 0)
        return parsed.faq;
    } catch (err: any) {
      if (err.response?.status === 429) {
        this.logger.warn('Gemini rate limited (MM FAQ) — switching to Groq');
      } else {
        this.logger.error('Gemini MM FAQ generation error:', err.message);
      }
    }

    if (this.groqKey) {
      try {
        const res = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.4,
            max_tokens: 4096,
          },
          {
            headers: {
              Authorization: `Bearer ${this.groqKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 20000,
          },
        );

        const raw = res.data.choices[0].message.content as string;
        const parsed = this.safeParseJson(raw);
        if (parsed && Array.isArray(parsed.faq) && parsed.faq.length > 0)
          return parsed.faq;
      } catch (err: any) {
        this.logger.error('Groq MM FAQ generation error:', err.message);
      }
    }

    this.logger.warn(
      'Both LLMs unavailable (MM FAQ) — returning static fallback answers',
    );
    return this.mmFaqStaticFallback();
  }

  async generateMmAnalysis(
    fields: Record<string, any>,
    pmContext: {
      reviewedByName: string;
      decision: string;
      escalationReason: string | null;
      remarks: string | null;
    } | null,
  ): Promise<any> {
    const prompt = this.buildMmPrompt(fields, pmContext);

    try {
      const res = await axios.post(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 1200 },
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.geminiKey,
          },
          timeout: 20000,
        },
      );

      const raw = res.data.candidates[0].content.parts[0].text as string;
      const parsed = this.safeParseJson(raw);
      if (parsed) return { ...parsed, llmProvider: 'gemini-2.5-flash' };
    } catch (err: any) {
      if (err.response?.status === 429) {
        this.logger.warn(
          'Gemini rate limited (MM analysis) — switching to Groq',
        );
      } else {
        this.logger.error('Gemini MM analysis error:', err.message);
      }
    }

    if (this.groqKey) {
      try {
        const res = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.3,
            max_tokens: 1200,
          },
          {
            headers: {
              Authorization: `Bearer ${this.groqKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 20000,
          },
        );

        const raw = res.data.choices[0].message.content as string;
        const parsed = this.safeParseJson(raw);
        if (parsed) return { ...parsed, llmProvider: 'llama-3.3-70b' };
      } catch (err: any) {
        this.logger.error('Groq MM analysis error:', err.message);
      }
    }

    this.logger.warn(
      'Both LLMs unavailable (MM analysis) — returning static fallback',
    );
    return this.mmStaticFallback();
  }

  //── Prompt: instructs LLM to return strict JSON with all form fields ───
  private buildExtractionPrompt(rawText: string): string {
    return `
You are an experienced Health Insurance Underwriting Assistant.

Your job is to analyse a Health Insurance Application document exactly like a human insurance officer.

The application contains applicant details, occupation details, health information,
insurance coverage and nominee information.

----------------------------------------------------
IMPORTANT RULES
----------------------------------------------------

1. Extract EVERY field exactly from the document.

2. Validate every field.

3. If a field is missing or invalid:
   - valid = false
   - provide a meaningful errorReason.

4. If a field is correct:
   - valid = true
   - errorReason = null.

5. Do NOT invent information that is not present.

6. Return ONLY valid JSON.

7. No markdown.

8. No explanation.

----------------------------------------------------
JSON FORMAT
----------------------------------------------------

{
  "fields": {
    "fullName":              { "value":"", "valid":true, "errorReason":null },
    "dateOfBirth":           { "value":"", "valid":true, "errorReason":null },
    "gender":                { "value":"", "valid":true, "errorReason":null },
    "panNumber":             { "value":"", "valid":true, "errorReason":null },
    "aadhaarNumber":         { "value":"", "valid":true, "errorReason":null },
    "phoneNumber":           { "value":"", "valid":true, "errorReason":null },
    "emailId":               { "value":"", "valid":true, "errorReason":null },

    "occupation":            { "value":"", "valid":true, "errorReason":null },
    "employerName":          { "value":"", "valid":true, "errorReason":null },
    "annualIncome":          { "value":"", "valid":true, "errorReason":null },
    "employmentType":        { "value":"", "valid":true, "errorReason":null },

    "preExistingConditions": { "value":"", "valid":true, "errorReason":null },
    "smoker":                { "value":"", "valid":true, "errorReason":null },
    "alcoholic":             { "value":"", "valid":true, "errorReason":null },
    "heightCm":              { "value":"", "valid":true, "errorReason":null },
    "weightKg":              { "value":"", "valid":true, "errorReason":null },

    "coverageAmount":        { "value":"", "valid":true, "errorReason":null },
    "policyTermYears":       { "value":"", "valid":true, "errorReason":null },
    "premiumPaymentMode":    { "value":"", "valid":true, "errorReason":null },

    "nomineeName":           { "value":"", "valid":true, "errorReason":null },
    "nomineeRelation":       { "value":"", "valid":true, "errorReason":null },
    "nomineeDateOfBirth":    { "value":"", "valid":true, "errorReason":null }
  },

  "summary": [
    "...",
    "...",
    "...",
    "...",
    "..."
  ],

  "aiVerification": {
    "completeness":"",
    "confidence":"",
    "recommendation":""
  }
}

----------------------------------------------------
SUMMARY REQUIREMENTS
----------------------------------------------------
Generate a PROFESSIONAL document summary.

The summary must describe the insurance application,
NOT simply list validation errors.

Each bullet should summarize one major section of the document.

The summary should include:

• Personal profile of the applicant
• Employment and income information
• Health profile and risk factors
• Insurance coverage requested
• Nominee information

Mention invalid or suspicious values only when relevant.

Write concise business-style sentences.

GOOD EXAMPLE:

[
 "Personal details extracted successfully; however, PAN, Aadhaar, phone number and email appear invalid.",
 "Applicant works in the service sector at HDFC with an annual income of ₹70,000.",
 "Health profile indicates diabetes with smoking and alcohol consumption declared; BMI appears elevated.",
 "Insurance coverage requested is ₹5,00,000 with Annual premium payment, but the selected policy term (23 years) is invalid.",
 "Nominee details are complete with spouse Antu Sarkar nominated."
]

BAD EXAMPLE:

[
 "Invalid PAN",
 "Invalid phone",
 "Invalid Aadhaar",
 "Invalid email",
 "Invalid policy term"
]

The summary should read like a document review prepared by an insurance analyst.

Generate EXACTLY FIVE detailed bullet points.

The summary should read like a professional insurance officer's review.

Do NOT simply list validation errors.

Instead describe the document itself.

Mention:

• Applicant identity

• Occupation & employer

• Income level

• Health profile

• Insurance coverage selected

• Nominee information

• Any important observations

• Missing or invalid information

Each bullet should contain approximately 25-40 words.

Example style:

- The application belongs to Rahul Sharma, a 32-year-old male applicant. Personal information including date of birth, gender and occupation has been identified successfully, although PAN and Aadhaar details require correction.

- The applicant is employed at HDFC in a salaried role with an annual income of ₹7,00,000, indicating a stable employment profile suitable for standard underwriting assessment.

- Health information indicates no significant pre-existing conditions and captures smoking, alcohol consumption, height and weight details that can be used for premium risk evaluation.

- The applicant has requested health insurance coverage of ₹5,00,000 with a policy term of 20 years under Annual premium payment mode, representing a medium-term protection plan.

- Overall document completeness is high. However, incorrect PAN format, invalid Aadhaar number and an invalid phone number should be corrected before the application proceeds for underwriting approval.

----------------------------------------------------
AI VERIFICATION
----------------------------------------------------

Return:

"completeness"

Example:
"All five application sections detected successfully."

"confidence"

Example:
"High (96%)"

"recommendation"

Write 2-3 complete sentences.

Example:

"The application is substantially complete and most mandatory information has been extracted successfully. A few identity fields require correction before submission. Once these issues are resolved, the application is suitable for underwriting review."

----------------------------------------------------
VALIDATION RULES
----------------------------------------------------

Full Name:
Letters and spaces only.

PAN:
AAAAA0000A

Aadhaar:
Exactly 12 digits.

Phone:
Exactly 10 digits.

Email:
Valid email.

Annual Income:
Positive numeric value.

Employment Type:
Return ONLY one of

salaried
business
self_employed
unemployed
retired

Height:
50-250 cm

Weight:
10-300 kg

Coverage:
100000-10000000

Policy Term:
1,2,3,5,10,15,20,30

Premium Payment:
Annual
Quarterly
Monthly

Nominee Relation:
Spouse
Child
Parent
Sibling
Other

----------------------------------------------------
PDF TEXT
----------------------------------------------------

${rawText}

----------------------------------------------------
Return ONLY the JSON.
`;
  }

  private buildPmPrompt(fields: Record<string, any>): string {
    return `
You are a senior insurance underwriter AI assistant.
 
You are given the validated field data of a health insurance application that has
already passed applicant-side validation. Analyse this application for a human
Policy Manager who must decide to approve, reject, or escalate it.
 
Return ONLY a valid JSON object — no markdown, no backticks, no explanation.
 
Field data:
${JSON.stringify(fields, null, 2)}
 
Return exactly this JSON structure:
{
  "riskScore": <integer 0-100>,
  "riskLevel": "low" | "medium" | "high",
  "summary": "<3-sentence plain-English summary of the applicant and their application>",
  "riskFactors": [
    { "text": "<factor description>", "type": "ok" | "warn" | "bad" }
  ],
  "escalationTriggers": [
    { "reason": "<one of the 9 standard reasons listed below>", "explanation": "<why it applies, 1 sentence>" }
  ],
  "scoreBreakdown": [
    { "contributor": "<what contributed>", "points": <integer, positive number>, "sign": "+" | "-" }
  ],
  "recommendation": "<one sentence: recommend approve, escalate, or reject, and why>"
}
 
Risk score calculation rules (base score starts at 20):
- Age > 55: +20 points. Age > 65: +35 points (use the higher one, not both)
- Smoker = Yes: +18 points
- Alcoholic = Yes: +10 points
- Each pre-existing condition (not "None"): +12 points
- BMI > 30: +10 points. BMI < 18: +8 points
- Coverage amount > 1,000,000: +8 points
- Coverage-to-annual-income ratio > 3: +10 points. Ratio > 5: +20 points (use higher one)
- Employment type "unemployed": +8 points. "retired": +5 points
- No pre-existing conditions declared: -5 points
- BMI between 18 and 25 (healthy range): -5 points
- No cardiac, diabetic, or surgical history: -4 points
- Coverage-to-income ratio under 2: -3 points
- Nominee information fully complete: -3 points
 
Clamp the final riskScore between 0 and 100.
Risk level: 0-50 = low, 51-80 = medium, 81-100 = high.
 
Escalation trigger rules — check each condition and include the trigger ONLY if it applies:
1. "High risk score" — if riskScore > 70
2. "Coverage amount exceeds approval limit" — if coverageAmount > 1,000,000
3. "Complex medical history" — if 2 or more pre-existing conditions, OR smoker combined with any condition
4. "Income or financial verification required" — if annualIncome < 200,000 or annual income missing
5. "Policy exception required" — if age > 65 or policyTermYears > 30
6. "Fraud or identity concern" — if panNumber or aadhaarNumber failed format validation (valid: false)
7. "Incomplete or conflicting information" — if 2 or more fields show signs of having been corrected with still-questionable values
8. "Complex case" — if there are 3 or more risk factors of type "bad"
9. "Other" — do not include this unless genuinely nothing else fits
 
If no triggers apply, return an empty escalationTriggers array — do not force one.
 
Return only the JSON. Nothing else.
    `.trim();
  }

  private buildFaqPrompt(): string {
    const questionList = PM_FAQ_QUESTIONS.map((q, i) => `${i + 1}. ${q}`).join(
      '\n',
    );

    return `
You are writing help documentation for Policy Managers using the HealthShield
health insurance review platform. Below are 15 fixed support questions.
Write a clear, helpful answer for EACH question as an array of 3-5 bullet
points. Each bullet point should be a complete, informative sentence, written
with the tone of an experienced colleague explaining the system — not a
generic help article. Bullets can be a little detailed/lengthy where useful,
not just one-liners.
 
Context about the platform, so your answers are accurate:
- Policy Managers review submitted health insurance applications
- Each application gets an AI-calculated risk score from 0-100 (low 0-50, medium 51-80, high 81-100)
- Risk factors include: age, smoker status, alcohol use, pre-existing conditions, BMI, coverage-to-income ratio, employment type
- PMs can Approve (forwards to Main Manager for final sign-off), Escalate (sends to Main Manager, PM loses further authority on that case), or Reject (ends the application, applicant is notified by email)
- The 9 escalation reasons are: High risk score, Coverage amount exceeds approval limit, Complex medical history, Income or financial verification required, Policy exception required, Fraud or identity concern, Incomplete or conflicting information, Complex case, Other
- Once a PM approves or escalates, the application is locked from further PM action — only the Main Manager can act on it next
- Applicants see their own application status update (e.g. "Approved by Manager", "Escalated for Review") but do NOT see the internal AI risk analysis, risk score breakdown, or PM's internal remarks
- Rejected applicants receive an automated rejection email with the reason provided
 
Questions:
${questionList}
 
Return ONLY valid JSON in this exact structure, no markdown, no backticks:
{
  "faq": [
    { "question": "<question text exactly as given>", "answer": ["<bullet 1>", "<bullet 2>", "<bullet 3>"] }
  ]
}
 
Return all 15 questions in the same order as given above. Return only the JSON.
    `.trim();
  }

  private buildMmFaqPrompt(): string {
    const questionList = MM_FAQ_QUESTIONS.map((q, i) => `${i + 1}. ${q}`).join(
      '\n',
    );

    return `
You are writing help documentation for Main Managers using the HealthShield
health insurance review platform. Below are 15 fixed support questions.
Write a clear, helpful answer for EACH question as an array of 3-5 bullet
points. Each bullet point should be a complete, informative sentence, written
with the tone of an experienced colleague explaining the system — not a
generic help article. Bullets can be a little detailed/lengthy where useful,
not just one-liners.
 
Context about the platform, so your answers are accurate:
- Main Managers are the FINAL decision authority on all health insurance applications.
- Applications reach the MM either because the Policy Manager escalated them (status: 'escalated')
  or because the PM approved them and they need final sign-off (status: 'pm_approved').
- The MM sees: the PDF document, the PM Decision Summary (who reviewed it, what they decided and why),
  the AI Analysis (3 sections: Applicant Snapshot, Key Flags, Final Recommendation starting with
  APPROVE or REJECT), and the Policy Rules Check panel (shows rule violations categorised as
  Auto-Reject, Escalation Risk, or Flag).
- The MM can only Approve or Reject — there is no further escalation above them.
- Only the MM sends final approval and rejection emails to applicants.
- The AI Final Recommendation is advisory only — it does NOT override the MM's judgment.
- The Policy Rules Check panel is informational — it flags violations but the MM makes the final call.
- "Auto-Reject" violations mean a hard policy rule was broken (e.g. age over 60, income under 3L).
- "Escalation Risk" violations mean the case needs scrutiny (e.g. high coverage, complex health history).
- "Flag" violations are observations that don't block approval on their own.
- Once the MM makes a final decision, the application is terminal — it cannot be reopened.
- The MM cannot send an application back to the Policy Manager — the PM is out of the loop once it reaches MM.
- Decision history is visible under the "Decision History" tab in the MM sidebar.
 
Questions:
${questionList}
 
Return ONLY valid JSON in this exact structure, no markdown, no backticks:
{
  "faq": [
    { "question": "<question text exactly as given>", "answer": ["<bullet 1>", "<bullet 2>", "<bullet 3>"] }
  ]
}
 
Return all 15 questions in the same order as given above. Return only the JSON.
  `.trim();
  }

  private faqStaticFallback(): { question: string; answer: string[] }[] {
    return PM_FAQ_QUESTIONS.map((q) => ({
      question: q,
      answer: [
        'AI-generated answers are temporarily unavailable right now.',
        'Please contact your platform administrator for detailed guidance on this topic.',
        'This will resolve automatically once the AI service is reachable again.',
      ],
    }));
  }

  private mmFaqStaticFallback(): { question: string; answer: string[] }[] {
    return MM_FAQ_QUESTIONS.map((q) => ({
      question: q,
      answer: [
        'AI-generated answers are temporarily unavailable right now.',
        'Please contact your platform administrator for detailed guidance on this topic.',
        'This will resolve automatically once the AI service is reachable again.',
      ],
    }));
  }

  private buildMmPrompt(
    fields: Record<string, any>,
    pmContext: {
      reviewedByName: string;
      decision: string;
      escalationReason: string | null;
      remarks: string | null;
    } | null,
  ): string {
    const pmSection = pmContext
      ? `
POLICY MANAGER CONTEXT (already reviewed this application before you):
- Reviewed by: ${pmContext.reviewedByName}
- PM decision: ${pmContext.decision}
- PM escalation reason: ${pmContext.escalationReason ?? 'Not provided'}
- PM remarks: ${pmContext.remarks ?? 'None'}
`.trim()
      : 'POLICY MANAGER CONTEXT: Not available — application came directly to you.';

    return `
You are the Main Manager at HealthShield making the FINAL approval decision on a
health insurance application. A Policy Manager has already reviewed this before you.
Your word is final — there is no further escalation after your decision.
 
${pmSection}
 
Applicant field data:
${JSON.stringify(fields, null, 2)}
 
HealthShield policy rules for your reference:
- Age: minimum 18, maximum 60. Ages 56–60 require senior sign-off.
- Income: minimum ₹3,00,000/year declared. Zero income → ineligible.
- Coverage: minimum ₹1,00,000, maximum ₹15,00,000. Cannot exceed 5× annual income.
- Coverage above ₹10,00,000 requires Main Manager sign-off (that is you).
- Smoker + age above 50: hard ineligibility for standard insurance.
- Smoker + any pre-existing condition: compound risk requiring scrutiny.
- 3 or more pre-existing conditions: complex medical history.
- BMI below 16 or above 35: requires medical assessment.
- Policy term: minimum 1 year, maximum 30 years.
- No nominee declared: policy cannot be issued.
 
Your task: write a concise, professional final analysis in exactly this JSON structure.
Return ONLY valid JSON — no markdown, no backticks, no explanation outside the JSON.
 
{
  "snapshot": "<Maximum 4 sentences. State: applicant name and age, occupation and income, coverage requested and policy term, and a one-line health profile. Pure facts only — no opinion here.>",
  "keyFlags": [
    "<Most critical flag — one sentence>",
    "<Second flag — one sentence>",
    "<Third flag — one sentence>"
  ],
  "finalRecommendation": "<Maximum 5 sentences. THE VERY FIRST WORD MUST BE EITHER 'APPROVE' OR 'REJECT' IN CAPITAL LETTERS. Then give 2–3 specific reasons tied to the data above. Reference the PM's escalation reason if it is relevant to your decision. Write as a confident senior professional making a binding call.>"
}
 
Rules for keyFlags:
- Minimum 3 flags, maximum 5. One sentence each.
- Each flag must be a specific observation about this applicant, not a generic statement.
- Order from most critical to least critical.
- If the PM escalation reason is relevant and important, include it as a flag.
 
Rules for finalRecommendation:
- First word: APPROVE or REJECT (capitals, no punctuation before it).
- Do not hedge or use phrases like "I recommend" — be direct and declarative.
- Do not repeat the snapshot — add new reasoning.
- If rejecting, state the primary blocking rule clearly.
- If approving, state why the risk is acceptable.
 
Return only the JSON. Nothing else.
    `.trim();
  }

  private safeParseJson(raw: string): any | null {
    try {
      // Strip markdown fences if present
      const clean = raw.replace(/```json|```/g, '').trim();
      return JSON.parse(clean);
    } catch {
      // Retry once with a stricter extraction
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          return JSON.parse(match[0]);
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  private applicantStaticFallback() {
    const emptyField = {
      value: '',
      valid: false,
      errorReason: 'AI extraction unavailable. Please fill manually.',
    };
    const fields: Record<string, any> = {};
    [
      'fullName',
      'dateOfBirth',
      'gender',
      'panNumber',
      'aadhaarNumber',
      'phoneNumber',
      'emailId',
      'occupation',
      'employerName',
      'annualIncome',
      'employmentType',
      'preExistingConditions',
      'smoker',
      'alcoholic',
      'heightCm',
      'weightKg',
      'coverageAmount',
      'policyTermYears',
      'premiumPaymentMode',
      'nomineeName',
      'nomineeRelation',
      'nomineeDateOfBirth',
    ].forEach((k) => (fields[k] = { ...emptyField }));

    return {
      fields,
      summary: [
        'AI analysis temporarily unavailable. Please review your details manually.',
      ],
      aiVerification: {
        completeness: 'Could not verify automatically.',
        confidence: 'Unknown',
        recommendation:
          'Automated verification is temporarily unavailable. Please fill all fields manually.',
      },
      llmProvider: 'unavailable',
      fallbackUsed: true,
    };
  }

  private pmStaticFallback() {
    return {
      riskScore: 0,
      riskLevel: 'unknown',
      summary:
        'AI analysis is temporarily unavailable for this application. Please review the extracted details manually before making a decision.',
      riskFactors: [],
      escalationTriggers: [],
      scoreBreakdown: [],
      recommendation:
        'AI analysis unavailable — use manual judgment based on the extracted details below.',
      llmProvider: 'unavailable',
    };
  }

  private mmStaticFallback() {
    return {
      snapshot:
        'AI analysis is temporarily unavailable. Please review the extracted fields and Policy Manager summary manually before making your final decision.',
      keyFlags: [
        'AI service is currently unreachable — both Gemini and Groq failed to respond.',
        'Review the underwriting panel below for all rule violations flagged against this application.',
        'Review the Policy Manager summary for the reason this application was escalated to you.',
      ],
      finalRecommendation:
        'AI recommendation is unavailable. Make your final decision based on the Policy Manager escalation reason, the underwriting violations panel, and the extracted applicant data shown on this screen.',
      llmProvider: 'unavailable',
    };
  }
}
