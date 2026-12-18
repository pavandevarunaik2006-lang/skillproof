/**
 * Thin fetch wrapper for the Spring Boot API (/api/v1). The browser talks only to the
 * backend; the AI service is never reachable from here.
 */

const TOKEN_KEY = "sp-token";

export class ApiError extends Error {
  constructor(
    public status: number,
    public problemType: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token: string) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  // FormData (uploads) sets its own multipart Content-Type with the boundary.
  if (typeof init.body === "string" && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = tokenStore.get();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`/api/v1${path}`, { ...init, headers });
  if (response.status === 204) return undefined as T;

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const type = typeof body.type === "string" ? body.type.split("/").pop() : undefined;
    throw new ApiError(response.status, type, body.detail ?? body.title ?? `Request failed (${response.status})`);
  }
  return body as T;
}

export type Role = "STUDENT" | "FACULTY" | "ADMIN";

export interface UserView {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface TokenResponse {
  accessToken: string;
  tokenType: string;
  expiresInSeconds: number;
  user: UserView;
}

export interface MeResponse {
  user: UserView;
  consentGranted: boolean;
  consentVersion: string;
}

export interface ConsentStatus {
  version: string;
  scope: string;
  granted: boolean;
}

/**
 * Multipart upload with real progress. fetch() cannot report upload progress, so this uses
 * XMLHttpRequest; onProgress receives the fraction of bytes the browser has sent (0 to 1).
 */
export function apiUpload<T>(path: string, form: FormData, onProgress?: (fraction: number) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/v1${path}`);
    const token = tokenStore.get();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new ApiError(0, undefined, "The upload did not reach the server. Check your connection and try again."));
    xhr.onload = () => {
      let body: Record<string, unknown> = {};
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        body = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(body as T);
      const type = typeof body.type === "string" ? body.type.split("/").pop() : undefined;
      const message = (body.detail ?? body.title ?? `Request failed (${xhr.status})`) as string;
      reject(new ApiError(xhr.status, type, message));
    };
    xhr.send(form);
  });
}
