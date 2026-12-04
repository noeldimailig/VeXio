export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function request(path, { method = 'GET', body, headers } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'include',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(headers || {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch (err) {
    throw new ApiError('Unable to reach the classroom server. Check that it is running.', 0, null);
  }
  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = { error: text }; }
  }
  if (!res.ok) {
    throw new ApiError(data?.error || data?.message || `Request failed (${res.status})`, res.status, data);
  }
  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: body ?? {} }),
  put: (path, body) => request(path, { method: 'PUT', body: body ?? {} }),
  patch: (path, body) => request(path, { method: 'PATCH', body: body ?? {} }),
  del: (path) => request(path, { method: 'DELETE' })
};

export async function getSession() {
  try {
    const data = await api.get('/api/me');
    return data;
  } catch (err) {
    if (err.status === 401) return null;
    throw err;
  }
}

export async function signIn({ email, password }) {
  return request('/api/auth/sign-in/email', { method: 'POST', body: { email, password } });
}

export async function signUp({ name, email, password, role, instructorCode }) {
  const body = { name, email, password, role };
  if (role === 'instructor' && instructorCode) body.instructorCode = instructorCode;
  return request('/api/auth/sign-up/email', { method: 'POST', body });
}

export async function signOut() {
  try {
    await request('/api/auth/sign-out', { method: 'POST', body: {} });
  } catch {
    /* ignore */
  }
}
