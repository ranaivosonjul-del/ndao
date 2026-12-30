import { reactive } from 'vue';

export interface Me {
  id: number;
  email: string;
  fullName: string;
  role: 'SUPER_ADMIN' | 'ADMIN';
}

const TOKEN_KEY = 'nv.token';

export const auth = reactive({
  token: localStorage.getItem(TOKEN_KEY) ?? '',
  me: null as Me | null,
  login(token: string, me: Me) {
    this.token = token;
    this.me = me;
    localStorage.setItem(TOKEN_KEY, token);
  },
  logout() {
    this.token = '';
    this.me = null;
    localStorage.removeItem(TOKEN_KEY);
  },
});

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  const response = await fetch(`/api${url}`, {
    method,
    headers,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && auth.token && url !== '/auth/login') {
      auth.logout();
      location.assign('/admin/login');
    }
    const message = Array.isArray(data?.message) ? data.message.join(' · ') : data?.message;
    throw new ApiError(response.status, message ?? `Erreur ${response.status}`);
  }
  return data as T;
}

export const api = {
  get: <T = any>(url: string) => request<T>('GET', url),
  post: <T = any>(url: string, body?: unknown) => request<T>('POST', url, body),
  patch: <T = any>(url: string, body: unknown) => request<T>('PATCH', url, body),
  put: <T = any>(url: string, body: unknown) => request<T>('PUT', url, body),
  delete: <T = any>(url: string, body?: unknown) => request<T>('DELETE', url, body),
};

export const query = (params: Record<string, unknown>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== '' && value !== undefined && value !== null) search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
};
