import { analyzeDiagnostics, analyzeOriginality } from './review';

describe('review API client', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('posts originality review data to the local review endpoint', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ analysis_type: 'local_heuristic' }),
    });
    const payload = {
      original_text: 'Original',
      revised_text: 'Revised',
      review_citations: true,
      external_provider_consent: false,
    };

    await expect(analyzeOriginality(payload)).resolves.toEqual({
      analysis_type: 'local_heuristic',
    });
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:5000/api/originality/analyze',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    );
  });

  test('posts diagnostics text and language to the local review endpoint', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ findings: [] }),
    });

    await expect(analyzeDiagnostics({ text: 'Draft', language: 'English' }))
      .resolves.toEqual({ findings: [] });
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:5000/api/diagnostics/analyze',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ text: 'Draft', language: 'English' }),
      }),
    );
  });

  test('surfaces safe API error messages without swallowing failed requests', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: 'Please enter some text.' }),
    });

    await expect(analyzeDiagnostics({ text: '' }))
      .rejects.toThrow('Please enter some text.');
  });
});
