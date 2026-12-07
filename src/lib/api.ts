/**
 * Base URL for the Express API.
 * - Local: talk to the API directly on :3001 (avoids Vite proxy issues).
 * - Hosted: set VITE_API_BASE to your API origin, e.g. https://api.example.com
 */
const fromEnv = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, "")

export const API_BASE =
  fromEnv && fromEnv.length > 0
    ? fromEnv
    : import.meta.env.DEV
      ? "http://localhost:3001"
      : ""

export function apiUrl(path: string) {
  const p = path.startsWith("/") ? path : `/${path}`
  return `${API_BASE}${p}`
}
