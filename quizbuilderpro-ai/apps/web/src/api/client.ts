export const API_BASE = import.meta.env.VITE_API_BASE || "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText}${text ? ": " + text : ""}`);
  }
  if (res.status === 204) return undefined as unknown as T;
  return (await res.json()) as T;
}

export const api = {
  // Quizzes
  listQuizzes: () => request<any[]>("/quizzes"),
  getQuiz: (id: string) => request<any>(`/quizzes/${id}`),
  createQuiz: (body: { title: string; description?: string; documentId?: string }) =>
    request<any>(`/quizzes`, { method: "POST", body: JSON.stringify(body) }),
  publishQuiz: (id: string) => request<any>(`/quizzes/${id}/publish`, { method: "POST" }),
  unpublishQuiz: (id: string) => request<any>(`/quizzes/${id}/unpublish`, { method: "POST" }),

  // Questions
  listQuestions: (quizId: string) => request<any[]>(`/quizzes/${quizId}/questions`),
  patchQuestion: (id: string, body: any) => request<any>(`/questions/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  reorderQuestion: (id: string, orderIndex: number) => request<void>(`/questions/${id}/order`, { method: "PATCH", body: JSON.stringify({ orderIndex }) }),

  // Public runner
  getPublicQuiz: (username: string, slug: string) => request<any>(`/public/quizzes/@${username}/${slug}`),
  getPublicQuestions: (username: string, slug: string) => request<any>(`/public/quizzes/@${username}/${slug}/questions?page=1&pageSize=100`),
  createPublicResponse: (username: string, slug: string) => request<any>(`/public/quizzes/@${username}/${slug}/responses`, { method: "POST" }),
  submitAnswer: (responseId: string, body: any) => request<any>(`/public/responses/${responseId}/items`, { method: "POST", body: JSON.stringify(body) }),
  completeResponse: (responseId: string) => request<any>(`/public/responses/${responseId}/complete`, { method: "POST" }),
};
