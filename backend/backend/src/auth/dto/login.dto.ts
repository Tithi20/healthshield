import { IsEmail, IsNotEmpty, IsEnum } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'Please enter a valid email address.' })
  email!: string;

  @IsNotEmpty({ message: 'Password is required.' })
  password!: string;

  @IsEnum(['applicant', 'policy_manager', 'manager'], {
    message: 'Invalid role selected.',
  })
  role!: string;
}
