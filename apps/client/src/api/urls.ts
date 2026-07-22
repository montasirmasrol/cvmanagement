export function apiOrigin() {
  const base = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
  return base.replace(/\/api\/?$/, "");
}

export function socketUrl() {
  return import.meta.env.VITE_SOCKET_URL || apiOrigin();
}
