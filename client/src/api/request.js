const BASE = (import.meta.env.VITE_API_URL || "http://localhost:3000").replace(
  /\/$/,
  "",
);

let authToken = null;
let unauthorizedHandler = null;

export function setAuthToken(token) {
  authToken = token || null;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === "function" ? handler : null;
}

export class ApiError extends Error {
  constructor(message, { status, details = [] } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export async function requestWithMeta(
  path,
  { method = "GET", body, signal } = {},
) {
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const sentToken = authToken;
  if (sentToken) {
    headers.Authorization = `Bearer ${sentToken}`;
  }

  const response = await fetch(`${BASE}${path}`, {
    method,
    signal,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (response.status === 401 && sentToken && unauthorizedHandler) {
    unauthorizedHandler();
  }

  if (response.status === 204) {
    return { data: null, headers: response.headers, status: response.status };
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(
      `The API returned an unreadable response (HTTP ${response.status}).`,
      { status: response.status },
    );
  }

  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed (HTTP ${response.status}).`,
      {
        status: response.status,
        details: Array.isArray(data?.details) ? data.details : [],
      },
    );
  }

  return { data, headers: response.headers, status: response.status };
}

export async function request(path, options) {
  const { data } = await requestWithMeta(path, options);
  return data;
}
