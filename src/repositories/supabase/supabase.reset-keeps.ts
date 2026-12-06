import type { SqlClient } from './client';
import type { IResetKeepRepository } from '../interfaces/entity-repositories';
import type { ResetKeep } from '../../core/entities/reset-keep';

// L7.7 (migration 0035): manual work a Full reset saved for the next Form import.

/** timestamptz arrives as a Date from postgres.js and numeric as a string: convert, never cast. */
const iso = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (v == null ? null : Number(v));

export function toResetKeep(r: Record<string, unknown>): ResetKeep {
  return {
    id: r['id'] as string,
    firstNameKey: (r['first_name_key'] as string) ?? '',
    lastNameKey: (r['last_name_key'] as string) ?? '',
    mobileKey: (r['mobile_key'] as string) ?? '',
    accommodationOverride: (r['accommodation_override'] as ResetKeep['accommodationOverride']) ?? null,
    amountPaidOverride: num(r['amount_paid_override']),
    refundAmount: num(r['refund_amount']),
    refundedAt: iso(r['refunded_at']),
    cancelled: r['cancelled'] === true,
    cancelledAt: iso(r['cancelled_at']),
    createdAt: iso(r['created_at']) ?? '',
  };
}

function cols(k: ResetKeep): Record<string, unknown> {
  return {
    id: k.id, first_name_key: k.firstNameKey, last_name_key: k.lastNameKey, mobile_key: k.mobileKey,
    accommodation_override: k.accommodationOverride, amount_paid_override: k.amountPaidOverride,
    refund_amount: k.refundAmount, refunded_at: k.refundedAt, cancelled: k.cancelled,
    cancelled_at: k.cancelledAt, created_at: k.createdAt,
  };
}

const UPDATE_COLS = [
  'first_name_key', 'last_name_key', 'mobile_key', 'accommodation_override', 'amount_paid_override',
  'refund_amount', 'refunded_at', 'cancelled', 'cancelled_at', 'created_at',
] as const;

export class SupabaseResetKeepRepository implements IResetKeepRepository {
  constructor(private sql: SqlClient) {}

  async init(): Promise<void> {}

  async findAll(): Promise<ResetKeep[]> {
    return (await this.sql`select * from reset_keeps`).map(toResetKeep);
  }

  async findById(id: string): Promise<ResetKeep | null> {
    const rows = await this.sql`select * from reset_keeps where id = ${id}`;
    return rows[0] ? toResetKeep(rows[0]) : null;
  }

  async save(k: ResetKeep): Promise<ResetKeep> {
    const c = cols(k);
    await this.sql`insert into reset_keeps ${this.sql(c)} on conflict (id) do update set ${this.sql(c, ...UPDATE_COLS)}`;
    return k;
  }

  async saveMany(rows: ResetKeep[]): Promise<ResetKeep[]> {
    for (const r of rows) await this.save(r);
    return rows;
  }

  async delete(id: string): Promise<boolean> {
    return (await this.sql`delete from reset_keeps where id = ${id} returning id`).length > 0;
  }

  async deleteAll(): Promise<number> {
    return (await this.sql`delete from reset_keeps returning id`).length;
  }
}
