import { describe, expect, it, vi, beforeEach } from 'vitest';

const writes = vi.hoisted(() => ({ upsert: vi.fn(async (items: unknown[]) => items), setCache: vi.fn(async () => {}), readCache: vi.fn(async () => null) }));
vi.mock('../lib/server/memes/cache', () => ({ upsertMemeMedia: writes.upsert, setCachedSearch: writes.setCache, getCachedSearch: writes.readCache }));
vi.mock('../lib/server/memes/providers/imgflip', () => ({ searchImgflip: async () => [{ provider: 'imgflip', providerId: 'test', type: 'image', media_url: 'https://example.invalid/a.png', preview_url: 'https://example.invalid/a.png', tags: [], nsfw: false }] }));
vi.mock('../lib/server/memes/providers/giphy', () => ({ searchGiphy: async () => [] }));
vi.mock('../lib/server/memes/providers/pexels', () => ({ searchPexels: async () => [] }));
vi.mock('../lib/server/memes/providers/pixabay', () => ({ searchPixabay: async () => [] }));
vi.mock('../lib/server/memes/providers/reddit', () => ({ searchReddit: async () => [] }));
vi.mock('../lib/server/memes/providers/laplaplaStickers', () => ({ searchLapLapLaStickers: async () => [] }));
import { searchUnifiedMemes, searchUnifiedMemesReadOnly } from '../lib/server/memes/search';
const params = { query: 'test', lang: 'en' as const, limit: 5, offset: 0, providers: ['imgflip' as const] };
describe('Creative read-only search', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it('never calls persistent cache read, upsert, or cache write', async () => {
    const result = await searchUnifiedMemesReadOnly(params);
    expect(result.items).toHaveLength(1);
    expect(writes.readCache).not.toHaveBeenCalled(); expect(writes.upsert).not.toHaveBeenCalled(); expect(writes.setCache).not.toHaveBeenCalled();
  });
  it('keeps the public standard persistence policy', async () => {
    await searchUnifiedMemes(params);
    expect(writes.readCache).toHaveBeenCalledOnce(); expect(writes.upsert).toHaveBeenCalledOnce(); expect(writes.setCache).toHaveBeenCalledOnce();
  });
});
