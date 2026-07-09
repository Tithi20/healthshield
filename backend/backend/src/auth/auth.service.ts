import {
  Injectable,
  Inject,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import Database from 'better-sqlite3';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    @Inject('DATABASE') private readonly db: Database.Database,
    private readonly jwtService: JwtService,
  ) {}

  // ── REGISTER ──────────────────────────────────────────────────────────────
  async register(dto: RegisterDto) {
    // Check if email already exists
    const existing = this.db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(dto.email);

    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    if (!dto.password) {
      throw new BadRequestException('Password is required.');
    }

    // Hash the password — never store plain text
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const userId = uuidv4();

    // Insert new user
    this.db
      .prepare(
        `
      INSERT INTO users (id, first_name, surname, phone, email, password_hash, role)
      VALUES (?, ?, ?, ?, ?, ?, 'applicant')
    `,
      )
      .run(
        userId,
        dto.firstName,
        dto.surname,
        dto.phone,
        dto.email,
        passwordHash,
      );

    // Log the registration action
    this.db
      .prepare(
        `
      INSERT INTO audit_log (id, action, performed_by, remarks)
      VALUES (?, 'user_registered', ?, 'New applicant account created')
    `,
      )
      .run(uuidv4(), userId);

    return {
      message: 'Account created successfully. Please sign in.',
      userId,
    };
  }

  // ── LOGIN ─────────────────────────────────────────────────────────────────
  async login(dto: LoginDto) {
    // Find user by email
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const user = this.db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(dto.email) as any;

    // User not found — generic message to prevent email enumeration
    if (!user) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    // Check if account is locked
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    if (user.locked_until) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-member-access
      const lockedUntil = new Date(user.locked_until);
      if (lockedUntil > new Date()) {
        const minutesLeft = Math.ceil(
          (lockedUntil.getTime() - Date.now()) / 60000,
        );
        throw new ForbiddenException(
          `Account is locked. Try again in ${minutesLeft} minute(s).`,
        );
      } else {
        // Lock has expired — reset it
        this.db
          .prepare(
            `
          UPDATE users
          SET failed_login_attempts = 0, locked_until = NULL, updated_at = datetime('now')
          WHERE id = ?
        `,
          )
          // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
          .run(user.id);
      }
    }

    // Validate role matches what the user selected on the UI
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    if (user.role !== dto.role) {
      throw new UnauthorizedException(
        'Invalid role for this account. Please select the correct role.',
      );
    }

    // Check password
    const passwordMatch = await bcrypt.compare(
      dto.password,
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-member-access
      user.password_hash,
    );

    if (!passwordMatch) {
      // Increment failed attempts
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
      const newAttempts = user.failed_login_attempts + 1;

      if (newAttempts >= 5) {
        // Lock account for 15 minutes
        const lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        this.db
          .prepare(
            `
          UPDATE users
          SET failed_login_attempts = ?, locked_until = ?, updated_at = datetime('now')
          WHERE id = ?
        `,
          )
          // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
          .run(newAttempts, lockUntil, user.id);

        throw new ForbiddenException(
          'Too many failed attempts. Account locked for 15 minutes.',
        );
      } else {
        this.db
          .prepare(
            `
          UPDATE users
          SET failed_login_attempts = ?, updated_at = datetime('now')
          WHERE id = ?
        `,
          )
          // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
          .run(newAttempts, user.id);

        throw new UnauthorizedException(
          `Invalid email or password. ${5 - newAttempts} attempt(s) remaining.`,
        );
      }
    }

    // ── Password correct — reset failed attempts ───────────────────────────
    this.db
      .prepare(
        `
      UPDATE users
      SET failed_login_attempts = 0, locked_until = NULL, updated_at = datetime('now')
      WHERE id = ?
    `,
      )
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      .run(user.id);

    // ── Generate JWT token ─────────────────────────────────────────────────
    const payload = {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
      sub: user.id,
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
      email: user.email,
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
      role: user.role,
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      name: `${user.first_name} ${user.surname}`,
    };

    const token = this.jwtService.sign(payload);

    // ── Save session to DB ─────────────────────────────────────────────────
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();

    this.db
      .prepare(
        `
      INSERT INTO sessions (id, user_id, token_hash, expires_at)
      VALUES (?, ?, ?, ?)
    `,
      )
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      .run(uuidv4(), user.id, tokenHash, expiresAt);

    // ── Log the login action ───────────────────────────────────────────────
    this.db
      .prepare(
        `
      INSERT INTO audit_log (id, action, performed_by, remarks)
      VALUES (?, 'user_login', ?, ?)
    `,
      )
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      .run(uuidv4(), user.id, `Login via role: ${user.role}`);

    return {
      token,
      user: {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
        id: user.id,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
        name: `${user.first_name} ${user.surname}`,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
        email: user.email,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
        role: user.role,
      },
    };
  }

  // ── LOGOUT ────────────────────────────────────────────────────────────────
  logout(userId: string, token: string) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    // Delete session from DB
    this.db
      .prepare(
        `
      DELETE FROM sessions WHERE user_id = ? AND token_hash = ?
    `,
      )
      .run(userId, tokenHash);

    // Log logout
    this.db
      .prepare(
        `
      INSERT INTO audit_log (id, action, performed_by)
      VALUES (?, 'user_logout', ?)
    `,
      )
      .run(uuidv4(), userId);

    return { message: 'Signed out successfully.' };
  }
}
