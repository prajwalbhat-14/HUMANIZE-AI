import {
  createHistorySession,
  deleteHistorySession,
  getHistorySession,
  listHistorySessions,
  renameHistorySession,
} from './history';

describe('writing history API client', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test('lists and searches sessions using the backend query contract', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ sessions: [{ id: 'one' }], count: 1 }),
    });

    await expect(listHistorySessions('a phrase')).resolves.toEqual([{ id: 'one' }]);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:5000/api/history?search=a+phrase',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  test('uses the CRUD endpoints and expected JSON bodies', async () => {
    global.fetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ session: { id: 'new' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ session: { id: 'full' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ session: { title: 'Renamed' } }) })
      .mockResolvedValueOnce({ ok: true, status: 204 });

    await expect(createHistorySession({ original_text: 'Draft' })).resolves.toEqual({ id: 'new' });
    await expect(getHistorySession('saved/1')).resolves.toEqual({ id: 'full' });
    await expect(renameHistorySession('saved/1', 'Renamed')).resolves.toEqual({ title: 'Renamed' });
    await expect(deleteHistorySession('saved/1')).resolves.toBeUndefined();

    expect(global.fetch.mock.calls[0][0]).toBe('http://localhost:5000/api/history');
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ original_text: 'Draft' });
    expect(global.fetch.mock.calls[1][0]).toBe('http://localhost:5000/api/history/saved%2F1');
    expect(JSON.parse(global.fetch.mock.calls[2][1].body)).toEqual({ title: 'Renamed' });
    expect(global.fetch.mock.calls[3][1].method).toBe('DELETE');
  });

  test('surfaces backend errors and handles non-JSON delete responses', async () => {
    global.fetch
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: 'Invalid draft.' }) })
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) });

    await expect(createHistorySession({})).rejects.toThrow('Invalid draft.');
    await expect(deleteHistorySession('session')).rejects.toThrow('Request failed (503)');
  });
});
