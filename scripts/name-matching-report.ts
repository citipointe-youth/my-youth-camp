/**
 * L7.9: lists every name match that would change under the one name rule (src/services/name-rule.ts).
 * Read only; changes nothing and touches no database.
 *   npx tsx scripts/name-matching-report.ts "<form.csv>" ["<tickets.csv>" ...]
 * Reads First Name, Last Name and the church (Attendee's Church / Church) from each file.
 */
import { readFileSync } from 'fs';
import { parseCsv, stripBom } from '../src/utils/csv';
import { field } from '../src/services/elvanto-mapping';
import { nameRuleChanges, formatNameReport, type NameRow } from '../src/services/name-rule';

const files = process.argv.slice(2);
if (files.length === 0) { console.error('usage: npx tsx scripts/name-matching-report.ts <file.csv> [more.csv]'); process.exit(1); }
const rows: NameRow[] = [];
for (const file of files) {
  parseCsv(stripBom(readFileSync(file, 'utf8'))).forEach((r, i) => {
    const firstName = field(r, 'First Name', 'firstName', 'first_name');
    const lastName = field(r, 'Last Name', 'lastName', 'last_name');
    if (firstName || lastName) rows.push({ file, row: i + 2, church: field(r, "Attendee's Church", 'churchName', 'church_name', 'Church'), firstName, lastName });
  });
}
process.stdout.write(formatNameReport(nameRuleChanges(rows)));
