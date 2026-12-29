let onUnauthorizedCallback = null;

export function setUnauthorizedHandler(fn) {
  onUnauthorizedCallback = fn;
}

export async function apiRequest(url, options = {}) {
  const { method = "GET", body, isFormData = false } = options;
  const fetchOptions = {
    method,
    credentials: "same-origin",
    headers: {}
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

  if (!res.ok) {
    if (res.status === 401 && typeof onUnauthorizedCallback === "function" && !url.includes("/api/auth/login")) {
      onUnauthorizedCallback();
    }
    const err = new Error(data.error || `Erro na requisição (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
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
