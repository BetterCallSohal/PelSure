const Database = require('d:/pelsure/node_modules/better-sqlite3');
const crypto = require('crypto');
const path = require('path');

const dbPath = path.join(process.env.APPDATA, 'com.peltell.pelsure', 'pelsure.db');
console.log('Connecting to database:', dbPath);
const db = new Database(dbPath);

db.transaction(() => {
  const pol = db.prepare('SELECT * FROM policies WHERE policy_number = ?').get('POL-MY-2026-0005');
  if (!pol) {
    console.error('Policy POL-MY-2026-0005 not found!');
    return;
  }
  console.log('Found policy:', pol.id, pol.policy_number);

  // 1. Update policy columns & data JSON
  let polData = {};
  try {
    polData = JSON.parse(pol.data || '{}');
  } catch (e) {
    polData = {};
  }
  polData.paymentPlan = 'MONTHLY_12';
  polData.paymentFrequency = 'Monthly';
  polData.paymentTerms = 'Monthly Financing (12-Pay)';
  polData.inceptionAmount = 124.58;

  db.prepare(`
    UPDATE policies 
    SET payment_plan = ?,
        payment_frequency = ?,
        payment_terms = ?,
        inception_amount = ?,
        data = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    'MONTHLY_12',
    'Monthly',
    'Monthly Financing (12-Pay)',
    124.58,
    JSON.stringify(polData),
    new Date().toISOString(),
    pol.id
  );
  console.log('Updated policy columns for', pol.policy_number);

  // 2. Update transaction amount to inception installment amount (124.58)
  const txRes = db.prepare(`
    UPDATE transactions 
    SET amount = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    124.58,
    new Date().toISOString(),
    'c84f853a-717f-4bed-9a34-904ad239a3a9'
  );
  console.log('Updated transaction c84f853a-717f-4bed-9a34-904ad239a3a9, changes:', txRes.changes);

  // 3. Update installment 1 to link to transaction
  db.prepare(`
    UPDATE policy_installments
    SET transaction_id = ?,
        updated_at = ?
    WHERE installment_no = ?
  `).run(
    'c84f853a-717f-4bed-9a34-904ad239a3a9',
    new Date().toISOString(),
    'POL-MY-2026-0005-INS-01'
  );
  console.log('Linked INS-01 to transaction');

  // 4. Check existing installments and insert missing 9-12
  const existingInsts = db.prepare('SELECT sequence FROM policy_installments WHERE policy_id = ?').all(pol.id);
  const existingSeqs = new Set(existingInsts.map(i => i.sequence));
  console.log('Existing installment sequences:', Array.from(existingSeqs).sort((a, b) => a - b));

  const missingMilestones = [
    { seq: 9, no: 'POL-MY-2026-0005-INS-09', due: '2027-05-16' },
    { seq: 10, no: 'POL-MY-2026-0005-INS-10', due: '2027-06-16' },
    { seq: 11, no: 'POL-MY-2026-0005-INS-11', due: '2027-07-16' },
    { seq: 12, no: 'POL-MY-2026-0005-INS-12', due: '2027-08-16' },
  ];

  const insertStmt = db.prepare(`
    INSERT INTO policy_installments (
      id, policy_id, client_id, installment_no, sequence, due_date,
      amount, premium_portion, tax_portion, commission_portion,
      status, paid_date, transaction_id, notes, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?
    )
  `);

  const now = new Date().toISOString();
  for (const m of missingMilestones) {
    if (!existingSeqs.has(m.seq)) {
      const id = crypto.randomUUID();
      insertStmt.run(
        id,
        pol.id,
        pol.client_id,
        m.no,
        m.seq,
        m.due,
        124.58,
        124.58,
        0,
        12.46,
        'Pending',
        null,
        null,
        `MONTHLY 12 installment ${m.seq} of 12`,
        now,
        now
      );
      console.log(`Inserted installment ${m.no}`);
    } else {
      console.log(`Installment sequence ${m.seq} already exists, skipping.`);
    }
  }
})();

console.log('Verification:');
const checkPol = db.prepare('SELECT id, policy_number, payment_plan, payment_frequency, payment_terms, inception_amount FROM policies WHERE policy_number = ?').get('POL-MY-2026-0005');
console.log('Repaired Policy:', checkPol);

const checkTx = db.prepare('SELECT id, amount, reference, status FROM transactions WHERE id = ?').get('c84f853a-717f-4bed-9a34-904ad239a3a9');
console.log('Repaired Transaction:', checkTx);

const allInsts = db.prepare('SELECT sequence, installment_no, due_date, amount, status FROM policy_installments WHERE policy_id = ? ORDER BY sequence ASC').all(checkPol.id);
console.log(`Total Installments for ${checkPol.policy_number}:`, allInsts.length);
allInsts.forEach(i => console.log(`  Seq ${i.sequence}: ${i.installment_no} | Due: ${i.due_date} | RM ${i.amount} | Status: ${i.status}`));
