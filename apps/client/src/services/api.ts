type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

interface RequestOptions {
  method?: HttpMethod
  data?: Record<string, unknown>
  headers?: Record<string, string>
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    uni.request({
      url: `${API_BASE_URL}${path}`,
      method: options.method ?? 'GET',
      data: options.data,
      header: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      timeout: 10_000,
      withCredentials: true,
      success: (response) => {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data as T)
          return
        }

        const payload = response.data as { error?: string; retryAfter?: number } | null
        const error = new Error(payload?.error || `API request failed (${response.statusCode})`)
        Object.assign(error, { statusCode: response.statusCode, retryAfter: payload?.retryAfter })
        reject(error)
      },
      fail: reject,
    })
  })
}
