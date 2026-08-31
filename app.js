import {
  db_checkPassword,
  db_addPassword,
  db_getPasswords,
  db_deletePassword,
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
// ESTADO DA APLICAÇÃO
// ==========================================
const state = {
  authenticated: false,
  role: null, // 'member' ou 'admin'
  activeAdminTab: false,
  currentPassword: "", // Senha usada no login atual
  charName: "",
  charId: "",
  charImage: ""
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

// Admin - Gerenciamento de Senhas
const adminPasswordForm = document.getElementById("admin-password-form");
const adminNewPass = document.getElementById("admin-new-pass");
const adminNewCharId = document.getElementById("admin-new-char-id");
const adminNewCharName = document.getElementById("admin-new-char-name");
const adminNewCharImage = document.getElementById("admin-new-char-image");
const adminPassRole = document.getElementById("admin-pass-role");
const adminPasswordsTableBody = document.getElementById("admin-passwords-table-body");

// Admin - Registrar Pedido
const adminOrderForm = document.getElementById("admin-order-form");
const adminOrderFac = document.getElementById("admin-order-fac");
const adminOrderProd = document.getElementById("admin-order-prod");
const adminOrderQty = document.getElementById("admin-order-qty");
const adminOrderDate = document.getElementById("admin-order-date");

// Admin - Configuração de Meta Semanal
const adminWeeklyGoalForm = document.getElementById("admin-weekly-goal-form");
const adminWeeklyIcon = document.getElementById("admin-weekly-icon");
const adminWeeklyPrize = document.getElementById("admin-weekly-prize");
const adminWeeklyValue = document.getElementById("admin-weekly-value");
const adminWeeklyTarget = document.getElementById("admin-weekly-target");

// Membro - Visualização do Prêmio da Semana
const weeklyPrizeIconContainer = document.getElementById("weekly-prize-icon-container");
const weeklyPrizeName = document.getElementById("weekly-prize-name");
const weeklyPrizeValue = document.getElementById("weekly-prize-value");
const weeklyPrizeTarget = document.getElementById("weekly-prize-target");

// Membro - Popup Tabela de Preços (Armas)
const priceTableModal = document.getElementById("price-table-modal");
const btnOpenPriceModal = document.getElementById("btn-open-price-modal");
const btnClosePriceModal = document.getElementById("btn-close-price-modal");
const btnClosePriceModalBottom = document.getElementById("btn-close-price-modal-bottom");
const priceTableBody = document.getElementById("price-table-body");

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

  const savedAuth = sessionStorage.getItem("mafia_session");
  if (savedAuth) {
    const session = JSON.parse(savedAuth);
    state.currentPassword = session.password || "";
    loginUser(session.role, session.charName, session.charId, session.charImage);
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

  // Escuta do Botão de Login Teste (Demonstrativo)
  const btnLoginTest = document.getElementById("btn-login-test");
  if (btnLoginTest) {
    btnLoginTest.addEventListener("click", handleLoginTestClick);
  }
  const btnLoginTestAdm = document.getElementById("btn-login-test-adm");
  if (btnLoginTestAdm) {
    btnLoginTestAdm.addEventListener("click", handleLoginTestAdmClick);
  }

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

  adminPasswordForm.addEventListener("submit", handleAddPasswordSubmit);
  adminWeeklyGoalForm.addEventListener("submit", handleWeeklyGoalSubmit);
  adminOrderForm.addEventListener("submit", handleOrderSubmit);

  adminProductAddForm.addEventListener("submit", handleProductAddSubmit);
  adminMaterialAddForm.addEventListener("submit", handleMaterialAddSubmit);

  adminFarmForm.addEventListener("submit", handleFarmSubmit);
  adminFarmCancel.addEventListener("click", resetFarmForm);

  btnDangerClearMetas.addEventListener("click", handleClearAllMetas);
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
        charImage: result.charImage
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
      loginUser(result.role, result.charName, result.charId, result.charImage);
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

// Handler do Login de Teste Demonstrativo
async function handleLoginTestClick(e) {
  e.preventDefault();
  
  const welcomeSequence = document.getElementById("login-welcome-sequence");
  const welcomeTextContainer = document.getElementById("welcome-text-container");
  const loginTestContainer = document.getElementById("login-test-container");
  const btnTest = document.getElementById("btn-login-test");

  btnTest.disabled = true;
  const origContent = btnTest.innerHTML;
  btnTest.innerHTML = `<i class="fa-solid fa-spinner animate-spin mr-1"></i> Acessando...`;

  // Informações do personagem de demonstração
  const testChar = {
    authenticated: true,
    role: "member", // Perfil como membro da organização
    password: "demonstrativo_teste",
    charId: "777",
    charName: "Membro Teste",
    charImage: "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png"
  };

  // Salva no sessionStorage para manter autenticado na simulação
  sessionStorage.setItem("mafia_session", JSON.stringify(testChar));

  // Ocultar elementos de login
  const loginTitle = loginScreen.querySelector("h2");
  if (loginTitle) loginTitle.classList.add("hidden");
  loginForm.classList.add("hidden");
  loginError.classList.add("hidden");
  if (loginTestContainer) loginTestContainer.classList.add("hidden");
  
  welcomeSequence.classList.remove("hidden");

  // Inicia a digitação de mensagens
  await typeMessage("Acessando credenciais de demonstração...", welcomeTextContainer, 1200);
  await typeMessage(`Seja bem-vindo, ${testChar.charName}...`, welcomeTextContainer, 1500);
  await typeMessage("Sempre lembre do nosso lema:", welcomeTextContainer, 1200);
  await typeMessage('"Não somos temidos pelo que fazemos, mas pelo que somos capazes de fazer."', welcomeTextContainer, 2800);

  // Efetua login
  loginUser(testChar.role, testChar.charName, testChar.charId, testChar.charImage);
  showToast("Modo de demonstração ativado!");

  // Restaura elementos da tela para futuras sessões
  if (loginTitle) loginTitle.classList.remove("hidden");
  loginForm.classList.remove("hidden");
  if (loginTestContainer) loginTestContainer.classList.remove("hidden");
  welcomeSequence.classList.add("hidden");
  
  btnTest.disabled = false;
  btnTest.innerHTML = origContent;
}

// Handler do Login de Teste Demonstrativo de ADM (Chefão)
async function handleLoginTestAdmClick(e) {
  e.preventDefault();
  
  const welcomeSequence = document.getElementById("login-welcome-sequence");
  const welcomeTextContainer = document.getElementById("welcome-text-container");
  const loginTestContainer = document.getElementById("login-test-container");
  const btnTestAdm = document.getElementById("btn-login-test-adm");

  btnTestAdm.disabled = true;
  const origContent = btnTestAdm.innerHTML;
  btnTestAdm.innerHTML = `<i class="fa-solid fa-spinner animate-spin mr-1"></i> Acessando...`;

  // Informações do personagem de demonstração ADM
  const testChar = {
    authenticated: true,
    role: "admin", // Perfil como Chefão da organização (Acesso ADM total)
    password: "demonstrativo_teste_adm",
    charId: "1",
    charName: "Don Vito (Teste)",
    charImage: "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png"
  };

  // Salva no sessionStorage para manter autenticado na simulação
  sessionStorage.setItem("mafia_session", JSON.stringify(testChar));

  // Ocultar elementos de login
  const loginTitle = loginScreen.querySelector("h2");
  if (loginTitle) loginTitle.classList.add("hidden");
  loginForm.classList.add("hidden");
  loginError.classList.add("hidden");
  if (loginTestContainer) loginTestContainer.classList.add("hidden");
  
  welcomeSequence.classList.remove("hidden");

  // Inicia a digitação de mensagens
  await typeMessage("Acessando credenciais de administração...", welcomeTextContainer, 1200);
  await typeMessage(`Seja bem-vindo, Don Vito...`, welcomeTextContainer, 1500);
  await typeMessage("Sempre lembre do nosso lema:", welcomeTextContainer, 1200);
  await typeMessage('"Não somos temidos pelo que fazemos, mas pelo que somos capazes de fazer."', welcomeTextContainer, 2800);

  // Efetua login
  loginUser(testChar.role, testChar.charName, testChar.charId, testChar.charImage);
  showToast("Modo de administração ativado!");

  // Restaura elementos da tela para futuras sessões
  if (loginTitle) loginTitle.classList.remove("hidden");
  loginForm.classList.remove("hidden");
  if (loginTestContainer) loginTestContainer.classList.remove("hidden");
  welcomeSequence.classList.add("hidden");
  
  btnTestAdm.disabled = false;
  btnTestAdm.innerHTML = origContent;
}

function loginUser(role, charName, charId, charImage) {
  state.authenticated = true;
  state.role = role;
  state.charName = charName || "";
  state.charId = charId || "";
  state.charImage = charImage || "";

  headerCharName.innerText = charName || "Desconhecido";
  headerCharId.innerText = `ID: #${charId || "0"}`;
  headerCharPhoto.src = charImage || "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png";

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
    await db_addMeta(name, product, quantity, date, inBau);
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
  weeklyPrizeTarget.innerText = goal.targetQuantity || "0";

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
    adminWeeklyTarget.value = goal.targetQuantity || 500;
  }
}

async function handleWeeklyGoalSubmit(e) {
  e.preventDefault();
  const icon = adminWeeklyIcon.value;
  const prize = adminWeeklyPrize.value.trim();
  const value = adminWeeklyValue.value.trim();
  const target = parseInt(adminWeeklyTarget.value) || 0;

  if (!prize || !value || target <= 0) {
    showToast("Por favor, preencha todos os campos da meta.", "error");
    return;
  }

  try {
    await db_saveWeeklyGoal(icon, prize, value, target);
    showToast("Meta Semanal salva com sucesso!");
    loadDashboardData();
  } catch (err) {
    console.error(err);
    showToast("Erro ao salvar meta semanal.", "error");
  }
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

      const row = `
        <tr class="text-xs text-gray-300">
          <td class="py-2.5 pr-2 font-bold text-gray-100">
            <div>${item.title}</div>
            <div class="text-[9px] text-gray-500 font-normal italic leading-tight mt-0.5">${item.desc}</div>
          </td>
          <td class="py-2.5">
            <span class="px-1.5 py-0.5 rounded border text-[9px] font-bold ${catColor}">${item.difficulty}</span>
          </td>
          <td class="py-2.5 text-right font-mono font-bold text-mafia-greenNeon pr-2">${item.price}</td>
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

  adminOrderProd.innerHTML = `<option value="" disabled selected>Selecione um produto</option>`;
  products.forEach(p => {
    adminOrderProd.insertAdjacentHTML("beforeend", `<option value="${p.name}">${p.name}</option>`);
  });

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
  const target = goal.targetQuantity || 500;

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
          <i class="fa-solid fa-crown text-white text-2xl mb-0.5 filter drop-shadow-[0_0_8px_rgba(74,222,128,0.6)] animate-bounce"></i>
          <div class="w-12 h-12 rounded-full bg-green-950/40 border-2 border-mafia-greenLight flex items-center justify-center font-bold text-mafia-greenNeon text-base shadow-lg mb-1.5">1º</div>
          <span class="text-xs font-mafia font-bold text-white max-w-[85px] truncate text-center" title="${membro.name}">${membro.name}</span>
          <span class="text-[9px] bg-mafia-green/20 border border-mafia-greenLight/30 text-mafia-greenNeon font-bold px-2 py-0.5 rounded-full mt-1">${membro.totalQuantity} items</span>
        </div>
      `;
    } else if (membro.pos === 2) {
      podiumHtml = `
        <div class="flex flex-col items-center">
          <div class="w-10 h-10 rounded-full bg-gray-900 border border-gray-400 flex items-center justify-center font-bold text-gray-200 text-sm shadow mb-1.5">2º</div>
          <span class="text-[11px] font-mafia font-bold text-gray-300 max-w-[75px] truncate text-center" title="${membro.name}">${membro.name}</span>
          <span class="text-[9px] bg-white/5 border border-white/20 text-white font-bold px-2 py-0.5 rounded-full mt-1">${membro.totalQuantity} items</span>
        </div>
      `;
    } else if (membro.pos === 3) {
      podiumHtml = `
        <div class="flex flex-col items-center">
          <div class="w-9 h-9 rounded-full bg-green-950/20 border border-green-800 flex items-center justify-center font-bold text-green-600 text-xs shadow mb-1.5">3º</div>
          <span class="text-[11px] font-mafia font-bold text-green-700 max-w-[65px] truncate text-center" title="${membro.name}">${membro.name}</span>
          <span class="text-[9px] bg-green-950/30 border border-green-900/30 text-green-500 font-bold px-1.5 py-0.5 rounded-full mt-1">${membro.totalQuantity} items</span>
        </div>
      `;
    }
    podiumContainer.innerHTML += podiumHtml;
  });

  if (ranking.length === 1) {
    podiumContainer.insertAdjacentHTML("afterbegin", `<div class="w-10 opacity-0"></div>`);
    podiumContainer.insertAdjacentHTML("beforeend", `<div class="w-9 opacity-0"></div>`);
  }

  ranking.forEach((membro, index) => {
    let positionBadge = "";
    if (index === 0) positionBadge = `<span class="text-mafia-greenLight font-bold"><i class="fa-solid fa-medal"></i> 1</span>`;
    else if (index === 1) positionBadge = `<span class="text-white font-bold"><i class="fa-solid fa-medal"></i> 2</span>`;
    else if (index === 2) positionBadge = `<span class="text-green-700 font-bold"><i class="fa-solid fa-medal"></i> 3</span>`;
    else positionBadge = `<span class="text-gray-500">${index + 1}</span>`;

    const productsDetails = Object.entries(membro.products)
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
          <div class="font-semibold text-gray-200">${membro.name}</div>
          <div class="text-[9px] text-gray-500 font-normal italic max-w-[150px] md:max-w-xs truncate" title="${productsDetails}">
            ${productsDetails}
          </div>
          <div class="w-full bg-mafia-black/80 border border-gray-800/80 rounded-full h-1.5 mt-1 overflow-hidden">
            <div class="${progressColor} h-full rounded-full transition-all duration-500" style="width: ${percentage}%"></div>
          </div>
        </td>
        <td class="py-2.5 px-3 text-center text-gray-500 text-[10px] md:text-xs font-mono">${membro.metasCount} envios</td>
        <td class="py-2.5 px-3 text-right pr-3 flex items-center justify-end h-[50px]">${targetBadge}</td>
      </tr>
    `;
    rankingTableBody.insertAdjacentHTML("beforeend", row);
  });
}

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
        <td class="py-2.5 text-mafia-greenLight font-semibold">${item.price}</td>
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
  const tableBody = document.getElementById("orders-table-body");
  const mobileList = document.getElementById("orders-mobile-list");
  
  tableBody.innerHTML = "";
  if (mobileList) mobileList.innerHTML = "";

  if (orders.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="6" class="py-6 text-center text-gray-500 italic text-xs">Nenhum pedido registrado no momento.</td>
      </tr>
    `;
    if (mobileList) {
      mobileList.innerHTML = `<p class="text-xs text-gray-500 italic text-center py-6">Nenhum pedido registrado no momento.</p>`;
    }
    return;
  }

  orders.forEach(o => {
    let dateFormatted = o.date;
    try {
      const parts = o.date.split("-");
      if (parts.length === 3) dateFormatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
    } catch(e){}

    let statusBadge = "";
    if (o.status === "entregue") {
      statusBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-950/40 border border-cyan-800 text-cyan-400 flex items-center justify-center gap-1 shadow-sm"><i class="fa-solid fa-box-open text-[9px]"></i> Entregue</span>`;
    } else if (o.status === "pago") {
      statusBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-green-950/40 border border-green-800 text-mafia-greenNeon flex items-center justify-center gap-1 shadow-sm"><i class="fa-solid fa-circle-check text-[9px]"></i> Pago</span>`;
    } else {
      statusBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-white/5 border border-white/20 text-white flex items-center justify-center gap-1 shadow-sm"><i class="fa-solid fa-clock text-[9px]"></i> Pendente</span>`;
    }

    let adminBtnsDesktop = "";
    let adminBtnsMobile = "";
    if (state.role === "admin") {
      let payAction = "";
      let deliverAction = "";

      if (o.status === "pendente") {
        payAction = `<button class="text-green-500 hover:text-green-400 font-semibold" onclick="handleUpdateOrderStatus('${o.id}', 'pago')" title="Marcar como Pago"><i class="fa-solid fa-hand-holding-dollar text-xs"></i></button>`;
        deliverAction = `<button class="text-cyan-500 hover:text-cyan-400 font-semibold" onclick="handleUpdateOrderStatus('${o.id}', 'entregue')" title="Marcar como Entregue"><i class="fa-solid fa-truck text-xs"></i></button>`;
      } else if (o.status === "pago") {
        payAction = `<span class="text-green-800/60 select-none" title="Pago"><i class="fa-solid fa-circle-check text-xs"></i></span>`;
        deliverAction = `<button class="text-cyan-500 hover:text-cyan-400 font-semibold" onclick="handleUpdateOrderStatus('${o.id}', 'entregue')" title="Marcar como Entregue"><i class="fa-solid fa-truck text-xs"></i></button>`;
      } else if (o.status === "entregue") {
        payAction = `<span class="text-green-800/60 select-none" title="Pago"><i class="fa-solid fa-circle-check text-xs"></i></span>`;
        deliverAction = `<span class="text-cyan-800/60 select-none" title="Entregue"><i class="fa-solid fa-box-open text-xs"></i></span>`;
      }

      const deleteBtn = `<button class="text-red-500 hover:text-red-400 font-semibold btn-delete-order" onclick="handleDeleteOrder('${o.id}')" title="Remover Pedido"><i class="fa-regular fa-trash-can text-xs"></i></button>`;

      adminBtnsDesktop = `
        <div class="flex items-center justify-center gap-2.5">
          ${payAction}
          ${deliverAction}
          ${deleteBtn}
        </div>
      `;

      adminBtnsMobile = `
        <div class="flex items-center justify-end gap-2 mt-2.5 pt-2 border-t border-gray-800/40">
          <span class="text-[9px] text-gray-500 uppercase tracking-wider font-bold mr-auto">Ações ADM:</span>
          ${o.status === "pendente" ? `<button class="text-[10px] text-green-400 bg-green-950/20 border border-green-900/40 rounded px-2 py-0.5 flex items-center gap-1 font-semibold" onclick="handleUpdateOrderStatus('${o.id}', 'pago')"><i class="fa-solid fa-hand-holding-dollar text-[9px]"></i> Pago</button>` : ""}
          ${o.status !== "entregue" ? `<button class="text-[10px] text-cyan-400 bg-cyan-950/20 border border-cyan-900/40 rounded px-2 py-0.5 flex items-center gap-1 font-semibold" onclick="handleUpdateOrderStatus('${o.id}', 'entregue')"><i class="fa-solid fa-truck text-[9px]"></i> Entregar</button>` : ""}
          <button class="text-[10px] text-red-400 bg-red-950/20 border border-red-900/40 rounded px-2 py-0.5 flex items-center gap-1 font-semibold" onclick="handleDeleteOrder('${o.id}')"><i class="fa-regular fa-trash-can text-[9px]"></i> Excluir</button>
        </div>
      `;
    }

    const row = `
      <tr class="text-[11px] md:text-xs text-gray-300">
        <td class="py-2.5 pl-3 font-mono font-semibold text-gray-500">${dateFormatted}</td>
        <td class="py-2.5 font-bold text-white">${o.faction}</td>
        <td class="py-2.5 text-gray-200">${o.product}</td>
        <td class="py-2.5 text-center font-mono font-bold">${o.quantity}</td>
        <td class="py-2.5 text-right pr-3 flex items-center justify-end h-[45px]">${statusBadge}</td>
        <td class="admin-action-cell hidden py-2.5 text-center">${adminBtnsDesktop}</td>
      </tr>
    `;
    tableBody.insertAdjacentHTML("beforeend", row);

    if (mobileList) {
      const card = `
        <div class="bg-mafia-dark/40 border border-gray-800/80 rounded-md p-3 space-y-2 transition hover:bg-mafia-dark/70 animate-fade-in">
          <div class="flex justify-between items-center">
            <span class="text-xs font-bold text-white">${o.faction}</span>
            ${statusBadge}
          </div>
          <div class="flex justify-between items-center text-[11px] text-gray-400">
            <div>Produto: <span class="font-bold text-gray-200">${o.product}</span></div>
            <div>Qtd: <span class="font-bold font-mono text-white">${o.quantity}</span></div>
          </div>
          <div class="text-[9px] text-gray-500 font-mono">
            Registrado em: ${dateFormatted}
          </div>
          ${adminBtnsMobile}
        </div>
      `;
      mobileList.insertAdjacentHTML("beforeend", card);
    }
  });
}

window.handleUpdateOrderStatus = async function(id, newStatus) {
  let label = "PAGO";
  if (newStatus === "entregue") label = "ENTREGUE";
  else if (newStatus === "pendente") label = "PENDENTE";

  if (await showConfirm("Alterar Status", `Deseja marcar este pedido como ${label}?`)) {
    try {
      await db_updateOrderStatus(id, newStatus);
      loadDashboardData();
      showToast(`Pedido atualizado para ${label}!`);
    } catch(e) {
      showToast("Erro ao atualizar status do pedido.", "error");
    }
  }
};

window.handlePayOrder = async function(id) {
  window.handleUpdateOrderStatus(id, "pago");
};

window.handleDeleteOrder = async function(id) {
  if (await showConfirm("Excluir Pedido", "Tem certeza que deseja remover este pedido permanentemente?")) {
    try {
      await db_deleteOrder(id);
      loadDashboardData();
      showToast("Pedido removido!");
    } catch(e) {
      showToast("Erro ao remover pedido.", "error");
    }
  }
};

async function handleOrderSubmit(e) {
  e.preventDefault();
  const faction = adminOrderFac.value.trim();
  const product = adminOrderProd.value;
  const quantity = parseInt(adminOrderQty.value) || 0;
  const date = adminOrderDate.value;
  const statusVal = document.querySelector('input[name="admin-order-status"]:checked').value;

  if (!faction || !product || quantity <= 0 || !date) return;

  try {
    await db_addOrder(faction, product, quantity, statusVal, date);
    adminOrderForm.reset();
    adminOrderDate.value = new Date().toISOString().split("T")[0];
    loadDashboardData();
    showToast("Pedido registrado com sucesso!");
  } catch (err) {
    console.error(err);
    showToast("Erro ao registrar pedido.", "error");
  }
}

async function renderPasswordsList() {
  const passwordsList = await db_getPasswords();
  adminPasswordsTableBody.innerHTML = "";

  if (passwordsList.length === 0) {
    adminPasswordsTableBody.innerHTML = `
      <tr>
        <td colspan="4" class="py-4 text-center text-gray-500 italic text-[10px]">Nenhuma senha registrada.</td>
      </tr>
    `;
    return;
  }

  passwordsList.forEach(p => {
    const roleBadge = p.role === "admin"
      ? `<span class="px-1.5 py-0.5 rounded text-[8px] font-bold bg-green-950 border border-green-800 text-green-400">Chefão</span>`
      : `<span class="px-1.5 py-0.5 rounded text-[8px] font-bold bg-white/5 border border-white/20 text-white">Membro</span>`;

    const isCurrent = (p.password === state.currentPassword);
    const deleteTitle = isCurrent ? "Sua Senha de Login Atual (Bloqueado)" : "Excluir Senha";
    const btnClass = isCurrent ? "text-gray-600 cursor-not-allowed" : "text-red-500 hover:text-red-400";
    const deleteAction = isCurrent 
      ? `alert('Você não pode excluir a senha que está usando para este login atual!')`
      : `handleDeletePassword('${p.id}')`;

    const charPreview = `
      <div class="flex items-center space-x-1.5 text-left">
        <img src="${p.charImage || 'https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png'}" class="w-6 h-6 rounded-full object-cover border border-mafia-green/20">
        <div class="min-w-0">
          <div class="font-bold text-gray-200 text-[10px] md:text-xs truncate max-w-[80px] md:max-w-[120px]">${p.charName || 'Desconhecido'}</div>
          <div class="text-[8px] text-gray-500 font-mono">ID: #${p.charId || '0'}</div>
        </div>
      </div>
    `;

    const row = `
      <tr class="text-xs text-gray-300">
        <td class="py-2 pl-2 font-mono font-semibold">${p.password}</td>
        <td class="py-2">${charPreview}</td>
        <td class="py-2">${roleBadge}</td>
        <td class="py-2 text-center">
          <button class="${btnClass} font-semibold" onclick="${deleteAction}" title="${deleteTitle}">
            <i class="fa-regular fa-trash-can text-[10px]"></i>
          </button>
        </td>
      </tr>
    `;
    adminPasswordsTableBody.insertAdjacentHTML("beforeend", row);
  });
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
