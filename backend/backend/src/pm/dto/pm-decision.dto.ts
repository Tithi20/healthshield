import {
  IsString,
  IsNotEmpty,
  IsIn,
  IsOptional,
  MinLength,
  ValidateIf,
} from 'class-validator';

// This DTO covers all THREE decision types (approve / reject / escalate)
// using one shared shape, since the request body differs only slightly
// between them. Conditional validation enforces the right fields per type.
export class PmDecisionDto {
  @IsIn(['approved', 'rejected', 'escalated'], {
    message: "Decision must be 'approved', 'rejected', or 'escalated'.",
  })
  decision!: 'approved' | 'rejected' | 'escalated' ;

  // Required ONLY when decision === 'rejected'
  // Must be at least 10 characters — a real reason, not a placeholder
  @ValidateIf((o) => o.decision === 'rejected')
  @IsString()
  @IsNotEmpty({ message: 'Rejection reason is required.' })
  @MinLength(10, {
    message: 'Rejection reason must be at least 10 characters.',
  })
  reason?: string;

  // Required ONLY when decision === 'escalated'
  // Must be one of the 9 standard escalation reasons, or 'Other'
  @ValidateIf((o) => o.decision === 'escalated')
  @IsIn(
    [
      'High risk score',
      'Coverage amount exceeds approval limit',
      'Complex medical history',
      'Income or financial verification required',
      'Policy exception required',
      'Fraud or identity concern',
      'Incomplete or conflicting information',
      'Complex case',
      'Other',
    ],
    { message: 'Please select a valid escalation reason.' },
  )
  escalationReason?: string;

  // Optional for all three decision types — PM's free-text notes
  // Stored and shown in Decision History and to the Main Manager
  @IsOptional()
  @IsString()
  remarks?: string;
}
