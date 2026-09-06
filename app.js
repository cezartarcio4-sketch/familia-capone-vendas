import {
  db_checkPassword,
  db_addPassword,
  db_getPasswords,
  db_deletePassword,
  db_updatePassword,
  db_addMeta,
  db_getMetas,
  db_deleteMeta,
  db_clearAllMetas,
  db_getRanking,
  db_getFarmInfo,
  db_saveFarmInfo,
  db_deleteFarmInfo,
  db_getProducts,
  db_addProduct,
  db_deleteProduct,
  db_getMaterials,
  db_addMaterial,
  db_deleteMaterial,
  db_getOrders,
  db_addOrder,
  db_updateOrderStatus,
  db_deleteOrder,
  db_getWeeklyGoal,
  db_saveWeeklyGoal
} from "./db.js";

// ==========================================
// CONSTANTES GLOBAIS E TRATAMENTO DE IMAGENS
// ==========================================
const DEFAULT_AVATAR = "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png";
const SVG_AVATAR_FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ccircle cx='32' cy='32' r='32' fill='%23052e16'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%2322c55e'/%3E%3Cpath d='M14 54c0-9.94 8.06-18 18-18s18 8.06 18 18' fill='%2315803d'/%3E%3C/svg%3E";

function getSafeAvatarUrl(url) {
  if (!url || typeof url !== "string") return DEFAULT_AVATAR;
  const trimmed = url.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined" || trimmed === "none") {
    return DEFAULT_AVATAR;
  }
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("data:image/")) {
    return DEFAULT_AVATAR;
  }
  return trimmed;
}

window.handleImageError = function(img) {
  if (!img) return;
  if (img.src !== DEFAULT_AVATAR) {
    img.src = DEFAULT_AVATAR;
  } else {
    img.src = SVG_AVATAR_FALLBACK;
  }
};

// ==========================================
// ESTADO DA APLICAÇÃO
// ==========================================
const state = {
  authenticated: false,
  role: null, // 'member' ou 'admin'
  activeAdminTab: false,
  currentPassword: "", // Senha usada no login atual
  charName: "",
  charId: "",
  charImage: "",
  userDbId: ""
};

// ==========================================
// ELEMENTOS DO DOM
// ==========================================

// Login
const loginScreen = document.getElementById("login-screen");
const loginForm = document.getElementById("login-form");
const passwordInput = document.getElementById("password-input");
const togglePasswordVisibility = document.getElementById("toggle-password-visibility");
const passwordEyeIcon = document.getElementById("password-eye-icon");
const loginError = document.getElementById("login-error");

// Dashboard Header (Perfil do Personagem)
const dashboard = document.getElementById("dashboard");
const userBadge = document.getElementById("user-badge");
const headerCharPhoto = document.getElementById("header-char-photo");
const headerCharName = document.getElementById("header-char-name");
const headerCharId = document.getElementById("header-char-id");

const btnToggleAdminPanel = document.getElementById("btn-toggle-admin-panel");
const btnAdminText = document.getElementById("btn-admin-text");
const btnLogout = document.getElementById("btn-logout");
const adminPanel = document.getElementById("admin-panel");

// Modal Registrar Meta
const metaModal = document.getElementById("meta-modal");
const btnOpenMetaModal = document.getElementById("btn-open-meta-modal");
const btnCloseMetaModal = document.getElementById("btn-close-meta-modal");
const btnCancelMeta = document.getElementById("btn-cancel-meta");
const metaForm = document.getElementById("meta-registration-form");
const metaProductSelect = document.getElementById("meta-product");
const metaProductGroupProducts = document.getElementById("meta-product-group-products");
const metaProductGroupMaterials = document.getElementById("meta-product-group-materials");
const metaCustomProductContainer = document.getElementById("meta-custom-product-container");
const metaCustomProductInput = document.getElementById("meta-custom-product");
const metaDateInput = document.getElementById("meta-date");
const metaPhotoInput = document.getElementById("meta-photo");

// Admin - Gerenciamento de Senhas
const adminPasswordForm = document.getElementById("admin-password-form");
const adminNewPass = document.getElementById("admin-new-pass");
const adminNewCharId = document.getElementById("admin-new-char-id");
const adminNewCharName = document.getElementById("admin-new-char-name");
const adminNewCharImage = document.getElementById("admin-new-char-image");
const adminPassRole = document.getElementById("admin-pass-role");
const adminUsersListTbody = document.getElementById("admin-users-list-tbody");

// Modal Editar Usuário
const editUserModal = document.getElementById("edit-user-modal");
const editUserForm = document.getElementById("edit-user-form");
const editUserDbId = document.getElementById("edit-user-db-id");
const editUserPass = document.getElementById("edit-user-pass");
const editUserCharId = document.getElementById("edit-user-char-id");
const editUserCharName = document.getElementById("edit-user-char-name");
const editUserCharImage = document.getElementById("edit-user-char-image");
const editUserRole = document.getElementById("edit-user-role");
const btnCloseEditUserModal = document.getElementById("btn-close-edit-user-modal");
const btnCancelEditUser = document.getElementById("btn-cancel-edit-user");

// Admin - Registrar Pedido
const adminOrderForm = document.getElementById("admin-order-form");
const adminOrderFac = document.getElementById("admin-order-fac");
const adminOrderDate = document.getElementById("admin-order-date");
const adminOrderStatusSelect = document.getElementById("admin-order-status-select");
const adminOrderItemsContainer = document.getElementById("admin-order-items-container");
const btnAddOrderItem = document.getElementById("btn-add-order-item");
const adminOrderTotalPreview = document.getElementById("admin-order-total-preview");
const orderItemsCountBadge = document.getElementById("order-items-count-badge");

// Modal Recibo do Pedido Registrado com Soma Total
const orderReceiptModal = document.getElementById("order-receipt-modal");
const btnCloseReceiptModal = document.getElementById("btn-close-receipt-modal");
const btnConfirmReceipt = document.getElementById("btn-confirm-receipt");
const receiptFacName = document.getElementById("receipt-fac-name");
const receiptDate = document.getElementById("receipt-date");
const receiptStatusBadge = document.getElementById("receipt-status-badge");
const receiptItemsTbody = document.getElementById("receipt-items-tbody");
const receiptTotalItemsCount = document.getElementById("receipt-total-items-count");
const receiptTotalPrice = document.getElementById("receipt-total-price");

// Admin - Configuração de Meta Semanal
const adminWeeklyGoalForm = document.getElementById("admin-weekly-goal-form");
const adminWeeklyIcon = document.getElementById("admin-weekly-icon");
const adminWeeklyPrize = document.getElementById("admin-weekly-prize");
const adminWeeklyValue = document.getElementById("admin-weekly-value");
const adminWeeklyProd1 = document.getElementById("admin-weekly-prod-1");
const adminWeeklyQty1 = document.getElementById("admin-weekly-qty-1");
const adminWeeklyProd2 = document.getElementById("admin-weekly-prod-2");
const adminWeeklyQty2 = document.getElementById("admin-weekly-qty-2");

// Membro - Visualização do Prêmio da Semana
const weeklyPrizeIconContainer = document.getElementById("weekly-prize-icon-container");
const weeklyPrizeName = document.getElementById("weekly-prize-name");
const weeklyPrizeValue = document.getElementById("weekly-prize-value");
const weeklyGoalProd1 = document.getElementById("weekly-goal-prod-1");
const weeklyGoalQty1 = document.getElementById("weekly-goal-qty-1");
const weeklyGoalProd2 = document.getElementById("weekly-goal-prod-2");
const weeklyGoalQty2 = document.getElementById("weekly-goal-qty-2");

// Membro - Popup Tabela de Preços (Armas)
const priceTableModal = document.getElementById("price-table-modal");
const btnOpenPriceModal = document.getElementById("btn-open-price-modal");
const btnClosePriceModal = document.getElementById("btn-close-price-modal");
const btnClosePriceModalBottom = document.getElementById("btn-close-price-modal-bottom");
const priceTableBody = document.getElementById("price-table-body");

// Membro - Popup Salário Semanal
const salaryModal = document.getElementById("salary-modal");
const btnOpenSalaryModal = document.getElementById("btn-open-salary-modal");
const btnCloseSalaryModal = document.getElementById("btn-close-salary-modal");
const btnCloseSalaryModalBottom = document.getElementById("btn-close-salary-modal-bottom");

// Admin - Catálogo (Adicionar Produtos e Materiais)
const adminProductAddForm = document.getElementById("admin-product-add-form");
const adminNewProductName = document.getElementById("admin-new-product-name");
const adminProductsList = document.getElementById("admin-products-list");

const adminMaterialAddForm = document.getElementById("admin-material-add-form");
const adminNewMaterialName = document.getElementById("admin-new-material-name");
const adminMaterialsList = document.getElementById("admin-materials-list");

// Admin - Armas / Preços
const adminFarmForm = document.getElementById("admin-farm-form");
const adminFarmId = document.getElementById("admin-farm-id");
const adminFarmTitle = document.getElementById("admin-farm-title");
const adminFarmPrice = document.getElementById("admin-farm-price");
const adminFarmDiff = document.getElementById("admin-farm-diff");
const adminFarmDesc = document.getElementById("admin-farm-desc");
const adminFarmCancel = document.getElementById("admin-farm-cancel");
const adminFarmSubmit = document.getElementById("admin-farm-submit");
const adminFarmTableBody = document.getElementById("admin-farm-table-body");

// Admin - Monitoramento de Envios
const adminAllMetasFeed = document.getElementById("admin-all-metas-feed");

// Admin - Reset
const btnDangerClearMetas = document.getElementById("btn-danger-clear-metas");

// Membro / Visualizações de Dados
const podiumContainer = document.getElementById("podium-container");
const rankingTableBody = document.getElementById("ranking-table-body");
const ordersTableBody = document.getElementById("orders-table-body");
const metasFeed = document.getElementById("metas-feed");

// ==========================================
// SISTEMA CUSTOMIZADO: TOASTS & DIALOGS
// ==========================================

function showToast(message, type = "success") {
  const toastContainer = document.getElementById("toast-container");
  if (!toastContainer) return;

  const toast = document.createElement("div");
  toast.className = `pointer-events-auto p-3 rounded shadow-xl flex items-center gap-2 border text-xs md:text-sm font-semibold animate-fade-in transition-all duration-300 transform translate-y-2 opacity-0 bg-mafia-dark/95 w-full max-w-[280px] md:max-w-xs`;
  
  let icon = `<i class="fa-solid fa-circle-check text-mafia-greenLight"></i>`;
  if (type === "error") {
    toast.className += " border-red-900 text-red-400";
    icon = `<i class="fa-solid fa-circle-exclamation text-red-500"></i>`;
  } else {
    toast.className += " border-mafia-green/30 text-gray-200";
  }

  toast.innerHTML = `
    ${icon}
    <span class="flex-1 text-left">${message}</span>
  `;

  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.remove("translate-y-2", "opacity-0");
  }, 10);

  setTimeout(() => {
    toast.classList.add("translate-y-2", "opacity-0");
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, 3200);
}

function showConfirm(title, message) {
  const modal = document.getElementById("confirm-modal");
  const titleEl = document.getElementById("confirm-modal-title");
  const msgEl = document.getElementById("confirm-modal-message");
  
  titleEl.innerText = title;
  msgEl.innerText = message;
  
  modal.classList.remove("hidden");
  
  return new Promise((resolve) => {
    const btnOk = document.getElementById("btn-confirm-ok");
    const btnCancel = document.getElementById("btn-confirm-cancel");
    
    const onOk = () => {
      cleanup();
      resolve(true);
    };
    
    const onCancel = () => {
      cleanup();
      resolve(false);
    };
    
    const cleanup = () => {
      modal.classList.add("hidden");
      btnOk.removeEventListener("click", onOk);
      btnCancel.removeEventListener("click", onCancel);
    };
    
    btnOk.addEventListener("click", onOk);
    btnCancel.addEventListener("click", onCancel);
  });
}

// ==========================================
// INICIALIZAÇÃO E CONTROLE DE SESSÃO
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
  const today = new Date().toISOString().split("T")[0];
  metaDateInput.value = today;
  adminOrderDate.value = today;

  if (headerCharPhoto) {
    headerCharPhoto.onerror = function() {
      handleImageError(this);
    };
  }

  const savedAuth = sessionStorage.getItem("mafia_session");
  if (savedAuth) {
    const session = JSON.parse(savedAuth);
    state.currentPassword = session.password || "";
    loginUser(session.role, session.charName, session.charId, session.charImage, session.userDbId || "");
  } else {
    showLogin();
  }

  setupEventListeners();
});

// ==========================================
// CONFIGURAÇÃO DOS EVENTOS (EVENT LISTENERS)
// ==========================================
function setupEventListeners() {
  loginForm.addEventListener("submit", handleLoginSubmit);
  togglePasswordVisibility.addEventListener("click", togglePasswordTextVisibility);
  btnLogout.addEventListener("click", handleLogout);


  btnOpenMetaModal.addEventListener("click", openMetaModal);
  btnCloseMetaModal.addEventListener("click", closeMetaModal);
  btnCancelMeta.addEventListener("click", closeMetaModal);
  metaProductSelect.addEventListener("change", handleProductSelectChange);
  metaForm.addEventListener("submit", handleMetaSubmit);

  btnToggleAdminPanel.addEventListener("click", toggleAdminPanel);

  // Escuta do Popup de Tabela de Preços (Membro)
  btnOpenPriceModal.addEventListener("click", openPriceModal);
  btnClosePriceModal.addEventListener("click", closePriceModal);
  btnClosePriceModalBottom.addEventListener("click", closePriceModal);

  // Escuta do Popup de Salário Semanal (Membro)
  if (btnOpenSalaryModal && salaryModal) {
    btnOpenSalaryModal.addEventListener("click", () => salaryModal.classList.remove("hidden"));
  }
  if (btnCloseSalaryModal && salaryModal) {
    btnCloseSalaryModal.addEventListener("click", () => salaryModal.classList.add("hidden"));
  }
  if (btnCloseSalaryModalBottom && salaryModal) {
    btnCloseSalaryModalBottom.addEventListener("click", () => salaryModal.classList.add("hidden"));
  }
  if (salaryModal) {
    salaryModal.addEventListener("click", (e) => {
      if (e.target === salaryModal) salaryModal.classList.add("hidden");
    });
  }

  adminPasswordForm.addEventListener("submit", handleAddPasswordSubmit);
  adminWeeklyGoalForm.addEventListener("submit", handleWeeklyGoalSubmit);
  adminOrderForm.addEventListener("submit", handleOrderSubmit);

  if (btnAddOrderItem) {
    btnAddOrderItem.addEventListener("click", () => {
      addOrderItemRow();
    });
  }

  if (btnCloseReceiptModal && orderReceiptModal) {
    btnCloseReceiptModal.addEventListener("click", () => {
      orderReceiptModal.classList.add("hidden");
    });
  }

  if (btnConfirmReceipt && orderReceiptModal) {
    btnConfirmReceipt.addEventListener("click", () => {
      orderReceiptModal.classList.add("hidden");
    });
  }

  if (orderReceiptModal) {
    orderReceiptModal.addEventListener("click", (e) => {
      if (e.target === orderReceiptModal) {
        orderReceiptModal.classList.add("hidden");
      }
    });
  }

  adminProductAddForm.addEventListener("submit", handleProductAddSubmit);
  adminMaterialAddForm.addEventListener("submit", handleMaterialAddSubmit);

  adminFarmForm.addEventListener("submit", handleFarmSubmit);
  adminFarmCancel.addEventListener("click", resetFarmForm);

  btnDangerClearMetas.addEventListener("click", handleClearAllMetas);

  // Toggle de visualização das seções ADM (Olho)
  document.querySelectorAll(".btn-toggle-admin-card").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const card = e.currentTarget.closest(".mafia-card");
      const body = card.querySelector(".admin-card-body");
      const icon = e.currentTarget.querySelector("i");
      if (body && icon) {
        const isHidden = body.classList.toggle("hidden");
        if (isHidden) {
          icon.className = "fa-regular fa-eye-slash text-xs md:text-sm";
        } else {
          icon.className = "fa-regular fa-eye text-mafia-greenNeon text-xs md:text-sm";
        }
      }
    });
  });

  // Eventos do Modal de Editar Usuário
  if (btnCloseEditUserModal) btnCloseEditUserModal.addEventListener("click", closeEditUserModal);
  if (btnCancelEditUser) btnCancelEditUser.addEventListener("click", closeEditUserModal);
  if (editUserForm) editUserForm.addEventListener("submit", handleEditUserSubmit);
}

// ==========================================
// LÓGICA DE INTERFACE: LOGIN / OUT
// ==========================================

function showLogin() {
  loginScreen.classList.remove("hidden");
  dashboard.classList.add("hidden");
  passwordInput.value = "";
  loginError.classList.add("hidden");
  loginError.innerHTML = "";
}

// Efeito de digitação para a sequência de boas-vindas (Consertando opacidades conflitantes)
function typeMessage(text, element, waitMs = 1800) {
  return new Promise((resolve) => {
    let index = 0;
    element.innerHTML = "";
    element.classList.remove("opacity-0", "opacity-100", "transition-opacity", "duration-500");
    element.classList.add("opacity-100");
    
    function type() {
      if (index < text.length) {
        element.innerHTML += text.charAt(index);
        index++;
        setTimeout(type, 45);
      } else {
        setTimeout(() => {
          element.classList.remove("opacity-100");
          element.classList.add("opacity-0", "transition-opacity", "duration-500");
          setTimeout(() => {
            element.innerHTML = "";
            element.classList.remove("opacity-0", "transition-opacity", "duration-500");
            resolve();
          }, 500);
        }, waitMs);
      }
    }
    type();
  });
}

// Função para escrever mensagens no painel/console de login
function writeLoginLog(message, type = "info") {
  loginError.classList.remove("hidden");
  
  let colorClass = "text-gray-400";
  let icon = '<i class="fa-solid fa-circle-notch animate-spin text-mafia-greenNeon mr-1.5"></i>';
  
  if (type === "success") {
    colorClass = "text-mafia-greenNeon font-semibold";
    icon = '<i class="fa-solid fa-circle-check text-mafia-greenLight mr-1.5"></i>';
  } else if (type === "error") {
    colorClass = "text-red-500 font-semibold";
    icon = '<i class="fa-solid fa-circle-exclamation text-red-500 mr-1.5"></i>';
  } else if (type === "warning") {
    colorClass = "text-yellow-500";
    icon = '<i class="fa-solid fa-triangle-exclamation text-yellow-500 mr-1.5"></i>';
  }

  const logLine = `<div class="py-0.5 leading-tight ${colorClass}">${icon}<span>${message}</span></div>`;
  loginError.innerHTML += logLine;
  loginError.scrollTop = loginError.scrollHeight;
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const password = passwordInput.value.trim();
  
  if (!password) return;

  loginError.innerHTML = "";
  writeLoginLog("Iniciando protocolo de segurança...");

  const btn = loginForm.querySelector("button[type='submit']");
  const origContent = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> <span>Verificando...</span>`;

  try {
    writeLoginLog("Conectando ao banco de dados...");
    const result = await db_checkPassword(password);
    
    if (result.authenticated) {
      writeLoginLog("Acesso autorizado! Carregando perfil...", "success");
      state.currentPassword = password;
      
      sessionStorage.setItem("mafia_session", JSON.stringify({
        authenticated: true,
        role: result.role,
        password: password,
        charId: result.charId,
        charName: result.charName,
        charImage: result.charImage,
        userDbId: result.userDbId || ""
      }));
      
      // Ocultar elementos de login e iniciar sequência de boas-vindas interativa
      const loginTitle = loginScreen.querySelector("h2");
      const loginTestContainer = document.getElementById("login-test-container");

      if (loginTitle) loginTitle.classList.add("hidden");
      loginForm.classList.add("hidden");
      loginError.classList.add("hidden");
      if (loginTestContainer) loginTestContainer.classList.add("hidden");
      
      const welcomeSequence = document.getElementById("login-welcome-sequence");
      const welcomeTextContainer = document.getElementById("welcome-text-container");
      welcomeSequence.classList.remove("hidden");

      // Rodar mensagens sequenciais (a anterior some antes de digitar a próxima)
      await typeMessage(`Seja bem-vindo, ${result.charName}...`, welcomeTextContainer, 1500);
      await typeMessage("Sempre lembre do nosso lema:", welcomeTextContainer, 1200);
      await typeMessage('"Não somos temidos pelo que fazemos, mas pelo que somos capazes de fazer."', welcomeTextContainer, 2800);

      // Finaliza login e exibe o dashboard principal
      loginUser(result.role, result.charName, result.charId, result.charImage, result.userDbId || "");
      showToast(`Bem-vindo à Sede, ${result.charName}!`);
      
      // Reseta a tela de login para estados futuros
      if (loginTitle) loginTitle.classList.remove("hidden");
      loginForm.classList.remove("hidden");
      if (loginTestContainer) loginTestContainer.classList.remove("hidden");
      welcomeSequence.classList.add("hidden");
    } else {
      writeLoginLog("Credencial inválida. Esta senha não possui cadastro!", "error");
      writeLoginLog("Dica: Use 'admin' para Chefão ou '123' para Membro.", "warning");
      showToast("Senha incorreta ou sem cadastro!", "error");
    }
  } catch (error) {
    console.error("Erro no processo de login: ", error);
    writeLoginLog("FALHA DE CONEXÃO COM O BANCO!", "error");
    writeLoginLog(`Detalhe do Erro: ${error.message}`, "error");
    writeLoginLog("⚠️ Caso seja o primeiro acesso, certifique-se de ter ativado o 'Firestore Database' no console do Firebase e configurado as Regras para 'allow read, write: if true;'.", "warning");
    showToast("Erro ao conectar no banco de dados.", "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = origContent;
  }
}


function loginUser(role, charName, charId, charImage, userDbId = "") {
  state.authenticated = true;
  state.role = role;
  state.charName = charName || "";
  state.charId = charId || "";
  state.charImage = getSafeAvatarUrl(charImage);
  state.userDbId = userDbId || "";

  headerCharName.innerText = charName || "Desconhecido";
  headerCharId.innerText = `ID: #${charId || "0"}`;
  
  if (headerCharPhoto) {
    headerCharPhoto.onerror = function() {
      handleImageError(this);
    };
    headerCharPhoto.src = state.charImage;
  }

  if (role === "admin") {
    userBadge.innerText = "Chefão";
    userBadge.className = "text-[9px] md:text-[10px] uppercase font-semibold tracking-widest px-2 py-0.5 rounded bg-mafia-green text-white border border-mafia-greenLight glow-green";
    btnToggleAdminPanel.classList.remove("hidden");
  } else {
    userBadge.innerText = "Membro";
    userBadge.className = "text-[9px] md:text-[10px] uppercase font-semibold tracking-widest px-2 py-0.5 rounded bg-white text-mafia-black border border-white";
    btnToggleAdminPanel.classList.add("hidden");
    adminPanel.classList.add("hidden");
    state.activeAdminTab = false;
  }

  loginScreen.classList.add("hidden");
  dashboard.classList.remove("hidden");

  loadDashboardData();
}

function handleLogout() {
  state.authenticated = false;
  state.role = null;
  state.activeAdminTab = false;
  state.currentPassword = "";
  state.charName = "";
  state.charId = "";
  state.charImage = "";
  sessionStorage.removeItem("mafia_session");
  showLogin();
  showToast("Sessão encerrada.");
}

function togglePasswordTextVisibility() {
  if (passwordInput.type === "password") {
    passwordInput.type = "text";
    passwordEyeIcon.classList.remove("fa-regular", "fa-eye");
    passwordEyeIcon.classList.add("fa-solid", "fa-eye-slash");
  } else {
    passwordInput.type = "password";
    passwordEyeIcon.classList.remove("fa-solid", "fa-eye-slash");
    passwordEyeIcon.classList.add("fa-regular", "fa-eye");
  }
}

// ==========================================
// LÓGICA DO DASHBOARD: CARREGAR DADOS
// ==========================================

async function loadDashboardData() {
  try {
    await renderWeeklyGoal();
    await renderRanking();
    await renderWeaponsListAdmin();
    await syncCatalogData();
    await renderOrders();
    await renderMetasFeed();

    if (state.role === "admin") {
      await renderPasswordsList();
    }

    updateAdminUIElements();
  } catch (error) {
    console.error("Erro ao carregar dados do dashboard:", error);
  }
}

function toggleAdminPanel() {
  state.activeAdminTab = !state.activeAdminTab;
  if (state.activeAdminTab) {
    adminPanel.classList.remove("hidden");
    btnToggleAdminPanel.className = "btn-mafia-green px-3.5 py-1.5 rounded text-xs md:text-sm flex items-center gap-1.5";
    btnAdminText.innerText = "Voltar ao Início";
    adminPanel.scrollIntoView({ behavior: "smooth" });
  } else {
    adminPanel.classList.add("hidden");
    btnToggleAdminPanel.className = "btn-mafia-dark px-3.5 py-1.5 rounded text-xs md:text-sm flex items-center gap-1.5";
    btnAdminText.innerText = "Painel ADM";
  }
}

function updateAdminUIElements() {
  const adminHeaders = document.querySelectorAll(".admin-action-header");
  const adminCells = document.querySelectorAll(".admin-action-cell");

  if (state.role === "admin") {
    adminHeaders.forEach(el => el.classList.remove("hidden"));
    adminCells.forEach(el => el.classList.remove("hidden"));
  } else {
    adminHeaders.forEach(el => el.classList.add("hidden"));
    adminCells.forEach(el => el.classList.add("hidden"));
  }
}

// ==========================================
// SUBMISSÃO: META DE MEMBRO
// ==========================================

function openMetaModal() {
  metaModal.classList.remove("hidden");
  metaForm.reset();
  metaCustomProductContainer.classList.add("hidden");
  metaCustomProductInput.removeAttribute("required");
  metaDateInput.value = new Date().toISOString().split("T")[0];
  if (metaPhotoInput) metaPhotoInput.value = "";

  const nameInput = document.getElementById("meta-name");
  if (nameInput) {
    nameInput.value = state.charName || "";
  }
}

function closeMetaModal() {
  metaModal.classList.add("hidden");
}

function handleProductSelectChange(e) {
  if (e.target.value === "Outro") {
    metaCustomProductContainer.classList.remove("hidden");
    metaCustomProductInput.setAttribute("required", "");
    metaCustomProductInput.focus();
  } else {
    metaCustomProductContainer.classList.add("hidden");
    metaCustomProductInput.removeAttribute("required");
  }
}

async function handleMetaSubmit(e) {
  e.preventDefault();

  const name = document.getElementById("meta-name").value.trim();
  let product = metaProductSelect.value;
  if (product === "Outro") {
    product = metaCustomProductInput.value.trim();
  }
  const quantity = parseInt(document.getElementById("meta-quantity").value) || 0;
  const photo = metaPhotoInput ? metaPhotoInput.value.trim() : "";
  const date = metaDateInput.value;
  const inBauValue = document.querySelector('input[name="meta-in-bau"]:checked').value;
  const inBau = (inBauValue === "sim");

  if (!name || !product || quantity <= 0 || !date) {
    showToast("Por favor, preencha todos os campos obrigatórios.", "error");
    return;
  }

  const btn = metaForm.querySelector("button[type='submit']");
  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> Enviando...`;

  try {
    const charId = state.charId || "";
    const userDbId = state.userDbId || "";
    await db_addMeta(name, product, quantity, date, inBau, photo, charId, userDbId);
    closeMetaModal();
    showToast("Meta registrada com sucesso!");
    loadDashboardData();
  } catch (err) {
    console.error(err);
    showToast("Erro ao registrar meta.", "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-check"></i> <span>Enviar Meta</span>`;
  }
}

async function renderWeeklyGoal() {
  const goal = await db_getWeeklyGoal();

  weeklyPrizeName.innerText = goal.prize || "Sem prêmio";
  weeklyPrizeValue.innerText = goal.value || "R$ 0";

  if (weeklyGoalProd1) weeklyGoalProd1.innerText = goal.item1Product || "Item 1";
  if (weeklyGoalQty1) weeklyGoalQty1.innerText = `${goal.item1Quantity || 0} un`;
  if (weeklyGoalProd2) weeklyGoalProd2.innerText = goal.item2Product || "Item 2";
  if (weeklyGoalQty2) weeklyGoalQty2.innerText = `${goal.item2Quantity || 0} un`;

  let iconHtml = `<i class="fa-solid fa-car"></i>`;
  if (goal.icon === "money") {
    iconHtml = `<i class="fa-solid fa-sack-dollar text-green-400"></i>`;
  } else if (goal.icon === "diamond") {
    iconHtml = `<i class="fa-solid fa-gem text-cyan-400 animate-pulse"></i>`;
  } else if (goal.icon === "gun") {
    iconHtml = `<i class="fa-solid fa-gun text-red-500"></i>`;
  } else if (goal.icon === "skin") {
    iconHtml = `<i class="fa-solid fa-shirt text-orange-400"></i>`;
  }
  weeklyPrizeIconContainer.innerHTML = iconHtml;

  if (state.role === "admin") {
    adminWeeklyIcon.value = goal.icon || "car";
    adminWeeklyPrize.value = goal.prize || "";
    adminWeeklyValue.value = goal.value || "";
    if (adminWeeklyProd1) adminWeeklyProd1.value = goal.item1Product || "";
    if (adminWeeklyQty1) adminWeeklyQty1.value = goal.item1Quantity || 300;
    if (adminWeeklyProd2) adminWeeklyProd2.value = goal.item2Product || "";
    if (adminWeeklyQty2) adminWeeklyQty2.value = goal.item2Quantity || 200;
  }
}

async function handleWeeklyGoalSubmit(e) {
  e.preventDefault();
  const icon = adminWeeklyIcon.value;
  const prize = adminWeeklyPrize.value.trim();
  const value = adminWeeklyValue.value.trim();
  const prod1 = adminWeeklyProd1 ? adminWeeklyProd1.value.trim() : "";
  const qty1 = adminWeeklyQty1 ? (parseInt(adminWeeklyQty1.value) || 0) : 0;
  const prod2 = adminWeeklyProd2 ? adminWeeklyProd2.value.trim() : "";
  const qty2 = adminWeeklyQty2 ? (parseInt(adminWeeklyQty2.value) || 0) : 0;

  if (!prize || !value || !prod1 || qty1 <= 0 || !prod2 || qty2 <= 0) {
    showToast("Por favor, preencha a premiação e os dados dos 2 itens da meta.", "error");
    return;
  }

  try {
    const totalTarget = qty1 + qty2;
    await db_saveWeeklyGoal(icon, prize, value, totalTarget, prod1, qty1, prod2, qty2);
    showToast("Meta Semanal com 2 itens salva com sucesso!");
    loadDashboardData();
  } catch (err) {
    console.error(err);
    showToast("Erro ao salvar meta semanal.", "error");
  }
}

function parsePriceNumber(val) {
  if (!val && val !== 0) return 0;
  if (typeof val === "number") return Math.round(val);
  const digits = String(val).replace(/[^\d]/g, "");
  return parseInt(digits, 10) || 0;
}

function formatPriceBRL(val) {
  if (!val && val !== 0) return "R$ 0";
  if (typeof val === "number") {
    return `R$ ${Math.round(val).toLocaleString("pt-BR")}`;
  }
  let str = String(val).trim();
  if (/^r\$/i.test(str)) {
    str = str.replace(/^r\$\s*/i, "").trim();
  }
  const num = parsePriceNumber(str);
  if (num > 0 || str === "0") {
    return `R$ ${num.toLocaleString("pt-BR")}`;
  }
  return `R$ ${str}`;
}

async function openPriceModal() {
  const list = await db_getFarmInfo();
  priceTableBody.innerHTML = "";

  if (list.length === 0) {
    priceTableBody.innerHTML = `
      <tr>
        <td colspan="3" class="py-6 text-center text-gray-500 italic text-xs">Nenhum item cadastrado na tabela de preços.</td>
      </tr>
    `;
  } else {
    list.forEach(item => {
      let catColor = "border-gray-800 text-gray-400 bg-mafia-black";
      if (item.difficulty === "Pistola") catColor = "border-green-800/40 text-green-400 bg-green-950/20";
      else if (item.difficulty === "Fuzil") catColor = "border-red-900/40 text-red-400 bg-red-950/20";
      else if (item.difficulty === "Submetralhadora") catColor = "border-orange-900/40 text-orange-400 bg-orange-950/20";
      else if (item.difficulty === "Munição") catColor = "border-cyan-900/40 text-cyan-400 bg-cyan-950/20";
      else if (item.difficulty === "Equipamento") catColor = "border-slate-700/60 text-slate-300 bg-slate-800/20";

      const formattedPrice = formatPriceBRL(item.price);

      const row = `
        <tr class="text-xs text-gray-300 hover:bg-mafia-dark/40 transition">
          <td class="py-3 pr-2 font-bold text-gray-100">
            <div class="text-xs md:text-sm font-semibold text-white">${item.title}</div>
            <div class="text-[9px] md:text-[10px] text-gray-400 font-normal italic leading-tight mt-0.5">${item.desc || ""}</div>
          </td>
          <td class="py-3">
            <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${catColor}">${item.difficulty}</span>
          </td>
          <td class="py-3 text-right pr-2 whitespace-nowrap">
            <div class="inline-flex items-center gap-1.5 bg-green-950/40 border border-green-800/60 px-2.5 py-1 rounded shadow-sm">
              <i class="fa-solid fa-money-bill-wave text-mafia-greenLight text-xs"></i>
              <span class="font-mono font-extrabold text-sm md:text-base text-mafia-greenNeon tracking-wide">
                ${formattedPrice}
              </span>
            </div>
          </td>
        </tr>
      `;
      priceTableBody.insertAdjacentHTML("beforeend", row);
    });
  }

  priceTableModal.classList.remove("hidden");
}

function closePriceModal() {
  priceTableModal.classList.add("hidden");
}

// Cache de itens para o formulário de pedidos
const orderCatalogCache = {
  priceItems: [],
  products: []
};

function buildProductOptionsHtml(selectedProd = "") {
  let html = `<option value="" disabled ${!selectedProd ? "selected" : ""}>Selecione um produto</option>`;

  if (orderCatalogCache.priceItems && orderCatalogCache.priceItems.length > 0) {
    html += `<optgroup label="Tabela de Preços (Armas & Equipamentos)">`;
    orderCatalogCache.priceItems.forEach(item => {
      const pNum = parsePriceNumber(item.price);
      const isSel = selectedProd && selectedProd.toLowerCase() === item.title.toLowerCase() ? "selected" : "";
      html += `<option value="${item.title}" data-price="${pNum}" ${isSel}>${item.title} — ${formatPriceBRL(pNum)}</option>`;
    });
    html += `</optgroup>`;
  }

  if (orderCatalogCache.products && orderCatalogCache.products.length > 0) {
    const existingTitles = (orderCatalogCache.priceItems || []).map(p => (p.title || "").toLowerCase().trim());
    const otherProducts = orderCatalogCache.products.filter(p => !existingTitles.includes((p.name || "").toLowerCase().trim()));
    if (otherProducts.length > 0) {
      html += `<optgroup label="Outros Produtos do Catálogo">`;
      otherProducts.forEach(p => {
        const isSel = selectedProd && selectedProd.toLowerCase() === p.name.toLowerCase() ? "selected" : "";
        html += `<option value="${p.name}" data-price="0" ${isSel}>${p.name}</option>`;
      });
      html += `</optgroup>`;
    }
  }

  return html;
}

function updateOrderTotals() {
  if (!adminOrderItemsContainer) return;

  const rows = adminOrderItemsContainer.querySelectorAll(".order-item-row");
  let grandTotal = 0;
  let totalItemsCount = 0;

  rows.forEach(row => {
    const selectEl = row.querySelector(".order-item-prod");
    const qtyEl = row.querySelector(".order-item-qty");
    const subtotalEl = row.querySelector(".order-item-subtotal");

    const opt = selectEl ? selectEl.selectedOptions[0] : null;
    const unitPrice = (opt && opt.getAttribute("data-price")) ? parseFloat(opt.getAttribute("data-price")) : 0;
    const qty = parseInt(qtyEl ? qtyEl.value : 1) || 0;

    const subtotal = unitPrice * qty;
    grandTotal += subtotal;
    totalItemsCount += qty;

    if (subtotalEl) {
      subtotalEl.innerText = formatPriceBRL(subtotal);
      if (subtotal > 0) {
        subtotalEl.className = "order-item-subtotal font-mono font-bold text-xs sm:text-sm text-mafia-greenNeon py-1";
      } else {
        subtotalEl.className = "order-item-subtotal font-mono font-bold text-xs sm:text-sm text-gray-400 py-1";
      }
    }
  });

  if (adminOrderTotalPreview) {
    adminOrderTotalPreview.innerText = formatPriceBRL(grandTotal);
  }

  if (orderItemsCountBadge) {
    orderItemsCountBadge.innerText = `${rows.length} ${rows.length === 1 ? 'item' : 'itens'}`;
  }
}

function addOrderItemRow(selectedProd = "", initialQty = 1) {
  if (!adminOrderItemsContainer) return;

  const row = document.createElement("div");
  row.className = "order-item-row bg-mafia-dark/90 p-2.5 rounded-lg border border-gray-800/80 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center text-xs animate-fade-in";

  row.innerHTML = `
    <div class="flex-1 min-w-0">
      <label class="block text-[9px] uppercase tracking-wider text-gray-400 mb-1 font-semibold">Produto</label>
      <select class="order-item-prod mafia-input w-full px-2.5 py-1.5 text-xs" required>
        ${buildProductOptionsHtml(selectedProd)}
      </select>
    </div>
    <div class="w-full sm:w-24">
      <label class="block text-[9px] uppercase tracking-wider text-gray-400 mb-1 font-semibold">Quantidade</label>
      <input type="number" min="1" value="${initialQty}" class="order-item-qty mafia-input w-full px-2.5 py-1.5 text-xs font-mono text-center" required>
    </div>
    <div class="w-full sm:w-32 text-left sm:text-right">
      <label class="block text-[9px] uppercase tracking-wider text-gray-400 mb-1 font-semibold">Subtotal</label>
      <div class="order-item-subtotal font-mono font-bold text-xs sm:text-sm text-gray-400 py-1">
        R$ 0
      </div>
    </div>
    <div class="flex justify-end sm:pt-4">
      <button type="button" class="btn-remove-order-item text-gray-500 hover:text-red-400 p-1.5 transition" title="Remover Produto">
        <i class="fa-regular fa-trash-can text-xs"></i>
      </button>
    </div>
  `;

  const selectEl = row.querySelector(".order-item-prod");
  const qtyEl = row.querySelector(".order-item-qty");
  const removeBtn = row.querySelector(".btn-remove-order-item");

  selectEl.addEventListener("change", () => updateOrderTotals());
  qtyEl.addEventListener("input", () => updateOrderTotals());
  removeBtn.addEventListener("click", () => {
    const totalRows = adminOrderItemsContainer.querySelectorAll(".order-item-row");
    if (totalRows.length > 1) {
      row.remove();
      updateOrderTotals();
    } else {
      showToast("O pedido precisa conter pelo menos um produto.", "warning");
    }
  });

  adminOrderItemsContainer.appendChild(row);
  updateOrderTotals();
}

async function refreshOrderCatalogData() {
  const [priceList, products] = await Promise.all([
    db_getFarmInfo(),
    db_getProducts()
  ]);
  orderCatalogCache.priceItems = priceList || [];
  orderCatalogCache.products = products || [];

  if (adminOrderItemsContainer) {
    if (adminOrderItemsContainer.children.length === 0) {
      addOrderItemRow();
    } else {
      const rows = adminOrderItemsContainer.querySelectorAll(".order-item-row");
      rows.forEach(row => {
        const select = row.querySelector(".order-item-prod");
        const currentVal = select ? select.value : "";
        if (select) {
          select.innerHTML = buildProductOptionsHtml(currentVal);
        }
      });
      updateOrderTotals();
    }
  }
}

async function syncCatalogData() {
  const products = await db_getProducts();
  const materials = await db_getMaterials();

  metaProductGroupProducts.innerHTML = "";
  products.forEach(p => {
    metaProductGroupProducts.insertAdjacentHTML("beforeend", `<option value="${p.name}">${p.name}</option>`);
  });

  metaProductGroupMaterials.innerHTML = "";
  materials.forEach(m => {
    metaProductGroupMaterials.insertAdjacentHTML("beforeend", `<option value="${m.name}">${m.name}</option>`);
  });

  await refreshOrderCatalogData();

  if (state.role === "admin") {
    adminProductsList.innerHTML = "";
    if (products.length === 0) {
      adminProductsList.innerHTML = `<li class="text-[10px] text-gray-500 italic p-1">Nenhum produto cadastrado.</li>`;
    } else {
      products.forEach(p => {
        adminProductsList.insertAdjacentHTML("beforeend", `
          <li class="flex justify-between items-center py-1">
            <span>${p.name}</span>
            <button type="button" class="text-red-500 hover:text-red-400" onclick="handleDeleteProduct('${p.id}')">
              <i class="fa-regular fa-trash-can text-[10px]"></i>
            </button>
          </li>
        `);
      });
    }

    adminMaterialsList.innerHTML = "";
    if (materials.length === 0) {
      adminMaterialsList.innerHTML = `<li class="text-[10px] text-gray-500 italic p-1">Nenhum material cadastrado.</li>`;
    } else {
      materials.forEach(m => {
        adminMaterialsList.insertAdjacentHTML("beforeend", `
          <li class="flex justify-between items-center py-1">
            <span>${m.name}</span>
            <button type="button" class="text-red-500 hover:text-red-400" onclick="handleDeleteMaterial('${m.id}')">
              <i class="fa-regular fa-trash-can text-[10px]"></i>
            </button>
          </li>
        `);
      });
    }
  }
}

window.handleDeleteProduct = async function(id) {
  if (await showConfirm("Excluir Produto", "Deseja excluir este produto do catálogo?")) {
    try {
      await db_deleteProduct(id);
      loadDashboardData();
      showToast("Produto removido!");
    } catch(e) {
      showToast("Erro ao excluir produto.", "error");
    }
  }
};

window.handleDeleteMaterial = async function(id) {
  if (await showConfirm("Excluir Material", "Deseja excluir este material do catálogo?")) {
    try {
      await db_deleteMaterial(id);
      loadDashboardData();
      showToast("Material removido!");
    } catch(e) {
      showToast("Erro ao excluir material.", "error");
    }
  }
};

async function handleProductAddSubmit(e) {
  e.preventDefault();
  const name = adminNewProductName.value.trim();
  if (!name) return;
  try {
    await db_addProduct(name);
    adminNewProductName.value = "";
    loadDashboardData();
    showToast("Produto adicionado ao catálogo!");
  } catch(e) {
    showToast("Erro ao cadastrar produto.", "error");
  }
}

async function handleMaterialAddSubmit(e) {
  e.preventDefault();
  const name = adminNewMaterialName.value.trim();
  if (!name) return;
  try {
    await db_addMaterial(name);
    adminNewMaterialName.value = "";
    loadDashboardData();
    showToast("Material adicionado ao catálogo!");
  } catch(e) {
    showToast("Erro ao cadastrar material.", "error");
  }
}

async function renderRanking() {
  const ranking = await db_getRanking();
  const goal = await db_getWeeklyGoal();
  const target = (goal.item1Quantity || goal.item2Quantity) 
    ? ((parseInt(goal.item1Quantity) || 0) + (parseInt(goal.item2Quantity) || 0)) 
    : (goal.targetQuantity || 500);

  podiumContainer.innerHTML = "";
  rankingTableBody.innerHTML = "";

  if (ranking.length === 0) {
    podiumContainer.innerHTML = `<p class="text-[12px] text-gray-500 italic py-4">Nenhuma meta cadastrada para exibir o pódio.</p>`;
    rankingTableBody.innerHTML = `
      <tr>
        <td colspan="4" class="py-6 text-center text-gray-500 italic text-xs">Nenhum registro encontrado. Registre a primeira meta para iniciar!</td>
      </tr>
    `;
    return;
  }

  // APENAS OS 3 PRIMEIROS COLOCADOS
  const topThree = ranking.slice(0, 3);
  const podiumOrder = [];
  
  if (topThree.length >= 2) podiumOrder.push({ ...topThree[1], pos: 2 }); 
  if (topThree.length >= 1) podiumOrder.push({ ...topThree[0], pos: 1 }); 
  if (topThree.length >= 3) podiumOrder.push({ ...topThree[2], pos: 3 }); 

  podiumOrder.forEach(membro => {
    let podiumHtml = "";
    if (membro.pos === 1) {
      podiumHtml = `
        <div class="flex flex-col items-center z-10 scale-105">
          <i class="fa-solid fa-crown text-yellow-400 text-2xl mb-1 filter drop-shadow-[0_0_10px_rgba(250,204,21,0.8)] animate-bounce"></i>
          <div class="relative mb-1.5">
            <img src="${getSafeAvatarUrl(membro.avatar)}" 
                 alt="${membro.name}" 
                 class="w-14 h-14 md:w-16 md:h-16 rounded-full object-cover border-2 border-mafia-greenLight shadow-[0_0_15px_rgba(74,222,128,0.6)]"
                 onerror="handleImageError(this)">
            <span class="absolute -bottom-1 -right-1 bg-mafia-green text-white font-bold text-[10px] w-5 h-5 rounded-full border border-white flex items-center justify-center shadow">1º</span>
          </div>
          <span class="text-xs font-mafia font-bold text-white max-w-[90px] truncate text-center" title="${membro.name}">${membro.name}</span>
          <span class="text-[9px] bg-mafia-green/20 border border-mafia-greenLight/30 text-mafia-greenNeon font-bold px-2 py-0.5 rounded-full mt-1">${membro.totalQuantity} itens</span>
        </div>
      `;
    } else if (membro.pos === 2) {
      podiumHtml = `
        <div class="flex flex-col items-center">
          <div class="relative mb-1.5">
            <img src="${getSafeAvatarUrl(membro.avatar)}" 
                 alt="${membro.name}" 
                 class="w-11 h-11 md:w-13 md:h-13 rounded-full object-cover border-2 border-gray-300 shadow-[0_0_10px_rgba(255,255,255,0.3)]"
                 onerror="handleImageError(this)">
            <span class="absolute -bottom-1 -right-1 bg-gray-700 text-white font-bold text-[9px] w-4 h-4 rounded-full border border-gray-400 flex items-center justify-center shadow">2º</span>
          </div>
          <span class="text-[11px] font-mafia font-bold text-gray-300 max-w-[75px] truncate text-center" title="${membro.name}">${membro.name}</span>
          <span class="text-[9px] bg-white/5 border border-white/20 text-white font-bold px-2 py-0.5 rounded-full mt-1">${membro.totalQuantity} itens</span>
        </div>
      `;
    } else if (membro.pos === 3) {
      podiumHtml = `
        <div class="flex flex-col items-center">
          <div class="relative mb-1.5">
            <img src="${getSafeAvatarUrl(membro.avatar)}" 
                 alt="${membro.name}" 
                 class="w-10 h-10 md:w-12 md:h-12 rounded-full object-cover border-2 border-amber-800/80 shadow-[0_0_8px_rgba(180,83,9,0.3)]"
                 onerror="handleImageError(this)">
            <span class="absolute -bottom-1 -right-1 bg-amber-950 text-amber-300 font-bold text-[9px] w-5 h-5 rounded-full border border-amber-700 flex items-center justify-center shadow">3º</span>
          </div>
          <span class="text-[11px] font-mafia font-bold text-gray-300 max-w-[65px] truncate text-center" title="${membro.name}">${membro.name}</span>
          <span class="text-[9px] bg-green-950/30 border border-green-900/30 text-green-500 font-bold px-1.5 py-0.5 rounded-full mt-1">${membro.totalQuantity} itens</span>
        </div>
      `;
    }
    podiumContainer.innerHTML += podiumHtml;
  });

  if (topThree.length === 1) {
    podiumContainer.insertAdjacentHTML("afterbegin", `<div class="w-10 opacity-0"></div>`);
    podiumContainer.insertAdjacentHTML("beforeend", `<div class="w-9 opacity-0"></div>`);
  }

  // TABELA: MOSTRAR APENAS OS 3 PRIMEIROS COLOCADOS COM FOTO
  topThree.forEach((membro, index) => {
    let positionBadge = "";
    if (index === 0) positionBadge = `<span class="text-mafia-greenLight font-bold"><i class="fa-solid fa-medal"></i> 1</span>`;
    else if (index === 1) positionBadge = `<span class="text-white font-bold"><i class="fa-solid fa-medal"></i> 2</span>`;
    else if (index === 2) positionBadge = `<span class="text-green-700 font-bold"><i class="fa-solid fa-medal"></i> 3</span>`;
    else positionBadge = `<span class="text-gray-500">${index + 1}</span>`;

    const productsDetails = Object.entries(membro.products || {})
      .map(([prod, val]) => `${prod} (${val})`)
      .join(", ");

    const percentage = Math.min(Math.round((membro.totalQuantity / target) * 100), 100);
    const progressColor = percentage >= 100 ? "bg-mafia-greenLight glow-green" : "bg-mafia-green";

    const targetBadge = membro.totalQuantity >= target
      ? `<span class="px-1.5 py-0.5 rounded text-[8px] md:text-[9px] font-bold bg-green-950 border border-green-800 text-green-400 flex items-center justify-center gap-1 shrink-0 shadow-sm shadow-green-900/40"><i class="fa-solid fa-circle-check text-[9px]"></i> Meta Batida</span>`
      : `<span class="font-bold font-mono text-[11px] md:text-xs text-gray-400">${membro.totalQuantity} <span class="text-gray-600 font-normal">/ ${target}</span></span>`;

    const row = `
      <tr class="text-xs md:text-sm">
        <td class="py-2.5 px-3 text-center font-mono">${positionBadge}</td>
        <td class="py-2.5 px-3 text-left">
          <div class="flex items-center gap-2.5">
            <img src="${getSafeAvatarUrl(membro.avatar)}" 
                 alt="${membro.name}" 
                 class="w-8 h-8 md:w-9 md:h-9 rounded-full object-cover border border-mafia-green/40 shadow shrink-0"
                 onerror="handleImageError(this)">
            <div class="min-w-0 flex-1">
              <div class="font-semibold text-gray-200 truncate flex items-center gap-1.5">
                <span>${membro.name}</span>
                ${membro.charId ? `<span class="text-[9px] text-gray-500 font-mono font-normal">#${membro.charId}</span>` : ''}
              </div>
              <div class="text-[9px] text-gray-500 font-normal italic max-w-[150px] md:max-w-xs truncate" title="${productsDetails}">
                ${productsDetails || "Sem detalhes"}
              </div>
              <div class="w-full bg-mafia-black/80 border border-gray-800/80 rounded-full h-1.5 mt-1 overflow-hidden">
                <div class="${progressColor} h-full rounded-full transition-all duration-500" style="width: ${percentage}%"></div>
              </div>
            </div>
          </div>
        </td>
        <td class="py-2.5 px-3 text-center text-gray-500 text-[10px] md:text-xs font-mono">${membro.metasCount} envios</td>
        <td class="py-2.5 px-3 text-right pr-3 flex items-center justify-end h-[50px]">${targetBadge}</td>
      </tr>
    `;
    rankingTableBody.insertAdjacentHTML("beforeend", row);
  });
}

async function renderMetasFeed() {
  try {
    const metas = await db_getMetas();

    // 1. Feed do Membro Logado (Minhas Metas Recentes)
    if (metasFeed) {
      metasFeed.innerHTML = "";
      const myMetas = metas.filter(m => 
        (m.name && state.charName && m.name.toLowerCase() === state.charName.toLowerCase())
      );

      const displayMetas = myMetas.length > 0 ? myMetas.slice(0, 10) : metas.slice(0, 5);

      if (displayMetas.length === 0) {
        metasFeed.innerHTML = `<p class="text-[11px] text-gray-500 italic text-center py-4">Nenhum envio registrado ainda. Clique em "Registrar Meta" para começar!</p>`;
      } else {
        displayMetas.forEach(m => {
          let dateFormatted = m.date || "";
          try {
            const parts = m.date.split("-");
            if (parts.length === 3) dateFormatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
          } catch(e){}

          const photoHtml = m.photo ? `
            <a href="${m.photo}" target="_blank" rel="noopener noreferrer" class="flex-shrink-0 group relative block" title="Ver foto comprovante">
              <img src="${m.photo}" alt="Comprovante" class="w-10 h-10 md:w-11 md:h-11 rounded object-cover border border-mafia-green/50 group-hover:border-mafia-greenNeon shadow transition duration-150" onerror="handleImageError(this)">
              <div class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded transition">
                <i class="fa-solid fa-magnifying-glass-plus text-white text-[10px]"></i>
              </div>
            </a>
          ` : `
            <div class="w-10 h-10 md:w-11 md:h-11 rounded bg-mafia-black/80 border border-gray-800 flex items-center justify-center text-gray-600 flex-shrink-0" title="Sem foto comprovante">
              <i class="fa-solid fa-image text-xs"></i>
            </div>
          `;

          const bauBadge = m.inBau
            ? `<span class="text-[8px] font-bold px-1.5 py-0.5 rounded bg-green-950/60 border border-green-800/80 text-green-400"><i class="fa-solid fa-box-archive mr-1"></i>No Baú</span>`
            : `<span class="text-[8px] font-bold px-1.5 py-0.5 rounded bg-gray-900 border border-gray-800 text-gray-400">Fora do Baú</span>`;

          const card = `
            <div class="p-2.5 rounded bg-mafia-dark/70 border border-gray-800/80 flex items-center justify-between gap-2.5 text-xs animate-fade-in hover:border-gray-700 transition">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-white text-xs md:text-sm truncate">${m.product}</div>
                <div class="text-[10px] text-gray-400 flex items-center gap-1.5 mt-0.5">
                  <span>${dateFormatted}</span>
                  <span>•</span>
                  ${bauBadge}
                </div>
              </div>
              <div class="flex items-center gap-2.5 flex-shrink-0">
                <div class="text-right">
                  <span class="block text-xs md:text-sm font-bold font-mono text-mafia-greenNeon">+${m.quantity}</span>
                  <span class="text-[8px] uppercase font-bold text-gray-500">unidades</span>
                </div>
                ${photoHtml}
              </div>
            </div>
          `;
          metasFeed.insertAdjacentHTML("beforeend", card);
        });
      }
    }

    // 2. Feed Geral de Monitoramento para o Administrador
    if (adminAllMetasFeed) {
      adminAllMetasFeed.innerHTML = "";
      if (metas.length === 0) {
        adminAllMetasFeed.innerHTML = `<p class="text-[11px] text-gray-500 italic text-center py-4">Nenhuma meta enviada por membros até o momento.</p>`;
      } else {
        metas.forEach(m => {
          let dateFormatted = m.date || "";
          try {
            const parts = m.date.split("-");
            if (parts.length === 3) dateFormatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
          } catch(e){}

          const photoHtml = m.photo ? `
            <a href="${m.photo}" target="_blank" rel="noopener noreferrer" class="flex-shrink-0 group relative block" title="Ver foto comprovante">
              <img src="${m.photo}" alt="Comprovante" class="w-10 h-10 md:w-11 md:h-11 rounded object-cover border border-mafia-green/50 group-hover:border-mafia-greenNeon shadow transition duration-150" onerror="handleImageError(this)">
              <div class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded transition">
                <i class="fa-solid fa-magnifying-glass-plus text-white text-[10px]"></i>
              </div>
            </a>
          ` : `
            <div class="w-10 h-10 md:w-11 md:h-11 rounded bg-mafia-black/80 border border-gray-800 flex items-center justify-center text-gray-600 flex-shrink-0" title="Sem foto comprovante">
              <i class="fa-solid fa-image text-xs"></i>
            </div>
          `;

          const bauBadge = m.inBau
            ? `<span class="text-[8px] font-bold px-1.5 py-0.5 rounded bg-green-950/60 border border-green-800 text-green-400">Baú: Sim</span>`
            : `<span class="text-[8px] font-bold px-1.5 py-0.5 rounded bg-gray-900 border border-gray-800 text-gray-400">Baú: Não</span>`;

          const card = `
            <div class="p-2.5 rounded bg-mafia-dark/50 border border-gray-800/80 flex items-center justify-between gap-2 text-xs animate-fade-in hover:border-gray-700 transition">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-gray-200 text-xs truncate">${m.name || 'Membro'}</div>
                <div class="text-[10px] text-gray-400 truncate">${m.product} • ${dateFormatted}</div>
                <div class="mt-0.5">${bauBadge}</div>
              </div>
              <div class="flex items-center gap-2 flex-shrink-0">
                <div class="text-right">
                  <span class="block text-xs md:text-sm font-bold font-mono text-mafia-greenNeon">+${m.quantity}</span>
                  <span class="text-[8px] uppercase font-bold text-gray-500">itens</span>
                </div>
                ${photoHtml}
                <button class="text-red-500 hover:text-red-400 p-1 font-semibold transition ml-1" onclick="handleDeleteMeta('${m.id}')" title="Excluir Envio">
                  <i class="fa-regular fa-trash-can text-xs"></i>
                </button>
              </div>
            </div>
          `;
          adminAllMetasFeed.insertAdjacentHTML("beforeend", card);
        });
      }
    }
  } catch (error) {
    console.error("Erro ao renderizar feeds de metas:", error);
  }
}

window.handleDeleteMeta = async function(id) {
  if (await showConfirm("Excluir Envio de Meta", "Tem certeza que deseja remover este envio de meta? O ranking será recalculado.")) {
    try {
      await db_deleteMeta(id);
      showToast("Envio removido com sucesso!");
      loadDashboardData();
    } catch(err) {
      showToast("Erro ao excluir envio de meta.", "error");
    }
  }
};

async function renderWeaponsListAdmin() {
  const list = await db_getFarmInfo();
  adminFarmTableBody.innerHTML = "";

  if (list.length === 0) {
    adminFarmTableBody.innerHTML = `
      <tr>
        <td colspan="4" class="py-4 text-center text-gray-500 italic text-xs">Nenhuma arma cadastrada.</td>
      </tr>
    `;
    return;
  }

  list.forEach(item => {
    let catColor = "bg-gray-900 border-gray-800 text-gray-400";
    if (item.difficulty === "Pistola") catColor = "bg-green-950/20 border-green-900/30 text-green-400";
    else if (item.difficulty === "Fuzil") catColor = "bg-red-950/30 border-red-900/40 text-red-400";
    else if (item.difficulty === "Submetralhadora") catColor = "bg-orange-950/30 border-orange-900/40 text-orange-400";
    else if (item.difficulty === "Munição") catColor = "bg-cyan-950/20 border-cyan-900/30 text-cyan-400";
    else if (item.difficulty === "Equipamento") catColor = "bg-slate-900 border-slate-700 text-slate-300";

    const row = `
      <tr class="text-xs text-gray-300">
        <td class="py-2.5 font-bold text-gray-100">${item.title} <div class="text-[9px] text-gray-500 font-normal italic leading-none mt-0.5">${item.desc}</div></td>
        <td class="py-2.5 text-mafia-greenNeon font-mono font-bold text-xs md:text-sm whitespace-nowrap">
          <i class="fa-solid fa-money-bill-wave text-mafia-greenLight text-[10px] mr-1"></i>${formatPriceBRL(item.price)}
        </td>
        <td class="py-2.5"><span class="px-2 py-0.5 rounded border text-[9px] ${catColor}">${item.difficulty}</span></td>
        <td class="py-2.5 text-right space-x-2">
          <button class="text-white hover:text-gray-300 font-semibold btn-edit-farm" data-id="${item.id}"><i class="fa-regular fa-pen-to-square"></i></button>
          <button class="text-red-500 hover:text-red-400 font-semibold btn-delete-farm" data-id="${item.id}"><i class="fa-regular fa-trash-can"></i></button>
        </td>
      </tr>
    `;
    adminFarmTableBody.insertAdjacentHTML("beforeend", row);
  });

  document.querySelectorAll(".btn-edit-farm").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const id = e.currentTarget.getAttribute("data-id");
      const match = list.find(f => f.id === id);
      if (match) startEditFarm(match);
    });
  });

  document.querySelectorAll(".btn-delete-farm").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const id = e.currentTarget.getAttribute("data-id");
      if (await showConfirm("Excluir Item", "Deseja realmente remover esta arma/equipamento da tabela de preços?")) {
        await db_deleteFarmInfo(id);
        loadDashboardData();
        showToast("Item removido!");
      }
    });
  });
}

function startEditFarm(item) {
  adminFarmId.value = item.id;
  adminFarmTitle.value = item.title;
  adminFarmPrice.value = item.price;
  adminFarmDiff.value = item.difficulty;
  adminFarmDesc.value = item.desc;

  adminFarmCancel.classList.remove("hidden");
  adminFarmSubmit.innerText = "Atualizar Preço";
  adminFarmSubmit.className = "btn-mafia-white px-6 py-1.5 text-xs rounded border-white";
  adminFarmTitle.focus();
}

function resetFarmForm() {
  adminFarmForm.reset();
  adminFarmId.value = "";
  adminFarmCancel.classList.add("hidden");
  adminFarmSubmit.innerText = "Salvar Preço";
  adminFarmSubmit.className = "btn-mafia-white px-6 py-1.5 text-xs rounded";
}

async function handleFarmSubmit(e) {
  e.preventDefault();
  const id = adminFarmId.value;
  const title = adminFarmTitle.value.trim();
  const price = adminFarmPrice.value.trim();
  const diff = adminFarmDiff.value;
  const desc = adminFarmDesc.value.trim();

  if (!title || !price || !desc) return;

  try {
    await db_saveFarmInfo(id ? id : null, title, desc, price, diff);
    resetFarmForm();
    loadDashboardData();
    showToast(id ? "Tabela de preços updated!" : "Novo item adicionado à tabela!");
  } catch (err) {
    console.error(err);
    showToast("Erro ao salvar preço.", "error");
  }
}

async function renderOrders() {
  const orders = await db_getOrders();
  ordersTableBody.innerHTML = "";

  if (orders.length === 0) {
    ordersTableBody.innerHTML = `
      <tr>
        <td colspan="5" class="py-6 text-center text-gray-500 italic text-xs">Nenhum pedido registrado no momento.</td>
      </tr>
    `;
    return;
  }

  orders.forEach(o => {
    // Formatar cores/classes com base no status selecionado
    let statusClass = "bg-white/5 border-white/20 text-white";
    if (o.status === "pago") {
      statusClass = "bg-green-950/40 border-green-800 text-green-400";
    } else if (o.status === "entregue") {
      statusClass = "bg-cyan-950/40 border-cyan-800 text-cyan-400";
    }

    const selectStatus = `
      <select class="bg-mafia-black border border-gray-800 text-[10px] md:text-xs rounded px-1.5 py-0.5 focus:outline-none focus:border-mafia-green font-semibold cursor-pointer text-center ${statusClass} select-order-status" data-id="${o.id}">
        <option value="pendente" class="bg-mafia-dark text-white" ${o.status === "pendente" ? "selected" : ""}>Pendente</option>
        <option value="pago" class="bg-mafia-dark text-green-400" ${o.status === "pago" ? "selected" : ""}>Pago</option>
        <option value="entregue" class="bg-mafia-dark text-cyan-400" ${o.status === "entregue" ? "selected" : ""}>Entregue</option>
      </select>
    `;

    const deleteBtn = `
      <button class="text-red-500 hover:text-red-400 font-semibold btn-delete-order" data-id="${o.id}" title="Excluir Pedido">
        <i class="fa-regular fa-trash-can text-xs md:text-sm"></i>
      </button>
    `;

    // Renderiza itens
    let itemsHtml = "";
    if (o.items && Array.isArray(o.items) && o.items.length > 0) {
      itemsHtml = `
        <div class="space-y-1">
          ${o.items.map(item => `
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-semibold text-gray-200">${item.product}</span>
              <span class="text-gray-400 font-mono text-[9px] bg-mafia-black/60 px-1.5 py-0.2 rounded border border-gray-800 font-bold">x${item.quantity}</span>
              ${item.subtotal ? `<span class="text-[9px] text-gray-400 font-mono">(${formatPriceBRL(item.subtotal)})</span>` : ''}
            </div>
          `).join("")}
        </div>
      `;
    } else {
      itemsHtml = `
        <div class="flex items-center gap-1.5">
          <span class="font-semibold text-gray-200">${o.product}</span>
          <span class="text-gray-400 font-mono text-[9px] bg-mafia-black/60 px-1.5 py-0.2 rounded border border-gray-800 font-bold">(${o.quantity})</span>
        </div>
      `;
    }

    // Calcula valor total formatado
    let totalValNumber = o.totalValue || 0;
    if (!totalValNumber && o.items && Array.isArray(o.items)) {
      totalValNumber = o.items.reduce((acc, i) => acc + (parseFloat(i.subtotal) || 0), 0);
    }
    const formattedTotal = totalValNumber > 0 
      ? `<div class="inline-flex items-center gap-1 bg-green-950/40 border border-green-800/60 px-2 py-0.5 rounded shadow-sm whitespace-nowrap">
           <i class="fa-solid fa-money-bill-wave text-mafia-greenLight text-[10px]"></i>
           <span class="font-mono font-bold text-xs md:text-sm text-mafia-greenNeon">${formatPriceBRL(totalValNumber)}</span>
         </div>`
      : `<span class="text-gray-500 font-mono text-[11px]">-</span>`;

    const row = `
      <tr class="text-[10px] md:text-xs text-gray-300">
        <td class="py-2.5 pl-2 font-bold text-white max-w-[80px] md:max-w-[130px] truncate" title="${o.faction}">${o.faction}</td>
        <td class="py-2.5 pr-2">
          ${itemsHtml}
        </td>
        <td class="py-2.5 text-right pr-2">
          ${formattedTotal}
        </td>
        <td class="py-2.5 text-center select-status-cell">
          ${selectStatus}
        </td>
        <td class="py-2.5 text-center">
          ${deleteBtn}
        </td>
      </tr>
    `;
    ordersTableBody.insertAdjacentHTML("beforeend", row);
  });

  // Vincula ouvintes para alteração de status
  document.querySelectorAll(".select-order-status").forEach(select => {
    select.addEventListener("change", async (e) => {
      const id = e.target.getAttribute("data-id");
      const newStatus = e.target.value;
      try {
        await db_updateOrderStatus(id, newStatus);
        showToast("Status do pedido atualizado!");
        loadDashboardData();
      } catch (err) {
        showToast("Erro ao atualizar status do pedido.", "error");
      }
    });
  });

  // Vincula ouvintes para exclusão de pedido
  document.querySelectorAll(".btn-delete-order").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const id = e.currentTarget.getAttribute("data-id");
      if (await showConfirm("Excluir Pedido", "Tem certeza que deseja remover este pedido permanentemente?")) {
        try {
          await db_deleteOrder(id);
          showToast("Pedido removido com sucesso!");
          loadDashboardData();
        } catch (err) {
          showToast("Erro ao excluir pedido.", "error");
        }
      }
    });
  });
}

async function handleOrderSubmit(e) {
  e.preventDefault();
  const faction = adminOrderFac.value.trim();
  const date = adminOrderDate.value;
  const status = adminOrderStatusSelect ? adminOrderStatusSelect.value : "pendente";

  if (!faction || !date) {
    showToast("Por favor, preencha a Família / Facção e a data do pedido.", "warning");
    return;
  }

  const rows = adminOrderItemsContainer.querySelectorAll(".order-item-row");
  if (rows.length === 0) {
    showToast("Adicione pelo menos um produto ao pedido.", "warning");
    return;
  }

  const items = [];
  let totalOrderSum = 0;
  let totalOrderQty = 0;

  for (const row of rows) {
    const selectEl = row.querySelector(".order-item-prod");
    const qtyEl = row.querySelector(".order-item-qty");
    const opt = selectEl ? selectEl.selectedOptions[0] : null;

    if (!opt || !opt.value) {
      showToast("Por favor, selecione o produto em todos os itens.", "warning");
      if (selectEl) selectEl.focus();
      return;
    }

    const qty = parseInt(qtyEl ? qtyEl.value : 0) || 0;
    if (qty <= 0) {
      showToast("A quantidade de cada produto deve ser maior que zero.", "warning");
      if (qtyEl) qtyEl.focus();
      return;
    }

    const unitPrice = parseFloat(opt.getAttribute("data-price")) || 0;
    const subtotal = unitPrice * qty;

    items.push({
      product: opt.value,
      quantity: qty,
      unitPrice: unitPrice,
      subtotal: subtotal
    });

    totalOrderSum += subtotal;
    totalOrderQty += qty;
  }

  try {
    await db_addOrder({
      faction,
      items,
      totalValue: totalOrderSum,
      totalQuantity: totalOrderQty,
      status,
      date
    });

    // Exibe o Recibo com Valor Total e Detalhamento
    if (orderReceiptModal) {
      if (receiptFacName) receiptFacName.innerText = faction;
      if (receiptDate) {
        let dateFormatted = date;
        try {
          const parts = date.split("-");
          if (parts.length === 3) dateFormatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
        } catch(e) {}
        receiptDate.innerText = dateFormatted;
      }

      if (receiptStatusBadge) {
        let statusLabel = "Pendente";
        let statusBg = "bg-white/5 border-white/20 text-white";
        if (status === "pago") {
          statusLabel = "Pago";
          statusBg = "bg-green-950 border-green-800 text-green-400";
        } else if (status === "entregue") {
          statusLabel = "Entregue";
          statusBg = "bg-cyan-950 border-cyan-800 text-cyan-400";
        }
        receiptStatusBadge.innerText = statusLabel;
        receiptStatusBadge.className = `font-bold uppercase text-[9px] px-2 py-0.5 rounded border ${statusBg}`;
      }

      if (receiptItemsTbody) {
        receiptItemsTbody.innerHTML = items.map(item => `
          <tr>
            <td class="py-2 px-3 font-semibold text-white">${item.product}</td>
            <td class="py-2 px-2 text-center font-mono text-gray-300 font-bold">${item.quantity}</td>
            <td class="py-2 px-2 text-right font-mono text-gray-400">${formatPriceBRL(item.unitPrice)}</td>
            <td class="py-2 px-3 text-right font-mono font-bold text-mafia-greenNeon">${formatPriceBRL(item.subtotal)}</td>
          </tr>
        `).join("");
      }

      if (receiptTotalItemsCount) {
        receiptTotalItemsCount.innerText = `${totalOrderQty} ${totalOrderQty === 1 ? 'item' : 'itens'} no total (${items.length} ${items.length === 1 ? 'produto diferente' : 'produtos diferentes'})`;
      }

      if (receiptTotalPrice) {
        receiptTotalPrice.innerText = formatPriceBRL(totalOrderSum);
      }

      orderReceiptModal.classList.remove("hidden");
    }

    // Resetar formulário mantendo 1 linha inicial limpa
    adminOrderForm.reset();
    adminOrderDate.value = new Date().toISOString().split("T")[0];
    if (adminOrderItemsContainer) {
      adminOrderItemsContainer.innerHTML = "";
      addOrderItemRow();
    }
    updateOrderTotals();

    loadDashboardData();
    showToast(`Pedido registrado com sucesso! Total: ${formatPriceBRL(totalOrderSum)}`);
  } catch (err) {
    console.error(err);
    showToast("Erro ao registrar pedido.", "error");
  }
}

async function renderPasswordsList() {
  try {
    const passwordsList = await db_getPasswords();
    console.log("PasswordsList obtido com sucesso:", passwordsList);

    if (!adminUsersListTbody) {
      console.warn("Elemento 'adminUsersListTbody' não encontrado no DOM.");
      return;
    }

    adminUsersListTbody.innerHTML = "";

    if (!passwordsList || passwordsList.length === 0) {
      adminUsersListTbody.innerHTML = `
        <tr>
          <td colspan="4" class="py-4 text-center text-gray-500 italic text-[10px]">Nenhum usuário registrado.</td>
        </tr>
      `;
      return;
    }

    passwordsList.forEach(p => {
      const roleBadge = p.role === "admin"
        ? `<span class="px-1.5 py-0.5 rounded text-[8px] font-bold bg-green-950 border border-green-800 text-green-400">Chefão</span>`
        : `<span class="px-1.5 py-0.5 rounded text-[8px] font-bold bg-white/5 border border-white/20 text-white">Membro</span>`;

      // Verificação super segura e tolerante a falhas do usuário logado
      let isCurrent = false;
      try {
        const sessionData = sessionStorage.getItem("mafia_session");
        if (sessionData) {
          const session = JSON.parse(sessionData);
          if (session && session.charId && p.charId) {
            isCurrent = String(session.charId) === String(p.charId);
          }
        }
      } catch (e) {
        console.error("Erro ao verificar sessão do usuário atual:", e);
      }

      const deleteTitle = isCurrent ? "Sua Senha de Login Atual (Bloqueado)" : "Excluir Senha";
      const btnClass = isCurrent ? "text-gray-600 cursor-not-allowed" : "text-red-500 hover:text-red-400";
      const deleteAction = isCurrent 
        ? `alert('Você não pode excluir o usuário que está usando para este login atual!')`
        : `handleDeletePassword('${p.id || p.password}')`;

      const charPreview = `
        <div class="flex items-center space-x-1.5 text-left">
          <img src="${getSafeAvatarUrl(p.charImage)}" alt="${p.charName || 'Membro'}" class="w-6 h-6 rounded-full object-cover border border-mafia-green/20" onerror="handleImageError(this)">
          <div class="min-w-0">
            <div class="font-bold text-gray-200 text-[10px] md:text-xs truncate max-w-[80px] md:max-w-[120px]">${p.charName || 'Desconhecido'}</div>
            <div class="text-[8px] text-gray-500 font-mono">ID: #${p.charId || '0'}</div>
          </div>
        </div>
      `;

      // Escapar strings com segurança convertendo para String primeiro
      const escapedName = p.charName ? String(p.charName).replace(/'/g, "\\'") : "";
      const escapedImg = p.charImage ? String(p.charImage).replace(/'/g, "\\'") : "";
      const escapedPass = p.password ? String(p.password).replace(/'/g, "\\'") : "";

      const row = `
        <tr class="text-xs text-gray-300 animate-fade-in">
          <td class="py-2.5 pl-2">${charPreview}</td>
          <td class="py-2.5 font-mono font-semibold">${p.password}</td>
          <td class="py-2.5">${roleBadge}</td>
          <td class="py-2.5 text-center space-x-2">
            <button class="text-mafia-greenLight hover:text-white font-semibold" onclick="openEditUserModal('${p.id || p.password}', '${escapedPass}', '${p.role}', '${p.charId || ''}', '${escapedName}', '${escapedImg}')" title="Editar Usuário">
              <i class="fa-regular fa-pen-to-square text-[11px]"></i>
            </button>
            <button class="${btnClass} font-semibold" onclick="${deleteAction}" title="${deleteTitle}">
              <i class="fa-regular fa-trash-can text-[11px]"></i>
            </button>
          </td>
        </tr>
      `;
      adminUsersListTbody.insertAdjacentHTML("beforeend", row);
    });
  } catch (error) {
    console.error("Erro crítico na renderização da lista de usuários:", error);
  }
}

// Funções para controle do Modal de Editar Usuários
window.openEditUserModal = function(id, password, role, charId, charName, charImage) {
  editUserDbId.value = id;
  editUserPass.value = password;
  editUserCharId.value = charId;
  editUserCharName.value = charName;
  editUserCharImage.value = charImage || "";
  editUserRole.value = role;
  editUserModal.classList.remove("hidden");
};

function closeEditUserModal() {
  editUserModal.classList.add("hidden");
  editUserForm.reset();
}

async function handleEditUserSubmit(e) {
  e.preventDefault();
  const id = editUserDbId.value;
  const password = editUserPass.value.trim();
  const role = editUserRole.value;
  const charId = editUserCharId.value.trim();
  const charName = editUserCharName.value.trim();
  const charImage = editUserCharImage.value.trim();

  if (!id || !password || !role || !charId || !charName) {
    showToast("Por favor, preencha todos os campos obrigatórios.", "error");
    return;
  }

  const btn = editUserForm.querySelector("button[type='submit']");
  const origContent = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> Salvando...`;

  try {
    await db_updatePassword(id, password, role, charId, charName, charImage);
    closeEditUserModal();
    showToast("Usuário atualizado com sucesso!");
    
    // Se o usuário editou o seu próprio perfil logado, atualiza imediatamente os dados visuais
    const sessionStr = sessionStorage.getItem("mafia_session");
    if (sessionStr) {
      const currentSession = JSON.parse(sessionStr);
      const isSelf = currentSession.id === id || currentSession.userDbId === id || currentSession.charId === charId || currentSession.charName === state.charName;
      if (isSelf) {
        state.charName = charName;
        state.charId = charId;
        state.charImage = getSafeAvatarUrl(charImage);
        state.role = role;
        state.currentPassword = password;

        sessionStorage.setItem("mafia_session", JSON.stringify({
          authenticated: true,
          role: role,
          password: password,
          charId: charId,
          charName: charName,
          charImage: state.charImage,
          userDbId: id
        }));

        headerCharName.innerText = charName;
        headerCharId.innerText = `ID: #${charId}`;
        if (headerCharPhoto) {
          headerCharPhoto.onerror = function() {
            handleImageError(this);
          };
          headerCharPhoto.src = state.charImage;
        }

        if (role === "admin") {
          userBadge.innerText = "Chefão";
          userBadge.className = "text-[9px] md:text-[10px] uppercase font-semibold tracking-widest px-2 py-0.5 rounded bg-mafia-green text-white border border-mafia-greenLight glow-green";
        } else {
          userBadge.innerText = "Membro";
          userBadge.className = "text-[9px] md:text-[10px] uppercase font-semibold tracking-widest px-2 py-0.5 rounded bg-white text-mafia-black border border-white";
          btnToggleAdminPanel.classList.add("hidden");
          adminPanel.classList.add("hidden");
          state.activeAdminTab = false;
        }
      }
    }

    loadDashboardData();
  } catch (error) {
    console.error(error);
    showToast(error.message || "Erro ao atualizar usuário.", "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = origContent;
  }
}


window.handleDeletePassword = async function(id) {
  if (await showConfirm("Revogar Acesso", "Tem certeza que deseja revogar esta senha? Ela não dará mais acesso ao painel.")) {
    try {
      await db_deletePassword(id);
      loadDashboardData();
      showToast("Senha revogada com sucesso!");
    } catch (err) {
      console.error(err);
      showToast("Erro ao remover senha.", "error");
    }
  }
};

async function handleAddPasswordSubmit(e) {
  e.preventDefault();
  const password = adminNewPass.value.trim();
  const role = adminPassRole.value;
  const charId = adminNewCharId.value.trim();
  const charName = adminNewCharName.value.trim();
  const charImage = adminNewCharImage.value.trim();

  if (!password || !role || !charId || !charName) {
    showToast("Por favor, preencha todos os campos obrigatórios.", "error");
    return;
  }

  try {
    await db_addPassword(password, role, charId, charName, charImage);
    adminPasswordForm.reset();
    loadDashboardData();
    showToast("Nova senha cadastrada com sucesso!");
  } catch (err) {
    console.error(err);
    showToast(err.message || "Erro ao registrar senha.", "error");
  }
}

async function handleClearAllMetas() {
  const firstConfirmation = await showConfirm("Zerar Banco de Metas", "ATENÇÃO! Esta ação é irreversível.\nDeseja REALMENTE excluir todas as metas enviadas pelos membros?");
  
  if (firstConfirmation) {
    const secondConfirmation = await showConfirm("Segunda Confirmação", "Atenção: Você quer zerar todas as metas acumuladas de todos os membros e resetar o ranking?");
    
    if (secondConfirmation) {
      const btn = btnDangerClearMetas;
      const origText = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> Zerando metas...`;

      try {
        await db_clearAllMetas();
        showToast("O banco de metas foi zerado! O ranking foi reiniciado.");
        loadDashboardData();
      } catch (err) {
        console.error(err);
        showToast("Erro ao tentar limpar banco de metas.", "error");
      } finally {
        btn.disabled = false;
        btn.innerHTML = origText;
      }
    }
  }
}
