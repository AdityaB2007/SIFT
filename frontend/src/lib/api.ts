export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ||
  "http://127.0.0.1:8000";

export const AUTH_TOKEN_KEY = "sift_access_token";

export function authHeaders(
  token: string | null,
  extra?: HeadersInit
): HeadersInit {
  const headers = new Headers(extra);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return headers;
}

export function extractErrorMessage(data: unknown, fallback: string): string {
  if (data !== null && typeof data === "object" && "detail" in data) {
    const detail = (data as { detail: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0];
      if (
        first !== null &&
        typeof first === "object" &&
        "msg" in first &&
        typeof (first as { msg: unknown }).msg === "string"
      ) {
        return (first as { msg: string }).msg.replace(/^Value error,\s*/i, "");
      }
    }
  }
  return fallback;
}
