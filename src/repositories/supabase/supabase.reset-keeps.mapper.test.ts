import { describe, it, expect } from 'vitest';
import { toResetKeep } from './supabase.reset-keeps';

// Real Date objects and numeric-as-string, as postgres.js returns them (see the allocation-override mapper test).
describe('toResetKeep', () => {
  it('converts timestamps and numerics', () => {
    expect(toResetKeep({
      id: 'keep_1', first_name_key: 'zed', last_name_key: 'quill', mobile_key: '0400111222',
      accommodation_override: 'classroom', amount_paid_override: '120.00', refund_amount: null, refunded_at: null,
      cancelled: true, cancelled_at: new Date('2026-09-02T01:00:00.000Z'), created_at: new Date('2026-10-02T00:00:00.000Z'),
    })).toEqual({
      id: 'keep_1', firstNameKey: 'zed', lastNameKey: 'quill', mobileKey: '0400111222',
      accommodationOverride: 'classroom', amountPaidOverride: 120, refundAmount: null, refundedAt: null,
      cancelled: true, cancelledAt: '2026-09-02T01:00:00.000Z', createdAt: '2026-10-02T00:00:00.000Z',
    });
  });
});
