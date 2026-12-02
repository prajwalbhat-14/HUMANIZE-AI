import { exportWriting } from './export';

describe('document export API client', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test('posts selected current writing and returns the generated attachment', async () => {
    const blob = new Blob(['Heading\n\nA cited paragraph.'], { type: 'text/plain' });
    global.fetch.mockResolvedValue({
      ok: true,
      headers: { get: () => 'attachment; filename="humanizeai-export.txt"' },
      blob: async () => blob,
    });

    await expect(exportWriting({
      format: 'txt',
      text: 'Heading\n\nA cited paragraph.',
    })).resolves.toEqual({
      blob,
      filename: 'humanizeai-export.txt',
    });
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:5000/api/export',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: 'txt',
          text: 'Heading\n\nA cited paragraph.',
        }),
      }),
    );
  });

  test('returns a safe fallback filename when the backend omits one', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      headers: { get: () => null },
      blob: async () => new Blob(['document']),
    });

    await expect(exportWriting({ format: 'docx', text: 'Document' }))
      .resolves.toEqual(expect.objectContaining({ filename: 'humanizeai-export.docx' }));
  });

  test('surfaces the backend validation error for an invalid export', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: 'Selected writing must be a non-empty string.' }),
    });

    await expect(exportWriting({
      format: 'pdf',
      session_id: 'draft-1',
      selection: 'revised',
    })).rejects.toThrow('Selected writing must be a non-empty string.');
  });
});
