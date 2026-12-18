import axios from 'axios';
export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const api = axios.create({ baseURL: API_BASE, withCredentials: true, timeout: 65000 });
let csrf;
const retries = new Map();
const digestHex = async (bytes) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
export const setCsrf = (token) => {
  if (csrf !== token) retries.clear();
  csrf = token;
};
api.interceptors.request.use(async (config) => {
  if (csrf && !['get', 'head', 'options'].includes(config.method))
    config.headers['X-CSRF-Token'] = csrf;
  if (config.method === 'post' && !config.headers['Idempotency-Key']) {
    if (/\/(recognize|solve|tutor|generate|analyze|explain-back|ask)$/.test(config.url)) {
      const body =
        config.data instanceof FormData
          ? await Promise.all(
              [...config.data].map(async ([key, value]) => [
                key,
                value instanceof Blob ? await digestHex(await value.arrayBuffer()) : value,
              ]),
            )
          : config.data;
      const fingerprint = await digestHex(
        new TextEncoder().encode(JSON.stringify([config.url, body])),
      );
      config.retryFingerprint = fingerprint;
      const previous = retries.get(fingerprint),
        now = Date.now();
      const entry =
        previous && now - previous.at < 120000 ? previous : { key: crypto.randomUUID(), at: now };
      if (retries.size >= 50) retries.delete(retries.keys().next().value);
      retries.set(fingerprint, entry);
      config.headers['Idempotency-Key'] = entry.key;
    } else config.headers['Idempotency-Key'] = crypto.randomUUID();
  }
  return config;
});
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.data?.error?.code !== 'IN_PROGRESS')
      retries.delete(error.config?.retryFingerprint);
    const normalized = new Error(
      error.response?.data?.error?.message ||
        (error.code === 'ECONNABORTED'
          ? 'The request timed out. Your draft is still here; please retry.'
          : error.code === 'ERR_CANCELED'
            ? 'Request canceled.'
            : 'Unable to reach SnapSolve. Check your connection and retry.'),
    );
    normalized.status = error.response?.status;
    normalized.code = error.response?.data?.error?.code || error.code;
    normalized.requestId = error.response?.data?.error?.requestId;
    if (normalized.status === 401 && normalized.code === 'SESSION_EXPIRED')
      window.dispatchEvent(new Event('snapsolve:expired'));
    return Promise.reject(normalized);
  },
);
export const get = async (path, config) => (await api.get(path, config)).data;
export const post = async (path, body, config) => (await api.post(path, body, config)).data;
export const patch = async (path, body) => (await api.patch(path, body)).data;
export const remove = async (path, body) => (await api.delete(path, { data: body })).data;
export default api;
