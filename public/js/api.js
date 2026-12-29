const EMBED_TOKEN_KEY = "capone_iframe_sid";

let onUnauthorizedCallback = null;
let memoryEmbedToken = "";

export function isEmbeddedContext() {
  try {
    if (window.self !== window.top) return true;
  } catch (_) {
    // Em iframes cross-origin (ex.: cfx-nui-tr_laptop), acessar window.top pode lançar SecurityError
    return true;
  }
  return window.location.pathname.startsWith("/laptop");
}

function getEmbedToken() {
  if (memoryEmbedToken) return memoryEmbedToken;
  try {
    const saved = window.sessionStorage.getItem(EMBED_TOKEN_KEY) || "";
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
    } else {
      window.sessionStorage.removeItem(EMBED_TOKEN_KEY);
    }
  } catch (_) {
    // Fallback em memória caso o CEF bloqueie sessionStorage dentro do iframe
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
    headers["X-Embed-Mode"] = "iframe";
    const token = getEmbedToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  const fetchOptions = {
    method,
    credentials: "include",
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

  const res = await fetch(url, fetchOptions);
  let data = {};
  try {
    data = await res.json();
  } catch (_) {
    data = {};
  }

  if (res.ok) {
    if (embedded && data && typeof data.embedToken === "string" && data.embedToken) {
      setEmbedToken(data.embedToken);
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
