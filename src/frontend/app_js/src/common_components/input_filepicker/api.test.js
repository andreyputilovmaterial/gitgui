
import { describe, it, expect, vi, afterEach } from 'vitest';

import { inspectPath, listRoots } from './api.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('input_filepicker api', () => {
  it('inspectPath encodes the path into the query string', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ type: 'directory' }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await inspectPath('/some/path');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = fetchMock.mock.calls[0][0];
    expect(url.pathname).toBe('/componentslib/filepicker');
    expect(url.searchParams.get('path')).toBe('/some/path');
    expect(result).toEqual({ type: 'directory' });
  });

  it('inspectPath omits the path param when empty', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ type: 'directory' }));
    vi.stubGlobal('fetch', fetchMock);

    await inspectPath('');

    const url = fetchMock.mock.calls[0][0];
    expect(url.searchParams.has('path')).toBe(false);
  });

  it('inspectPath sends the base param when provided', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ type: 'directory' }));
    vi.stubGlobal('fetch', fetchMock);

    await inspectPath('tmp', '/Users/andrej');

    const url = fetchMock.mock.calls[0][0];
    expect(url.searchParams.get('path')).toBe('tmp');
    expect(url.searchParams.get('base')).toBe('/Users/andrej');
  });

  it('listRoots requests the roots endpoint', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ entries: [] }));
    vi.stubGlobal('fetch', fetchMock);

    await listRoots();

    expect(fetchMock.mock.calls[0][0]).toBe('/componentslib/filepicker/roots');
  });

  it('inspectPath throws a readable error on non-ok responses', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ status: 'error', error: 'path not found' }, 404),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(inspectPath('/nope')).rejects.toThrow('path not found');
  });
});
