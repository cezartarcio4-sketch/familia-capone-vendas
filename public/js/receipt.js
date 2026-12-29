import { showToast, refreshIcons } from "./utils.js";
import { renderReceiptToImage } from "./receipt-image.js";

let currentReceiptOrder = null;
let currentReceiptBlob = null;
let currentReceiptDataUrl = "";
let currentOnViewOrder = null;
let animationTimer = null;

function getReceiptShareUrl(order) {
  const token = order.shareToken || String(order.orderNumber || order.id).replace(/[^0-9a-zA-Z_-]/g, "");
  return `${window.location.origin}/comprovante/${encodeURIComponent(token)}`;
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

async function copyReceiptImage() {
  if (!currentReceiptBlob || !currentReceiptOrder) {
    showToast("Aguarde a imagem do comprovante terminar de gerar.", "warning");
    return;
  }

  try {
    if (navigator.clipboard && typeof window.ClipboardItem === "function") {
      const item = new window.ClipboardItem({ "image/png": currentReceiptBlob });
      await navigator.clipboard.write([item]);
      showToast("Imagem do comprovante copiada! Agora é só colar (Ctrl+V) no FiveM ou Discord.", "success");
      return;
    }
  } catch (err) {
    console.warn("Clipboard de imagem indisponível, baixando PNG:", err);
  }

  // Fallback para navegadores móveis sem suporte a ClipboardItem de imagem
  triggerImageDownload(currentReceiptOrder, currentReceiptDataUrl);
  showToast("Seu navegador não permite copiar imagem direto — o PNG foi salvo para você enviar!", "info");
}

async function shareReceiptLink(order) {
  const shareUrl = getReceiptShareUrl(order);
  const shareBox = document.getElementById("receipt-share-box");
  const urlInput = document.getElementById("receipt-share-url");
  const openLink = document.getElementById("receipt-share-open");

  if (urlInput) urlInput.value = shareUrl;
  if (openLink) openLink.href = shareUrl;
  if (shareBox) {
    shareBox.classList.remove("hidden");
    refreshIcons();
  }

  const copied = await copyTextSafe(shareUrl);
  if (copied) {
    showToast("Link /comprovante copiado!", "success");
  } else {
    showToast("Link gerado abaixo!", "info");
    urlInput?.focus();
    urlInput?.select();
  }
}

export function initReceiptControls() {
  document.getElementById("btn-receipt-copy-image")?.addEventListener("click", () => {
    copyReceiptImage();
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
    statusText.textContent = "Gerando comprovante em imagem...";
    statusText.className = "text-[11px] font-mono font-semibold uppercase tracking-widest text-red-400";
  }

  try {
    const { blob, dataUrl } = await renderReceiptToImage(order);
    currentReceiptBlob = blob;
    currentReceiptDataUrl = dataUrl;
    imgEl.src = dataUrl;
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
        statusText.textContent = "Comprovante pronto (Imagem PNG)";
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
