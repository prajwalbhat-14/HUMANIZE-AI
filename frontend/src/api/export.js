const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:5000';

function getFilename(contentDisposition, format) {
  const match = /filename="?([^";]+)"?/i.exec(contentDisposition || '');
  const received = match ? match[1] : '';
  const safeName = received
    .split(/[\\/]/)
    .pop()
    .split('')
    .filter(character => {
      const codePoint = character.charCodeAt(0);
      return codePoint >= 32 && codePoint !== 127;
    })
    .join('')
    .trim();
  return safeName || `humanizeai-export.${format}`;
}

export async function exportWriting(payload) {
  const response = await fetch(`${API_BASE}/api/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Export request failed (${response.status})`);
  }

  return {
    blob: await response.blob(),
    filename: getFilename(response.headers.get('Content-Disposition'), payload.format),
  };
}
