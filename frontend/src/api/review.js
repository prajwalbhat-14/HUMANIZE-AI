const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:5000';

async function postReview(path, payload) {
  const response = await fetch(`${API_BASE}/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export function analyzeOriginality(payload) {
  return postReview('originality/analyze', payload);
}

export function analyzeDiagnostics(payload) {
  return postReview('diagnostics/analyze', payload);
}
