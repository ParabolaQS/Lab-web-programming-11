import { request } from "./request.js";

export const listAuthors = (signal) => request("/api/authors", { signal });

export const getAuthor = (id, signal) =>
  request(`/api/authors/${encodeURIComponent(id)}`, { signal });

export const createAuthor = (body) =>
  request("/api/authors", { method: "POST", body });

export const patchAuthor = (id, body) =>
  request(`/api/authors/${encodeURIComponent(id)}`, { method: "PATCH", body });

export const deleteAuthor = (id) =>
  request(`/api/authors/${encodeURIComponent(id)}`, { method: "DELETE" });
