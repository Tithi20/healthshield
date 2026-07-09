import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  Matches,
} from 'class-validator';

export class RegisterDto {
  @IsNotEmpty({ message: 'First name is required.' })
  @IsString()
  firstName!: string;

  @IsNotEmpty({ message: 'Surname is required.' })
  @IsString()
  surname!: string;

  @IsNotEmpty({ message: 'Phone number is required.' })
  @Matches(/^\d{10}$/, {
    message: 'Phone number must be exactly 10 digits.',
  })
  phone!: string;

  @IsNotEmpty({ message: 'Email is required.' })
  @IsEmail(
    {},
    {
      message: 'Please enter a valid email address.',
    },
  )
  email!: string;

  @IsNotEmpty({ message: 'Password is required.' })
  @MinLength(8, {
    message: 'Password must be at least 8 characters.',
  })
  @Matches(/^(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).+$/, {
    message:
      'Password must contain at least one uppercase letter, one number, and one special character.',
  })
  password!: string;
}
