import { request } from "./request.js";

export const login = ({ email, password }) =>
  request("/api/auth/login", { method: "POST", body: { email, password } });

export const register = ({ email, password }) =>
  request("/api/auth/register", { method: "POST", body: { email, password } });

export const getMe = (signal) => request("/api/me", { signal });
