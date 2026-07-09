import {
  IsString,
  IsNotEmpty,
  IsIn,
  IsOptional,
  MinLength,
  ValidateIf,
} from 'class-validator';

// Simpler than PmDecisionDto — Main Manager only has TWO possible decisions.
// There is no 'escalated' option here since the Main Manager is the final
// authority; there is nowhere further to escalate to.
export class MmDecisionDto {
  @IsIn(['approved', 'rejected'], {
    message: "Decision must be 'approved' or 'rejected'.",
  })
  decision!: 'approved' | 'rejected';

  // Required ONLY when decision === 'rejected' — same 10-character
  // minimum rule as the Policy Manager's rejection flow, for consistency
  @ValidateIf((o) => o.decision === 'rejected')
  @IsString()
  @IsNotEmpty({ message: 'Rejection reason is required.' })
  @MinLength(10, {
    message: 'Rejection reason must be at least 10 characters.',
  })
  reason?: string;

  // Optional for both decision types — Main Manager's own notes,
  // stored and shown in Decision History
  @IsOptional()
  @IsString()
  remarks?: string;
}
