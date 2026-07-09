import { Module, Global } from '@nestjs/common';
import Database from 'better-sqlite3';
import * as path from 'path';

@Global()
@Module({
  providers: [
    {
      provide: 'DATABASE',
      useFactory: () => {
        const db = new Database(
          path.join(process.cwd(), 'healthshield.db'),
          { verbose: console.log }, // logs every SQL query — remove in production
        );

        db.pragma('journal_mode = WAL');
        db.pragma('foreign_keys = ON');

        // ── CREATE ALL TABLES (first-time setup) ────────────────────────────
        // Note: status and role CHECK constraints here already include the
        // full correct set of values, so a brand-new database created from
        // this file needs no further fixing. The rebuild block below only
        // matters for databases that were created before this fix.

        db.exec(`
          CREATE TABLE IF NOT EXISTS users (
            id                      TEXT PRIMARY KEY,
            first_name              TEXT NOT NULL,
            surname                 TEXT NOT NULL,
            phone                   TEXT NOT NULL,
            email                   TEXT NOT NULL UNIQUE,
            password_hash           TEXT NOT NULL,
            role                    TEXT NOT NULL DEFAULT 'applicant'
                                    CHECK(role IN ('applicant','policy_manager','main_manager')),
            failed_login_attempts   INTEGER NOT NULL DEFAULT 0,
            locked_until            TEXT,
            created_at              TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at              TEXT NOT NULL DEFAULT (datetime('now'))
          );

          CREATE TABLE IF NOT EXISTS sessions (
            id          TEXT PRIMARY KEY,
            user_id     TEXT NOT NULL,
            token_hash  TEXT NOT NULL,
            expires_at  TEXT NOT NULL,
            created_at  TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
          );

          CREATE TABLE IF NOT EXISTS applications (
            id                  TEXT PRIMARY KEY,
            application_number  TEXT NOT NULL UNIQUE,
            applicant_id        TEXT NOT NULL,
            pdf_path            TEXT,
            pdf_original_name   TEXT,
            pdf_size_bytes      INTEGER,
            pdf_hash            TEXT,
            status              TEXT NOT NULL DEFAULT 'draft'
                                CHECK(status IN (
                                  'draft','submitted','under_review',
                                  'pm_approved','escalated',
                                  'approved','rejected'
                                )),
            submitted_at        TEXT,
            reviewed_by         TEXT,
            reviewed_at         TEXT,
            pm_remarks          TEXT,
            escalation_reason   TEXT,
            risk_score          INTEGER,
            risk_level          TEXT,
            approved_by         TEXT,
            approved_at         TEXT,
            rejection_reason    TEXT,
            created_at          TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (applicant_id) REFERENCES users(id),
            FOREIGN KEY (reviewed_by)  REFERENCES users(id),
            FOREIGN KEY (approved_by)  REFERENCES users(id)
          );

          CREATE TABLE IF NOT EXISTS basic_details (
            id              TEXT PRIMARY KEY,
            application_id  TEXT NOT NULL UNIQUE,
            full_name       TEXT,
            date_of_birth   TEXT,
            pan_number      TEXT,
            aadhaar_number  TEXT,
            address         TEXT,
            phone           TEXT,
            email           TEXT,
            created_at      TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (application_id) REFERENCES applications(id)
          );

          CREATE TABLE IF NOT EXISTS occupation_details (
            id               TEXT PRIMARY KEY,
            application_id   TEXT NOT NULL UNIQUE,
            occupation       TEXT,
            employer_name    TEXT,
            annual_income    REAL,
            employment_type  TEXT CHECK(employment_type IN (
                               'salaried','self_employed',
                               'business','unemployed','retired'
                             )),
            created_at       TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (application_id) REFERENCES applications(id)
          );

          CREATE TABLE IF NOT EXISTS health_information (
            id                       TEXT PRIMARY KEY,
            application_id           TEXT NOT NULL UNIQUE,
            pre_existing_conditions  TEXT,
            smoker                   INTEGER NOT NULL DEFAULT 0 CHECK(smoker IN (0,1)),
            alcoholic                INTEGER NOT NULL DEFAULT 0 CHECK(alcoholic IN (0,1)),
            height_cm                REAL,
            weight_kg                REAL,
            bmi                      REAL,
            blood_group              TEXT,
            created_at               TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at               TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (application_id) REFERENCES applications(id)
          );

          CREATE TABLE IF NOT EXISTS insurance_coverage (
            id                    TEXT PRIMARY KEY,
            application_id        TEXT NOT NULL UNIQUE,
            policy_term_years     INTEGER,
            coverage_amount       REAL,
            premium_payment_mode  TEXT CHECK(premium_payment_mode IN (
                                    'annual','quarterly','monthly'
                                  )),
            created_at            TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at            TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (application_id) REFERENCES applications(id)
          );

          CREATE TABLE IF NOT EXISTS nominee_details (
            id                    TEXT PRIMARY KEY,
            application_id        TEXT NOT NULL,
            nominee_name          TEXT,
            nominee_date_of_birth TEXT,
            relationship          TEXT CHECK(relationship IN (
                                    'Spouse','Child','Parent','Sibling','Other'
                                  )),
            share_percentage      REAL,
            created_at            TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at            TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (application_id) REFERENCES applications(id)
          );

          CREATE TABLE IF NOT EXISTS field_validations (
            id               TEXT PRIMARY KEY,
            application_id   TEXT NOT NULL,
            section          TEXT NOT NULL,
            field_name       TEXT NOT NULL,
            extracted_value  TEXT,
            corrected_value  TEXT,
            is_valid         INTEGER NOT NULL DEFAULT 0 CHECK(is_valid IN (0,1)),
            error_reason     TEXT,
            was_corrected    INTEGER NOT NULL DEFAULT 0 CHECK(was_corrected IN (0,1)),
            created_at       TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (application_id) REFERENCES applications(id)
          );

          CREATE TABLE IF NOT EXISTS audit_log (
            id              TEXT PRIMARY KEY,
            application_id  TEXT,
            action          TEXT NOT NULL,
            performed_by    TEXT NOT NULL,
            remarks         TEXT,
            created_at      TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (application_id) REFERENCES applications(id),
            FOREIGN KEY (performed_by)   REFERENCES users(id)
          );

          CREATE TABLE IF NOT EXISTS pm_decisions (
            id                TEXT PRIMARY KEY,
            application_id    TEXT NOT NULL,
            pm_user_id        TEXT NOT NULL,
            decision          TEXT NOT NULL CHECK(decision IN ('approved','rejected','escalated')),
            reason            TEXT,
            escalation_reason TEXT,
            remarks           TEXT,
            risk_score        INTEGER,
            risk_level        TEXT,
            created_at        TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (application_id) REFERENCES applications(id),
            FOREIGN KEY (pm_user_id)     REFERENCES users(id)
          );

                    CREATE TABLE IF NOT EXISTS mm_decisions (
            id             TEXT PRIMARY KEY,
            application_id TEXT NOT NULL,
            mm_user_id     TEXT NOT NULL,
            decision       TEXT NOT NULL CHECK(decision IN ('approved','rejected')),
            reason         TEXT,
            remarks        TEXT,
            risk_score     INTEGER,
            risk_level     TEXT,
            created_at     TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (application_id) REFERENCES applications(id),
            FOREIGN KEY (mm_user_id)     REFERENCES users(id)
          );
        `);

        // ── SAFE REBUILD: fixes the status CHECK constraint on databases ────

        try {
          const tableSql = db
            .prepare(
              `SELECT sql FROM sqlite_master WHERE type='table' AND name='applications'`,
            )
            .get() as { sql: string } | undefined;

          const needsStatusFix =
            tableSql?.sql && !tableSql.sql.includes('pm_approved');

          if (needsStatusFix) {
            console.log(
              '⚠️  Old "applications" status constraint detected — rebuilding table...',
            );

            // Foreign keys must be turned OFF before dropping a table that
  
            db.pragma('foreign_keys = OFF');

            db.exec('BEGIN TRANSACTION');

            // 1. Create a new table with the corrected constraint and all
            //    PM-related columns already present
            db.exec(`
              CREATE TABLE applications_new (
                id                  TEXT PRIMARY KEY,
                application_number  TEXT NOT NULL UNIQUE,
                applicant_id        TEXT NOT NULL,
                pdf_path            TEXT,
                pdf_original_name   TEXT,
                pdf_size_bytes      INTEGER,
                pdf_hash            TEXT,
                status              TEXT NOT NULL DEFAULT 'draft'
                                    CHECK(status IN (
                                      'draft','submitted','under_review',
                                      'pm_approved','escalated',
                                      'approved','rejected'
                                    )),
                submitted_at        TEXT,
                reviewed_by         TEXT,
                reviewed_at         TEXT,
                pm_remarks          TEXT,
                escalation_reason   TEXT,
                risk_score          INTEGER,
                risk_level          TEXT,
                approved_by         TEXT,
                approved_at         TEXT,
                rejection_reason    TEXT,
                created_at          TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (applicant_id) REFERENCES users(id),
                FOREIGN KEY (reviewed_by)  REFERENCES users(id),
                FOREIGN KEY (approved_by)  REFERENCES users(id)
              );

              
            `);

            // 2. Find out which of the optional PM columns actually exist on
            //    the OLD table, so the copy only references real columns
            const oldColumns = db
              .prepare(`PRAGMA table_info(applications)`)
              .all()
              .map((c: any) => c.name as string);

            const has = (col: string) => oldColumns.includes(col);

            // 3. Copy every row across, substituting NULL for any optional
            //    column that doesn't exist yet on the old table
            db.exec(`
              INSERT INTO applications_new (
                id, application_number, applicant_id, pdf_path, pdf_original_name,
                pdf_size_bytes, pdf_hash, status, submitted_at,
                reviewed_by, reviewed_at,
                ${has('pm_remarks') ? 'pm_remarks' : 'NULL AS pm_remarks'},
                ${has('escalation_reason') ? 'escalation_reason' : 'NULL AS escalation_reason'},
                ${has('risk_score') ? 'risk_score' : 'NULL AS risk_score'},
                ${has('risk_level') ? 'risk_level' : 'NULL AS risk_level'},
                approved_by, approved_at, rejection_reason,
                created_at, updated_at
              )
              SELECT
                id, application_number, applicant_id, pdf_path, pdf_original_name,
                pdf_size_bytes, pdf_hash, status, submitted_at,
                reviewed_by, reviewed_at,
                ${has('pm_remarks') ? 'pm_remarks' : 'NULL'},
                ${has('escalation_reason') ? 'escalation_reason' : 'NULL'},
                ${has('risk_score') ? 'risk_score' : 'NULL'},
                ${has('risk_level') ? 'risk_level' : 'NULL'},
                approved_by, approved_at, rejection_reason,
                created_at, updated_at
              FROM applications;
            `);

            // 4. Swap the tables
            db.exec('DROP TABLE applications');
            db.exec('ALTER TABLE applications_new RENAME TO applications');

            db.exec('COMMIT');

            // Re-enable foreign key enforcement now that the rebuild is done
            db.pragma('foreign_keys = ON');

            // Sanity check: verify no orphaned rows were left behind by the
            // rebuild. If this reports problems, something about the old
            // data violated referential integrity even before this fix.
            const fkCheck = db.pragma('foreign_key_check') as any[];
            if (fkCheck.length > 0) {
              console.warn(
                '⚠️  foreign_key_check found issues after rebuild:',
                fkCheck,
              );
            }

            console.log(
              '✅ "applications" table rebuilt with corrected status constraint.',
            );
          } else {
            console.log(
              '⏭️  "applications" status constraint already correct — no rebuild needed.',
            );
          }
        } catch (err) {
          // Safely roll back only if a transaction is actually open —
          // calling ROLLBACK with no active transaction throws its own
          // error and would mask the real one above.
          try {
            if (db.inTransaction) db.exec('ROLLBACK');
          } catch {
            // ignore — nothing to roll back
          }
          // Always restore foreign key enforcement even if the rebuild failed
          db.pragma('foreign_keys = ON');
          console.error('❌ Failed to rebuild applications table:', err);
          throw err;
        }

        // ── Lightweight column migration (kept for any genuinely new column
        //    added in future without needing a full constraint rebuild) ────
        const migrationColumns = [
          'reviewed_by TEXT',
          'reviewed_at TEXT',
          'pm_remarks TEXT',
          'escalation_reason TEXT',
          'rejection_reason TEXT',
          'risk_score INTEGER',
          'risk_level TEXT',
        ];
        migrationColumns.forEach((colDef) => {
          try {
            db.exec(`ALTER TABLE applications ADD COLUMN ${colDef}`);
          } catch {
            // Column already exists — ignore
          }
        });

        console.log('✅ Database initialised — all tables ready');
        return db;
      },
    },
  ],
  exports: ['DATABASE'],
})
export class DatabaseModule {}
