import { getAccessToken, getRefreshToken, createSession, clearSession } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/constants";
import type { ApiResponse, AuthPayload, AuthUser, LoginRequest, RegisterRequest } from "@/lib/types";

type ApiFetchOptions = RequestInit & {
  auth?: boolean;
  retryOnAuthError?: boolean;
};

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as ApiResponse<T>;

  if (!response.ok || !payload.success || payload.data === undefined) {
    throw new Error(payload.message || "Request failed.");
  }

  return payload.data;
}

async function refreshAccessToken() {
  const refreshToken = getRefreshToken();

  if (!refreshToken) {
    clearSession();
    return null;
  }

  const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ refreshToken }),
  });

  const refreshed = await parseResponse<{ accessToken: string; refreshToken: string }>(response);
  createSession(refreshed.accessToken, refreshed.refreshToken);
  return refreshed.accessToken;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { auth = false, retryOnAuthError = true, headers, ...rest } = options;
  const token = auth ? getAccessToken() : null;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  if (response.status === 401 && auth && retryOnAuthError) {
    const nextAccessToken = await refreshAccessToken();

    if (nextAccessToken) {
      return apiFetch<T>(path, {
        ...options,
        retryOnAuthError: false,
      });
    }
  }

  return parseResponse<T>(response);
}

export function loginUser(payload: LoginRequest) {
  return apiFetch<AuthPayload>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function registerUser(payload: RegisterRequest) {
  return apiFetch<AuthPayload>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getCurrentUser() {
  return apiFetch<AuthUser>("/auth/me", {
    auth: true,
    method: "GET",
  });
}