const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isFormData = init.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((init.headers as Record<string, string>) ?? {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code: string | undefined;
    try {
      const data = (await res.json()) as {
        error?: string | { formErrors?: string[]; fieldErrors?: Record<string, string[]> };
        code?: string;
      };
      if (typeof data.error === 'string') {
        message = data.error;
      } else if (data.error && typeof data.error === 'object') {
        const parts = [
          ...(data.error.formErrors ?? []),
          ...Object.entries(data.error.fieldErrors ?? {}).map(
            ([k, v]) => `${k}: ${(v ?? []).join(', ')}`,
          ),
        ].filter(Boolean);
        if (parts.length > 0) message = parts.join(' | ');
      }
      code = data.code;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(message, res.status, code);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('text/csv')) {
    return (await res.text()) as unknown as T;
  }
  return (await res.json()) as T;
}

export { API_BASE };
