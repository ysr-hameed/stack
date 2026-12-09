import { beforeEach, expect, it, vi } from 'vitest';
import app from '../src/routes/projects';
import { getDb } from '../src/lib/db';
import { isProjectMember } from '../src/services/project.service';
import { apiKeys, projects } from '../src/lib/schema';
vi.mock('../src/lib/db', () => ({ getDb: vi.fn() }));
vi.mock('../src/middleware/developer', () => ({ requireDeveloper: async (c: any, next: any) => { c.set('developerId', 'owner'); await next(); } }));
vi.mock('../src/services/project.service', () => ({ isProjectMember: vi.fn() }));
vi.mock('../src/services/audit.service', () => ({ writeAuditLog: vi.fn(), listAuditLogs: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
it.each(['test', 'live'])('preserves key rows when switching to %s in one batch', async environment => {
  const mutations: any[] = [];
  const update = vi.fn(table => ({ set: (values: unknown) => ({ where: () => {
    const query = { table, values, returning: () => query };
    mutations.push(query); return query;
  } }) }));
  const batch = vi.fn().mockResolvedValue([[{ environment }], []]);
  vi.mocked(getDb).mockReturnValue({ update, batch } as never);
  vi.mocked(isProjectMember).mockResolvedValue(true);
  const response = await app.request('/project/environment', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ environment }) }, { DB: {}, KV: { delete: vi.fn() } } as never);
  expect(response.status).toBe(200);
  expect(batch).toHaveBeenCalledTimes(1);
  expect(mutations.map(m => m.table)).toEqual([projects, apiKeys]);
  expect(mutations.every(m => m.values.environment === environment)).toBe(true);
});
it('rejects switching another project without any database mutation', async () => {
  vi.mocked(isProjectMember).mockResolvedValue(false);
  const response = await app.request('/project/go-live', { method: 'POST' });
  expect(response.status).toBe(403);
  expect(getDb).not.toHaveBeenCalled();
});
