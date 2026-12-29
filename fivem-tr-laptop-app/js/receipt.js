import { apiRequest, getPublicOrigin } from "./api.js";
import { showToast, refreshIcons } from "./utils.js";
import { renderReceiptToImage } from "./receipt-image.js";

let currentReceiptOrder = null;
let currentReceiptBlob = null;
let currentReceiptDataUrl = "";
let currentDirectImageUrl = "";
let uploadPromise = null;
let currentOnViewOrder = null;
let animationTimer = null;

function getReceiptShareUrl(order) {
  const token = order.shareToken || String(order.orderNumber || order.id).replace(/[^0-9a-zA-Z_-]/g, "");
  return `${getPublicOrigin()}/comprovante/${encodeURIComponent(token)}`;
}

function getDirectImageUrl(order) {
  const token = order.shareToken || String(order.orderNumber || order.id).replace(/[^0-9a-zA-Z_-]/g, "");
  return `${getPublicOrigin()}/img/${encodeURIComponent(token)}.png`;
}

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {
    // fallback abaixo
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch (_) {
    return false;
  }
}

function triggerImageDownload(order, dataUrl) {
  if (!dataUrl) return;
  const cleanNum = String(order?.orderNumber || order?.id || "pedido").replace(/[^0-9a-zA-Z_-]/g, "");
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `Comprovante_Capone_${cleanNum}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function showShareBox(url, titleText) {
  const shareBox = document.getElementById("receipt-share-box");
  const titleEl = document.getElementById("receipt-share-title");
  const urlInput = document.getElementById("receipt-share-url");
  const openLink = document.getElementById("receipt-share-open");

  if (titleEl && titleText) titleEl.textContent = titleText;
  if (urlInput) urlInput.value = url;
  if (openLink) openLink.href = url;
  if (shareBox) {
    shareBox.classList.remove("hidden");
    refreshIcons();
  }
}

export async function syncReceiptImageToServer(order, preRenderedDataUrl = "") {
  if (!order || !order.id || order.status === "RASCUNHO") return "";

  let dataUrl = preRenderedDataUrl;
  if (!dataUrl) {
    const rendered = await renderReceiptToImage(order);
    dataUrl = rendered.dataUrl;
  }

  const res = await apiRequest(`/api/orders/${order.id}/receipt-image`, {
    method: "PUT",
    body: { imageDataUrl: dataUrl }
  });

  if (res?.shareToken) {
    order.shareToken = res.shareToken;
  }
  if (res?.imagePath) {
    return `${getPublicOrigin()}${res.imagePath}`;
  }
  return res?.imageUrl || getDirectImageUrl(order);
}

async function copyDirectReceiptImageUrl() {
  if (!currentReceiptOrder || !currentReceiptDataUrl) {
    showToast("Aguarde a imagem do comprovante terminar de gerar.", "warning");
    return;
  }

  const btn = document.getElementById("btn-receipt-copy-image");
  const originalHtml = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>GERANDO LINK .PNG...</span>`;
  }

  try {
    let directUrl = currentDirectImageUrl;
    if (!directUrl && uploadPromise) {
      directUrl = await uploadPromise;
    }
    if (!directUrl) {
      directUrl = await syncReceiptImageToServer(currentReceiptOrder, currentReceiptDataUrl);
      currentDirectImageUrl = directUrl;
    }

    const copied = await copyTextSafe(directUrl);
    showShareBox(directUrl, "Link direto da imagem (.png) copiado!");

    if (copied) {
      showToast("Link direto da imagem (.png) copiado! Cole no FiveM ou Discord.", "success");
    } else {
      showToast("Link .png gerado abaixo! Copie o endereço exibido.", "info");
      const urlInput = document.getElementById("receipt-share-url");
      urlInput?.focus();
      urlInput?.select();
    }
  } catch (err) {
    console.error("Erro ao hospedar imagem PNG do comprovante:", err);
    showToast(err?.message || "Erro ao gerar URL direta da imagem.", "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
      refreshIcons();
    }
  }
}

async function shareReceiptLink(order) {
  const shareUrl = getReceiptShareUrl(order);
  showShareBox(shareUrl, "Link /comprovante copiado!");

  const copied = await copyTextSafe(shareUrl);
  if (copied) {
    showToast("Link /comprovante copiado!", "success");
  } else {
    showToast("Link gerado abaixo!", "info");
    const urlInput = document.getElementById("receipt-share-url");
    urlInput?.focus();
    urlInput?.select();
  }
}

export function initReceiptControls() {
  document.getElementById("btn-receipt-copy-image")?.addEventListener("click", () => {
    copyDirectReceiptImageUrl();
  });

  document.getElementById("btn-receipt-download-image")?.addEventListener("click", () => {
    if (currentReceiptOrder && currentReceiptDataUrl) {
      triggerImageDownload(currentReceiptOrder, currentReceiptDataUrl);
      showToast("Imagem do comprovante salva!", "success");
    }
  });

  document.getElementById("btn-receipt-share")?.addEventListener("click", () => {
    if (currentReceiptOrder) shareReceiptLink(currentReceiptOrder);
  });

  document.getElementById("btn-copy-share-url")?.addEventListener("click", async () => {
    const urlInput = document.getElementById("receipt-share-url");
    if (!urlInput || !urlInput.value) return;
    const copied = await copyTextSafe(urlInput.value);
    if (copied) showToast("Link copiado novamente!", "success");
  });

  document.getElementById("btn-receipt-view-order")?.addEventListener("click", () => {
    if (!currentReceiptOrder) return;
    const orderId = currentReceiptOrder.id;
    document.getElementById("receipt-modal")?.classList.add("hidden");
    if (typeof currentOnViewOrder === "function") {
      currentOnViewOrder(orderId);
    }
  });
}

export async function openReceiptModal(order, { animate = true, onViewOrder = null } = {}) {
  currentReceiptOrder = order;
  currentOnViewOrder = onViewOrder;
  currentReceiptBlob = null;
  currentReceiptDataUrl = "";
  currentDirectImageUrl = "";
  uploadPromise = null;

  const modal = document.getElementById("receipt-modal");
  const imgWrap = document.getElementById("receipt-image-wrap");
  const imgEl = document.getElementById("receipt-rendered-img");
  const led = document.getElementById("printer-led");
  const statusText = document.getElementById("printer-status-text");
  const scanBeam = document.getElementById("printer-scan-beam");
  const actions = document.getElementById("receipt-actions");
  const shareBox = document.getElementById("receipt-share-box");

  if (!modal || !imgWrap || !imgEl) return;
  if (animationTimer) clearTimeout(animationTimer);
  shareBox?.classList.add("hidden");

  modal.classList.remove("hidden");
  actions?.classList.add("opacity-0", "pointer-events-none");
  led?.classList.remove("done");
  led?.classList.add("printing");
  scanBeam?.classList.add("active");
  if (statusText) {
    statusText.textContent = "Imprimindo comprovante...";
    statusText.className = "text-[11px] font-mono font-semibold uppercase tracking-widest text-red-400";
  }

  try {
    const { blob, dataUrl } = await renderReceiptToImage(order);
    currentReceiptBlob = blob;
    currentReceiptDataUrl = dataUrl;
    imgEl.src = dataUrl;

    // Já hospeda a imagem PNG no domínio em segundo plano durante a animação da impressora
    uploadPromise = syncReceiptImageToServer(order, dataUrl)
      .then((url) => {
        currentDirectImageUrl = url;
        return url;
      })
      .catch((err) => {
        console.warn("Falha no pré-envio da imagem PNG:", err);
        return "";
      });
  } catch (err) {
    console.error("Erro ao gerar imagem do comprovante:", err);
    showToast("Não foi possível gerar a imagem do comprovante.", "error");
    return;
  }

  imgWrap.classList.remove("animating");
  void imgWrap.offsetWidth;
  refreshIcons();

  if (animate) {
    imgWrap.classList.add("animating");
    animationTimer = setTimeout(() => {
      led?.classList.remove("printing");
      led?.classList.add("done");
      scanBeam?.classList.remove("active");
      if (statusText) {
        statusText.textContent = "Comprovante emitido (Imagem PNG)";
        statusText.className = "text-[11px] font-mono font-semibold uppercase tracking-widest text-emerald-400";
      }
      actions?.classList.remove("opacity-0", "pointer-events-none");
    }, 1850);
  } else {
    led?.classList.remove("printing");
    led?.classList.add("done");
    scanBeam?.classList.remove("active");
    if (statusText) {
      statusText.textContent = "Comprovante oficial (Imagem PNG)";
      statusText.className = "text-[11px] font-mono font-semibold uppercase tracking-widest text-emerald-400";
    }
    actions?.classList.remove("opacity-0", "pointer-events-none");
  }
}
