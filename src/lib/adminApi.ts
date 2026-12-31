// Relative path — the frontend and API are always same-origin (Vite's dev
// proxy forwards /api to the backend locally; in production they're served
// by the same combined Express process). No env var needed, and it can't
// silently point at the wrong host the way an absolute URL fallback did.
async function request(path: string, options: RequestInit = {}) {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: options.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`)
  return data
}

export const adminApi = {
  listProducts: () => request('/admin/products'),
  createProduct: (body: unknown) => request('/admin/products', { method: 'POST', body: JSON.stringify(body) }),
  updateProduct: (id: string, body: unknown) =>
    request(`/admin/products/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteProduct: (id: string) => request(`/admin/products/${id}`, { method: 'DELETE' }),
  listOrders: () => request('/admin/orders'),
  listCustomers: () => request('/admin/customers'),
  listReviews: () => request('/admin/reviews'),
  setReviewStatus: (id: string, status: string) => request(`/admin/reviews/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteReview: (id: string) => request(`/admin/reviews/${id}`, { method: 'DELETE' }),
  listNewsletter: () => request('/admin/newsletter'),
  resendVerification: (id: string) => request(`/admin/customers/${id}/resend-verification`, { method: 'POST' }),
  getTraffic: (period: string, excludeInternal = true) =>
    request(`/admin/traffic?period=${encodeURIComponent(period)}&excludeInternal=${excludeInternal}`),
  updateOrder: (id: string, body: { fulfillmentStatus?: string; trackingNumber?: string; trackingUrl?: string }) =>
    request(`/admin/orders/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  getMerchandising: () => request('/admin/merchandising'),
  saveMerchandising: (body: unknown) => request('/admin/merchandising', { method: 'PUT', body: JSON.stringify(body) }),
  listCategories: () => request('/admin/categories'),
  createCategory: (body: { name: string; parentId?: string | null }) =>
    request('/admin/categories', { method: 'POST', body: JSON.stringify(body) }),
  updateCategory: (id: string, body: { name?: string; parentId?: string | null }) =>
    request(`/admin/categories/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCategory: (id: string) => request(`/admin/categories/${id}`, { method: 'DELETE' }),
  uploadVideo: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request('/admin/upload-video', { method: 'POST', body: form })
  },
  uploadImage: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request('/admin/upload', { method: 'POST', body: form })
  },
}
