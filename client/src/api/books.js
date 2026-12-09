import { request, requestWithMeta } from "./request.js";

export async function listBooks(filters, signal) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== "" && value !== null && value !== undefined) {
      query.set(key, String(value));
    }
  }
  const qs = query.toString();
  const { data, headers } = await requestWithMeta(
    `/api/books${qs ? `?${qs}` : ""}`,
    { signal },
  );
  const rawTotal = headers.get("X-Total-Count");
  const total = rawTotal !== null ? Number(rawTotal) : data.length;
  return { items: data, total: Number.isFinite(total) ? total : data.length };
}

export const getBook = (id, signal) =>
  request(`/api/books/${encodeURIComponent(id)}`, { signal });

export const getStats = (signal) => request("/api/stats", { signal });

export const createBook = (body) =>
  request("/api/books", { method: "POST", body });

export const replaceBook = (id, body) =>
  request(`/api/books/${encodeURIComponent(id)}`, { method: "PUT", body });

export const patchBook = (id, body) =>
  request(`/api/books/${encodeURIComponent(id)}`, { method: "PATCH", body });

export const deleteBook = (id) =>
  request(`/api/books/${encodeURIComponent(id)}`, { method: "DELETE" });
