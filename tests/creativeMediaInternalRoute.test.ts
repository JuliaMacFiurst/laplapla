import { describe, expect, it, vi, afterEach } from 'vitest';
const search = vi.hoisted(() => vi.fn(async (_params: Record<string, unknown>) => ({ items: [], query: 'cat', cached: false, hasMore: false })));
vi.mock('../lib/server/memes/search', () => ({ searchUnifiedMemesReadOnly: search }));
vi.mock('../utils/apiHandler', () => ({ withApiHandler: (_: unknown, handler: unknown) => handler }));
import handler from '../pages/api/internal/creative-media-search';
function response() { const result: any = { statusCode: 200, headers: {}, setHeader(k: string, v: string) { this.headers[k] = v; return this; }, status(code: number) { this.statusCode = code; return this; }, json(body: unknown) { this.body = body; return this; } }; return result; }
const body = { query: 'cat', lang: 'en', limit: 5, offset: 0 };
describe('internal Creative media route', () => {
  afterEach(() => { vi.clearAllMocks(); delete process.env.CREATIVE_MEDIA_INTERNAL_SECRET; });
  it('rejects missing and invalid credentials before search', async () => {
    process.env.CREATIVE_MEDIA_INTERNAL_SECRET = 'a'.repeat(40);
    for (const authorization of [undefined, 'Bearer wrong']) { const res=response(); await handler({ method: 'POST', headers: { authorization }, body } as any,res); expect(res.statusCode).toBe(401); }
    expect(search).not.toHaveBeenCalled();
  });
  it('accepts valid server credential, ignores browser persistence flag', async () => {
    process.env.CREATIVE_MEDIA_INTERNAL_SECRET = 'b'.repeat(40); const res=response();
    await handler({ method: 'POST', headers: { authorization: `Bearer ${process.env.CREATIVE_MEDIA_INTERNAL_SECRET}` }, body: { ...body, persist: true } } as any,res);
    expect(res.statusCode).toBe(200); expect(search).toHaveBeenCalledOnce(); expect(search.mock.calls[0][0]).not.toHaveProperty('persist');
  });
});
