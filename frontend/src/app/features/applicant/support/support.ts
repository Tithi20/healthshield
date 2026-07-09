// support.ts
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AccordionModule } from 'primeng/accordion';

@Component({
  selector: 'app-support',
  standalone: true,
  imports: [CommonModule, AccordionModule],
  templateUrl: './support.html',
  styleUrl: './support.scss',
})
export class Support {
  faqs = [
    {
      q: 'What document format is required for upload?',
      a: 'You must use the official HealthShield application template. Download the DOCX template from the New Application screen, fill all fields, save it as PDF, then upload. Any other format will be rejected.',
    },
    {
      q: 'Why are some fields highlighted in red after upload?',
      a: 'Red fields indicate that the system detected missing, incorrect, or improperly formatted data in your PDF. Only these fields are editable — correct them before submitting. Fields shown in grey are verified correct and are locked.',
    },
    {
      q: 'How long does the approval process take?',
      a: 'Applications go through two review stages — Policy Manager and Main Manager. Standard processing takes 5–7 business days after a complete, error-free submission.',
    },
    {
      q: 'Can I edit my application after submitting?',
      a: 'Once submitted, applications cannot be edited directly. If a correction is needed, contact support and a policy manager can return it for revision.',
    },
    {
      q: 'What happens if I save a draft?',
      a: 'Drafts are saved securely and visible in your History tab. You can return to a draft, complete corrections, and submit at any time.',
    },
    {
      q: 'What is the PAN number format?',
      a: 'A valid PAN follows this format: 5 uppercase letters, 4 digits, 1 uppercase letter. Example: ABCDE1234F. Make sure there are no spaces or lowercase letters.',
    },
    {
      q: 'What are the coverage amount limits?',
      a: 'Coverage amount must be between ₹1 Lakh (₹1,00,000) and ₹1 Crore (₹1,00,00,000). Enter the value in rupees in your application PDF.',
    },
    {
      q: 'Who should I contact for further help?',
      a: 'Email our support team at support@healthshield.in or call 1800-XXX-XXXX (toll free, Mon–Sat, 9 AM – 6 PM).',
    },
  ];
}
