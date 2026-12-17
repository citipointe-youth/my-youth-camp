import { describe, it, expect } from 'vitest';
import { dbSsl } from './db-ssl';

describe('dbSsl', () => {
  it('encrypts every remote connection; only a database on this machine is plain', () => {
    expect(dbSsl('postgres://u:p@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres')).toBe('require');
    expect(dbSsl('postgres://u:p@localhost.example.com:5432/x')).toBe('require');
    expect(dbSsl('not a url')).toBe('require');
    for (const h of ['localhost', '127.0.0.1', '[::1]']) expect(dbSsl(`postgres://u@${h}:5432/x`)).toBe(false);
  });
});
