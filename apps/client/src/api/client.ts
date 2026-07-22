import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  withCredentials: true,
});

export function getApiOrigin() {
  const base = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
  return base.replace(/\/api\/?$/, "");
}

export function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) return String(error.response?.data?.message || error.message);
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

export async function downloadWithCredentials(path: string, filename: string) {
  const base = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}

export function openApiResource(path: string) {
  const base = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
  window.open(`${base}${path.startsWith("/") ? path : `/${path}`}`, "_blank", "noopener,noreferrer");
}
