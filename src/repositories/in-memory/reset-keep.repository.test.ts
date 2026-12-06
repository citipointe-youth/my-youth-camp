import { describe, it, expect } from 'vitest';
import { InMemoryResetKeepRepository } from './in-memory.repositories';
import type { ResetKeep } from '../../core/entities/reset-keep';

const mk = (id: string): ResetKeep => ({
  id, firstNameKey: 'zed', lastNameKey: 'quill', mobileKey: '', accommodationOverride: null, amountPaidOverride: null,
  refundAmount: 10, refundedAt: 'x', cancelled: false, cancelledAt: null, createdAt: 'x',
});

describe('InMemoryResetKeepRepository', () => {
  it('saves, deletes one and deletes all', async () => {
    const repo = new InMemoryResetKeepRepository();
    await repo.init();
    await repo.saveMany([mk('k1'), mk('k2'), mk('k3')]);
    expect(await repo.delete('k2')).toBe(true);
    expect((await repo.findById('k1'))?.refundAmount).toBe(10);
    expect(await repo.deleteAll()).toBe(2);
    expect(await repo.findAll()).toEqual([]);
  });
});
