const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:5000';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}/api/history${path}`, options);
  if (response.status === 204 && response.ok) return undefined;

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

function jsonOptions(method, body) {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export async function listHistorySessions(search = '') {
  const query = new URLSearchParams();
  if (search.trim()) query.set('search', search.trim());
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const data = await request(suffix, { method: 'GET' });
  return data.sessions;
}

export async function createHistorySession(session) {
  const data = await request('', jsonOptions('POST', session));
  return data.session;
}

export async function getHistorySession(sessionId) {
  const data = await request(`/${encodeURIComponent(sessionId)}`, { method: 'GET' });
  return data.session;
}

export async function renameHistorySession(sessionId, title) {
  const data = await request(
    `/${encodeURIComponent(sessionId)}`,
    jsonOptions('PATCH', { title }),
  );
  return data.session;
}

export async function deleteHistorySession(sessionId) {
  await request(`/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
}
