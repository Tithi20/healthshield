// backend/src/seed.ts
import * as bcrypt from 'bcrypt';
import Database from 'better-sqlite3';
import path from 'path/win32';
import { v4 as uuidv4 } from 'uuid';


console.log("Current working directory:", process.cwd());
console.log("Database path:", path.resolve('./healthshield.db'));
// const db = new Database('./healthshield.db');

const db = new Database(
    path.join(__dirname, '../healthshield.db')
);

const accounts = [
  { firstName: 'Ananya',  surname: 'Mehta',  phone: '9000000001', email: 'pm@healthshield.in',      password: 'PM@1234',      role: 'policy_manager' },
  { firstName: 'Raghav',  surname: 'Basu', phone: '8777092177', email: 'manager@healthshield.com', password: 'Manager@1234', role: 'manager'   },

];

(async () => {
  for (const acc of accounts) {
    const hash = await bcrypt.hash(acc.password, 12);
    const result=db.prepare(`
      INSERT OR IGNORE INTO users
        (id, first_name, surname, phone, email, password_hash, role)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), acc.firstName, acc.surname, acc.phone, acc.email, hash, acc.role);
    console.log(`Created: ${acc.email} (${acc.role})`);
    console.log(result);
  }
  db.close();
})();


