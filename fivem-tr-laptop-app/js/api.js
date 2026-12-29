const EMBED_TOKEN_KEY = "capone_nui_sid";

let onUnauthorizedCallback = null;
let memoryEmbedToken = "";

export function getApiBaseUrl() {
  const winBase = typeof window !== "undefined" && typeof window.CAPONE_API_BASE === "string"
    ? window.CAPONE_API_BASE.trim()
    : "";
  if (winBase) return winBase.replace(/\/+$/, "");

  if (typeof document !== "undefined") {
    const meta = document.querySelector('meta[name="capone-api-base"]');
    const content = meta?.getAttribute("content")?.trim() || "";
    if (content) return content.replace(/\/+$/, "");
  }
  return "";
}

export function resolveApiUrl(path) {
  const raw = String(path || "");
  if (/^https?:\/\//i.test(raw)) return raw;
  const base = getApiBaseUrl();
  if (!base) return raw;
  return raw.startsWith("/") ? `${base}${raw}` : `${base}/${raw}`;
}

export function getPublicOrigin() {
  const base = getApiBaseUrl();
  if (base) return base;
  return typeof window !== "undefined" ? window.location.origin : "";
}

export function isEmbeddedContext() {
  if (getApiBaseUrl()) return true;
  try {
    if (window.location.hostname.startsWith("cfx-nui-")) return true;
    if (window.self !== window.top) return true;
  } catch (_) {
    return true;
  }
  return window.location.pathname.startsWith("/laptop");
}

function getEmbedToken() {
  if (memoryEmbedToken) return memoryEmbedToken;
  try {
    const saved = window.localStorage.getItem(EMBED_TOKEN_KEY) || window.sessionStorage.getItem(EMBED_TOKEN_KEY) || "";
    if (saved) memoryEmbedToken = saved;
    return saved;
  } catch (_) {
    return memoryEmbedToken;
  }
}

function setEmbedToken(token) {
  memoryEmbedToken = token ? String(token).trim() : "";
  try {
    if (memoryEmbedToken) {
      window.sessionStorage.setItem(EMBED_TOKEN_KEY, memoryEmbedToken);
      window.localStorage.setItem(EMBED_TOKEN_KEY, memoryEmbedToken);
    } else {
      window.sessionStorage.removeItem(EMBED_TOKEN_KEY);
      window.localStorage.removeItem(EMBED_TOKEN_KEY);
    }
  } catch (_) {
    // Fallback em memória caso o CEF bloqueie storage
  }
}

export function clearEmbedToken() {
  setEmbedToken("");
}

export function setUnauthorizedHandler(fn) {
  onUnauthorizedCallback = fn;
}

export async function apiRequest(url, options = {}) {
  const { method = "GET", body, isFormData = false } = options;
  const embedded = isEmbeddedContext();
  const headers = {};

  if (embedded) {
    headers["X-Embed-Mode"] = "nui";
    const token = getEmbedToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  const fetchOptions = {
    method,
    credentials: getApiBaseUrl() ? "omit" : "include",
    headers
  };

  if (body !== undefined) {
    if (isFormData) {
      fetchOptions.body = body;
    } else {
      fetchOptions.headers["Content-Type"] = "application/json";
      fetchOptions.body = JSON.stringify(body);
    }
  }

  const finalUrl = resolveApiUrl(url);
  const res = await fetch(finalUrl, fetchOptions);
  let data = {};
  try {
    data = await res.json();
  } catch (_) {
    data = {};
  }

  if (res.ok) {
    const newToken = data && (data.token || data.embedToken);
    if (embedded && typeof newToken === "string" && newToken) {
      setEmbedToken(newToken);
    }
    if (url.includes("/api/auth/logout")) {
      clearEmbedToken();
    }
    return data;
  }

  if (res.status === 401) {
    clearEmbedToken();
    if (typeof onUnauthorizedCallback === "function" && !url.includes("/api/auth/login")) {
      onUnauthorizedCallback();
    }
  }

  const err = new Error(data.error || `Erro na requisição (${res.status})`);
  err.status = res.status;
  err.data = data;
  throw err;
}

export async function uploadImageFile(file) {
  const fd = new FormData();
  fd.append("image", file);
  const res = await apiRequest("/api/upload", {
    method: "POST",
    body: fd,
    isFormData: true
  });
  return res.url;
}
