import { normalizeName } from './person-matching';

/**
 * L7.9 (EST Q-1): the ONE name rule, as a report only. Live matching does not use this yet.
 * Rule: within a church, lowercase, punctuation stripped, spaces collapsed (`normalizeName`).
 * Today the Form import matches by lowercase only (apostrophes and hyphens count) and the Ticket and
 * Invoice importers match by stripped name across ALL churches. The report lists every match that
 * would change if the one rule went live.
 */
export interface NameRow { file: string; row: number; church: string; firstName: string; lastName: string }

export const ruleKey = (r: NameRow): string => `${normalizeName(r.church)}|${normalizeName(r.firstName)}|${normalizeName(r.lastName)}`;
const formKey = (r: NameRow): string => `${r.church.trim().toLowerCase()}|${r.firstName.trim().toLowerCase()}|${r.lastName.trim().toLowerCase()}`;
const full = (r: NameRow): string => `${r.firstName} ${r.lastName}`.trim();

export interface NameChange {
  kind: 'gained-in-church' | 'lost-across-churches';
  name: string;
  detail: string;
}

export function nameRuleChanges(rows: NameRow[]): NameChange[] {
  const out: NameChange[] = [];
  const group = <K>(key: (r: NameRow) => K) => {
    const m = new Map<K, NameRow[]>();
    for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    return m;
  };
  // 1. Same church, same stripped name, but the Form's lowercase key tells them apart: they would now match.
  for (const g of group(ruleKey).values()) {
    const forms = new Set(g.map(formKey));
    if (forms.size > 1) {
      out.push({ kind: 'gained-in-church', name: full(g[0]!), detail: [...new Set(g.map((r) => `"${full(r)}" (${r.church}, ${r.file} row ${r.row})`))].join(' = ') });
    }
  }
  // 2. Same stripped name in two or more churches: Ticket/Invoice match them today, the one rule would not.
  const byName = group((r) => `${normalizeName(r.firstName)}|${normalizeName(r.lastName)}`);
  for (const g of byName.values()) {
    const churches = new Set(g.map((r) => normalizeName(r.church)));
    if (churches.size > 1) {
      out.push({ kind: 'lost-across-churches', name: full(g[0]!), detail: [...churches].sort().join(' / ') });
    }
  }
  return out;
}

export function formatNameReport(changes: NameChange[]): string {
  const part = (kind: NameChange['kind'], title: string) => {
    const rows = changes.filter((c) => c.kind === kind);
    return [`${title}: ${rows.length}`, ...rows.map((c) => `  - ${c.name}: ${c.detail}`)].join('\n');
  };
  return [
    part('gained-in-church', 'Would START matching (same church, differ only by punctuation)'),
    part('lost-across-churches', 'Would STOP matching across churches (same name in two or more churches)'),
  ].join('\n\n') + '\n';
}
