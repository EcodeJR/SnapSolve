let csrf;
let onExpired = () => {};
export const setExpired = (fn) => {
  onExpired = fn;
};
export const setCsrf = (value) => {
  csrf = value;
};
export async function api(path, method = "GET", body, signal) {
  const base = import.meta.env.VITE_API_BASE_URL || "/api";
  let response;
  try {
    response = await fetch(base + "/admin" + path, {
      method,
      credentials: "include",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
        : AbortSignal.timeout(30000),
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(csrf ? { "X-CSRF-Token": csrf } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(
      error.name === "TimeoutError"
        ? "The admin request timed out. Refresh activity before repeating an action; it may have completed."
        : "Unable to reach the admin API. Check your connection and deployment proxy.",
    );
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      "The admin API is unavailable. Check the deployment proxy.",
    );
  }
  if (!response.ok) {
    if (response.status === 401 && data.error?.code === "ADMIN_SESSION" && csrf)
      onExpired();
    const error = new Error(
      data.error?.message || "The request could not be completed.",
    );
    error.code = data.error?.code;
    throw error;
  }
  return data;
}
