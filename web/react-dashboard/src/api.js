const API = window.location.origin;

export async function api(path) {
  const token = localStorage.getItem("fg_token") || "";
  const response = await fetch(API + path, {
    headers: token ? { Authorization: "Bearer " + token } : {}
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    localStorage.removeItem("fg_token");
    localStorage.removeItem("fg_refresh");
    window.location.replace("/login.html");
    throw new Error("Session expired. Sign in again.");
  }
  if (!response.ok) throw new Error(data.detail || data.message || "Request failed");
  return data;
}
