import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

// Variáveis para instâncias do Firebase
let app = null;
let firestore = null;
let isFirebaseInitialized = false;

// Métodos do Firestore importados dinamicamente se configurado
let firebaseDoc, firebaseGetDoc, firebaseSetDoc, firebaseUpdateDoc, firebaseAddDoc, firebaseGetDocs, firebaseDeleteDoc, firebaseCollection, firebaseQuery, firebaseOrderBy, firebaseWhere;

// Inicializa a tabela local sempre como plano de contingência (fallback)
setupDefaultLocalData();

// Função de inicialização sob demanda (Lazy Loading) para evitar travamento do site ao carregar
async function initFirebase() {
  if (isFirebaseConfigured && !isFirebaseInitialized) {
    try {
      const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js");
      const firestoreModule = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
      
      app = initializeApp(firebaseConfig);
      firestore = firestoreModule.getFirestore(app);
      
      firebaseDoc = firestoreModule.doc;
      firebaseGetDoc = firestoreModule.getDoc;
      firebaseSetDoc = firestoreModule.setDoc;
      firebaseUpdateDoc = firestoreModule.updateDoc;
      firebaseAddDoc = firestoreModule.addDoc;
      firebaseGetDocs = firestoreModule.getDocs;
      firebaseDeleteDoc = firestoreModule.deleteDoc;
      firebaseCollection = firestoreModule.collection;
      firebaseQuery = firestoreModule.query;
      firebaseOrderBy = firestoreModule.orderBy;
      firebaseWhere = firestoreModule.where;
      
      isFirebaseInitialized = true;
      console.log("Firebase inicializado sob demanda.");
      
      // Inicializar documentos de configurações padrão caso não existam
      await setupDefaultFirebaseDocs();
    } catch (error) {
      console.error("Erro ao inicializar o Firebase:", error);
      throw new Error(`Falha ao carregar scripts do Firebase. Detalhe: ${error.message}`);
    }
  }
}

// ==========================================
// FUNÇÕES AUXILIARES DE INICIALIZAÇÃO
// ==========================================

// Configura valores padrão no Firebase
async function setupDefaultFirebaseDocs() {
  try {
    const passwordsRef = firebaseCollection(firestore, "passwords");
    const passwordsSnap = await firebaseGetDocs(passwordsRef);
    if (passwordsSnap.empty) {
      await firebaseAddDoc(passwordsRef, {
        password: "123",
        role: "member",
        charId: "102",
        charName: "Tony Montana",
        charImage: "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png",
        timestamp: Date.now()
      });
      await firebaseAddDoc(passwordsRef, {
        password: "admin",
        role: "admin",
        charId: "1",
        charName: "Don Vito",
        charImage: "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png",
        timestamp: Date.now() + 1000
      });
    }

    const goalRef = firebaseDoc(firestore, "settings", "weekly_goal");
    const goalSnap = await firebaseGetDoc(goalRef);
    if (!goalSnap.exists()) {
      await firebaseSetDoc(goalRef, {
        icon: "car",
        prize: "Carro Importado Turbo",
        value: "R$ 800.000",
        targetQuantity: 500,
        timestamp: Date.now()
      });
    }

    const productsRef = firebaseCollection(firestore, "products");
    const productsSnap = await firebaseGetDocs(productsRef);
    if (productsSnap.empty) {
      const defaultProducts = ["Maconha", "Cocaína", "Armas", "Munições", "Dinheiro Sujo"];
      for (const prod of defaultProducts) {
        await firebaseAddDoc(productsRef, { name: prod, timestamp: Date.now() });
      }
    }

    const materialsRef = firebaseCollection(firestore, "materials");
    const materialsSnap = await firebaseGetDocs(materialsRef);
    if (materialsSnap.empty) {
      const defaultMaterials = ["Folha de Coca", "Fertilizante", "Cápsula de Munição", "Molas/Ferro"];
      for (const mat of defaultMaterials) {
        await firebaseAddDoc(materialsRef, { name: mat, timestamp: Date.now() });
      }
    }

    const farmRef = firebaseCollection(firestore, "farm_info");
    const farmSnap = await firebaseGetDocs(farmRef);
    if (farmSnap.empty) {
      const defaultWeapons = [
        { title: "Glock-18", desc: "Acompanha 2 carregadores.", price: "R$ 120.000", difficulty: "Pistola" },
        { title: "Fuzil G3", desc: "Acompanha 3 carregadores de 30 rounds.", price: "R$ 450.000", difficulty: "Fuzil" },
        { title: "Munição de Fuzil (x100)", desc: "Pacote lacrado de projéteis.", price: "R$ 40.000", difficulty: "Munição" },
        { title: "Colete Balístico", desc: "Nível IIIA - Proteção reforçada.", price: "R$ 30.000", difficulty: "Equipamento" }
      ];
      for (const weapon of defaultWeapons) {
        await firebaseAddDoc(farmRef, weapon);
      }
    }

    const ordersRef = firebaseCollection(firestore, "orders");
    const ordersSnap = await firebaseGetDocs(ordersRef);
    if (ordersSnap.empty) {
      await firebaseAddDoc(ordersRef, { faction: "Ballas", product: "Maconha", quantity: 500, status: "pago", date: new Date().toISOString().split("T")[0], timestamp: Date.now() });
      await firebaseAddDoc(ordersRef, { faction: "Vagos", product: "Armas", quantity: 15, status: "pendente", date: new Date().toISOString().split("T")[0], timestamp: Date.now() - 60000 });
    }
  } catch (err) {
    console.warn("Erro ao configurar documentos padrão do Firebase: ", err);
  }
}

// Configura valores padrão no LocalStorage para testes sem Firebase
function setupDefaultLocalData() {
  if (!localStorage.getItem("mafia_passwords")) {
    localStorage.setItem("mafia_passwords", JSON.stringify([
      {
        id: "pass_1",
        password: "123",
        role: "member",
        charId: "102",
        charName: "Tony Montana",
        charImage: "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png",
        timestamp: Date.now() - 100000
      },
      {
        id: "pass_2",
        password: "admin",
        role: "admin",
        charId: "1",
        charName: "Don Vito",
        charImage: "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png",
        timestamp: Date.now()
      }
    ]));
  }
  if (!localStorage.getItem("mafia_weekly_goal")) {
    localStorage.setItem("mafia_weekly_goal", JSON.stringify({
      icon: "car",
      prize: "Carro Importado Turbo",
      value: "R$ 800.000",
      targetQuantity: 500,
      timestamp: Date.now()
    }));
  }
  if (!localStorage.getItem("mafia_products")) {
    localStorage.setItem("mafia_products", JSON.stringify([
      { id: "pr_1", name: "Maconha", timestamp: Date.now() - 50000 },
      { id: "pr_2", name: "Cocaína", timestamp: Date.now() - 40000 },
      { id: "pr_3", name: "Armas", timestamp: Date.now() - 30000 },
      { id: "pr_4", name: "Munições", timestamp: Date.now() - 20000 },
      { id: "pr_5", name: "Dinheiro Sujo", timestamp: Date.now() }
    ]));
  }
  if (!localStorage.getItem("mafia_materials")) {
    localStorage.setItem("mafia_materials", JSON.stringify([
      { id: "mat_1", name: "Folha de Coca", timestamp: Date.now() - 40000 },
      { id: "mat_2", name: "Fertilizante", timestamp: Date.now() - 30000 },
      { id: "mat_3", name: "Cápsula de Munição", timestamp: Date.now() - 20000 },
      { id: "mat_4", name: "Molas/Ferro", timestamp: Date.now() }
    ]));
  }
  if (!localStorage.getItem("mafia_farm_info")) {
    localStorage.setItem("mafia_farm_info", JSON.stringify([
      { id: "1", title: "Glock-18", desc: "Acompanha 2 carregadores.", price: "R$ 120.000", difficulty: "Pistola" },
      { id: "2", title: "Fuzil G3", desc: "Acompanha 3 carregadores de 30 rounds.", price: "R$ 450.000", difficulty: "Fuzil" },
      { id: "3", title: "Munição de Fuzil (x100)", desc: "Pacote lacrado de projéteis.", price: "R$ 40.000", difficulty: "Munição" },
      { id: "4", title: "Colete Balístico", desc: "Nível IIIA - Proteção reforçada.", price: "R$ 30.000", difficulty: "Equipamento" }
    ]));
  }
  if (!localStorage.getItem("mafia_metas")) {
    localStorage.setItem("mafia_metas", JSON.stringify([
      { id: "m1", name: "Passaporte 102", product: "Maconha", quantity: 500, date: "2026-08-29", inBau: true, timestamp: Date.now() - 86400000 },
      { id: "m2", name: "Tito Corleone", product: "Cocaína", quantity: 200, date: "2026-08-30", inBau: true, timestamp: Date.now() },
      { id: "m3", name: "Passaporte 102", product: "Cocaína", quantity: 150, date: "2026-08-30", inBau: false, timestamp: Date.now() - 3600000 }
    ]));
  }
  if (!localStorage.getItem("mafia_orders")) {
    localStorage.setItem("mafia_orders", JSON.stringify([
      { id: "o1", faction: "Ballas", product: "Maconha", quantity: 500, status: "pago", date: "2026-08-29", timestamp: Date.now() - 86400000 },
      { id: "o2", faction: "Vagos", product: "Armas", quantity: 15, status: "pendente", date: "2026-08-30", timestamp: Date.now() }
    ]));
  }
}

// ==========================================
// MÉTODOS PÚBLICOS DO COMPONENTE DB
// ==========================================

// 1. Verificação de senha
export async function db_checkPassword(enteredPassword) {
  const checkPassword = enteredPassword.trim().toLowerCase();

  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const passwordsRef = firebaseCollection(firestore, "passwords");
        const q = firebaseQuery(passwordsRef, firebaseWhere("password", "==", checkPassword));
        const querySnapshot = await firebaseGetDocs(q);
        
        if (!querySnapshot.empty) {
          const doc = querySnapshot.docs[0];
          const docData = doc.data();
          return {
            authenticated: true,
            role: docData.role,
            charId: docData.charId || "0",
            charName: docData.charName || "Desconhecido",
            charImage: docData.charImage || "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png",
            userDbId: doc.id
          };
        }
      }
    } catch (error) {
      console.error("Erro ao autenticar no Firebase:", error);
      throw new Error(`Erro na conexão com o Firebase: ${error.message}`);
    }
  }

  // Fallback LocalStorage (Case-Insensitive)
  const list = JSON.parse(localStorage.getItem("mafia_passwords") || "[]");
  const match = list.find(item => item.password.trim().toLowerCase() === checkPassword);
  if (match) {
    return {
      authenticated: true,
      role: match.role,
      charId: match.charId || "0",
      charName: match.charName || "Desconhecido",
      charImage: match.charImage || "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png",
      userDbId: match.id || ""
    };
  }
  return { authenticated: false, role: null };
}

// 2. Registrar Nova Senha
export async function db_addPassword(password, role, charId, charName, charImage) {
  const defaultImg = "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png";
  const passwordData = {
    password: password.trim().toLowerCase(),
    role: role,
    charId: charId.trim(),
    charName: charName.trim(),
    charImage: charImage.trim() || defaultImg,
    timestamp: Date.now()
  };

  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const passwordsRef = firebaseCollection(firestore, "passwords");
        const q = firebaseQuery(passwordsRef, firebaseWhere("password", "==", passwordData.password));
        const querySnapshot = await firebaseGetDocs(q);
        if (!querySnapshot.empty) {
          throw new Error("Esta senha já está registrada no sistema.");
        }
        await firebaseAddDoc(passwordsRef, passwordData);
        return true;
      }
    } catch (error) {
      console.error("Erro ao registrar senha no Firebase:", error);
      throw error;
    }
  }

  const list = JSON.parse(localStorage.getItem("mafia_passwords") || "[]");
  const duplicate = list.find(item => item.password === passwordData.password);
  if (duplicate) {
    throw new Error("Esta senha já está registrada no sistema.");
  }
  passwordData.id = "p_pass_" + Date.now();
  list.push(passwordData);
  localStorage.setItem("mafia_passwords", JSON.stringify(list));
  return true;
}

// 3. Obter todas as senhas registradas (Admin)
export async function db_getPasswords() {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const passwordsRef = firebaseCollection(firestore, "passwords");
        const querySnapshot = await firebaseGetDocs(passwordsRef);
        const list = [];
        querySnapshot.forEach((doc) => {
          list.push({ id: doc.id, ...doc.data() });
        });
        return list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      }
    } catch (error) {
      console.error("Erro ao obter senhas do Firebase:", error);
    }
  }

  const list = JSON.parse(localStorage.getItem("mafia_passwords") || "[]");
  return list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

// 4. Deletar Senha (Admin)
export async function db_deletePassword(id) {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseDeleteDoc(firebaseDoc(firestore, "passwords", id));
        return true;
      }
    } catch (error) {
      console.error("Erro ao deletar senha no Firebase:", error);
      throw error;
    }
  }

  let list = JSON.parse(localStorage.getItem("mafia_passwords") || "[]");
  list = list.filter(item => item.id !== id);
  localStorage.setItem("mafia_passwords", JSON.stringify(list));
  return true;
}

// 4b. Atualizar Usuário / Senha (Admin)
export async function db_updatePassword(id, password, role, charId, charName, charImage) {
  const defaultImg = "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png";
  const updatedData = {
    password: password.trim().toLowerCase(),
    role: role,
    charId: charId.trim(),
    charName: charName.trim(),
    charImage: charImage.trim() || defaultImg
  };

  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        // Verificar se a nova senha coincide com outra senha existente (de outro documento)
        const passwordsRef = firebaseCollection(firestore, "passwords");
        const q = firebaseQuery(passwordsRef, firebaseWhere("password", "==", updatedData.password));
        const querySnapshot = await firebaseGetDocs(q);
        const otherDoc = querySnapshot.docs.find(doc => doc.id !== id);
        if (otherDoc) {
          throw new Error("Esta senha já está registrada para outro usuário.");
        }
        
        await firebaseUpdateDoc(firebaseDoc(firestore, "passwords", id), updatedData);
        return true;
      }
    } catch (error) {
      console.error("Erro ao atualizar senha no Firebase:", error);
      throw error;
    }
  }

  let list = JSON.parse(localStorage.getItem("mafia_passwords") || "[]");
  const otherMatch = list.find(item => item.password === updatedData.password && item.id !== id);
  if (otherMatch) {
    throw new Error("Esta senha já está registrada para outro usuário.");
  }
  
  list = list.map(item => {
    if (item.id === id) {
      return { ...item, ...updatedData };
    }
    return item;
  });
  localStorage.setItem("mafia_passwords", JSON.stringify(list));
  return true;
}


// ==========================================
// Meta Semanal
// ==========================================

export async function db_getWeeklyGoal() {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const goalRef = firebaseDoc(firestore, "settings", "weekly_goal");
        const docSnap = await firebaseGetDoc(goalRef);
        if (docSnap.exists()) {
          return docSnap.data();
        }
      }
    } catch (error) {
      console.error("Erro ao buscar meta semanal no Firebase:", error);
    }
  }

  return JSON.parse(localStorage.getItem("mafia_weekly_goal") || '{"icon":"car","prize":"Carro Importado Turbo","value":"R$ 800.000","targetQuantity":500,"item1Product":"Peças de Armas","item1Quantity":300,"item2Product":"Munição","item2Quantity":200}');
}

export async function db_saveWeeklyGoal(icon, prize, value, targetQuantity, item1Product, item1Quantity, item2Product, item2Quantity) {
  const q1 = parseInt(item1Quantity) || 0;
  const q2 = parseInt(item2Quantity) || 0;
  const total = (q1 + q2) > 0 ? (q1 + q2) : (parseInt(targetQuantity) || 500);

  const goalData = {
    icon: (icon || "car").trim(),
    prize: (prize || "").trim(),
    value: (value || "").trim(),
    targetQuantity: total,
    item1Product: (item1Product || "").trim(),
    item1Quantity: q1,
    item2Product: (item2Product || "").trim(),
    item2Quantity: q2,
    timestamp: Date.now()
  };

  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const goalRef = firebaseDoc(firestore, "settings", "weekly_goal");
        await firebaseSetDoc(goalRef, goalData);
        return true;
      }
    } catch (error) {
      console.error("Erro ao salvar meta semanal no Firebase:", error);
      throw error;
    }
  }

  localStorage.setItem("mafia_weekly_goal", JSON.stringify(goalData));
  return true;
}

// ==========================================
// MÉTODOS DE METAS ENVIADAS (METAS)
// ==========================================

export async function db_addMeta(name, product, quantity, date, inBau, photo, charId = "", userDbId = "") {
  const metaData = {
    name: name.trim(),
    product: product.trim(),
    quantity: parseInt(quantity) || 0,
    date: date || new Date().toISOString().split("T")[0],
    inBau: inBau === true || inBau === "sim",
    photo: (photo || "").trim(),
    charId: String(charId || "").trim(),
    userDbId: String(userDbId || "").trim(),
    timestamp: Date.now()
  };

  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseAddDoc(firebaseCollection(firestore, "metas"), metaData);
        return true;
      }
    } catch (error) {
      console.error("Erro ao adicionar meta no Firebase:", error);
      throw error;
    }
  }

  const metas = JSON.parse(localStorage.getItem("mafia_metas") || "[]");
  metaData.id = "m_" + Date.now();
  metas.push(metaData);
  localStorage.setItem("mafia_metas", JSON.stringify(metas));
  return true;
}

export async function db_getMetas() {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const metasRef = firebaseCollection(firestore, "metas");
        const querySnapshot = await firebaseGetDocs(metasRef);
        const metasList = [];
        querySnapshot.forEach((doc) => {
          metasList.push({ id: doc.id, ...doc.data() });
        });
        return metasList.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      }
    } catch (error) {
      console.error("Erro ao buscar metas no Firebase:", error);
    }
  }

  const metas = JSON.parse(localStorage.getItem("mafia_metas") || "[]");
  return metas.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export async function db_deleteMeta(id) {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseDeleteDoc(firebaseDoc(firestore, "metas", id));
        return true;
      }
    } catch (error) {
      console.error("Erro ao deletar meta no Firebase:", error);
      throw error;
    }
  }

  let metas = JSON.parse(localStorage.getItem("mafia_metas") || "[]");
  metas = metas.filter(meta => meta.id !== id);
  localStorage.setItem("mafia_metas", JSON.stringify(metas));
  return true;
}

export async function db_clearAllMetas() {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const metasRef = firebaseCollection(firestore, "metas");
        const querySnapshot = await firebaseGetDocs(metasRef);
        const batchPromises = [];
        querySnapshot.forEach((doc) => {
          batchPromises.push(firebaseDeleteDoc(doc.ref));
        });
        await Promise.all(batchPromises);
        return true;
      }
    } catch (error) {
      console.error("Erro ao limpar metas no Firebase:", error);
      throw error;
    }
  }

  localStorage.setItem("mafia_metas", JSON.stringify([]));
  return true;
}

export async function db_getRanking() {
  const [metas, users] = await Promise.all([
    db_getMetas(),
    db_getPasswords()
  ]);

  const defaultAvatar = "https://i.postimg.cc/RZhxLGMZ/Chat-GPT-Image-30-de-ago-de-2026-18-59-31-png.png";

  // 1. Mapeamento dos membros cadastrados por IDs e Nome Exato
  const membersMap = {};
  const charIdToUserId = {};
  const exactNameToUserId = {};

  users.forEach(u => {
    const uniqueId = String(u.id || u.charId || u.charName || Math.random());
    const cleanName = (u.charName || "").trim().toLowerCase();
    const cleanCharId = String(u.charId || "").trim();

    membersMap[uniqueId] = {
      id: uniqueId,
      charId: cleanCharId,
      name: (u.charName || "").trim() || "Membro",
      avatar: (u.charImage && u.charImage.trim()) ? u.charImage.trim() : defaultAvatar,
      role: u.role || "member",
      totalQuantity: 0,
      metasCount: 0,
      products: {}
    };

    if (cleanCharId) {
      charIdToUserId[cleanCharId] = uniqueId;
    }
    if (cleanName) {
      exactNameToUserId[cleanName] = uniqueId;
    }
  });

  // 2. Processa as metas associando rigorosamente ao membro correspondente
  metas.forEach(meta => {
    const metaCharId = String(meta.charId || "").trim();
    const metaUserDbId = String(meta.userDbId || "").trim();
    const rawName = (meta.name || "").trim();
    const cleanMetaName = rawName.toLowerCase();
    const cleanDigits = rawName.replace(/\D/g, "");

    let targetUserId = null;

    // Prioridade 1: ID do banco de dados (userDbId)
    if (metaUserDbId && membersMap[metaUserDbId]) {
      targetUserId = metaUserDbId;
    }
    // Prioridade 2: ID de passaporte explícito (charId)
    else if (metaCharId && charIdToUserId[metaCharId]) {
      targetUserId = charIdToUserId[metaCharId];
    }
    // Prioridade 3: Correspondência exata pelo nome completo (sem substring)
    else if (cleanMetaName && exactNameToUserId[cleanMetaName]) {
      targetUserId = exactNameToUserId[cleanMetaName];
    }
    // Prioridade 4: Se o nome fornecido for apenas o passaporte (ex: "ID 102", "#102" ou "102")
    else if (cleanDigits && charIdToUserId[cleanDigits] && (/^id:?\s*#?\d+$/i.test(rawName) || /^\d+$/.test(rawName))) {
      targetUserId = charIdToUserId[cleanDigits];
    }

    const qty = parseInt(meta.quantity) || 0;
    const prod = (meta.product || "Geral").trim();

    if (targetUserId && membersMap[targetUserId]) {
      const member = membersMap[targetUserId];
      member.totalQuantity += qty;
      member.metasCount += 1;
      member.products[prod] = (member.products[prod] || 0) + qty;
    } else {
      // Se não pertencer a nenhum usuário cadastrado conhecido, agrupa com chave única de visitante
      const guestKey = `guest_${cleanMetaName || "anonimo"}`;
      if (!membersMap[guestKey]) {
        membersMap[guestKey] = {
          id: guestKey,
          charId: cleanDigits || "",
          name: rawName || "Membro",
          avatar: defaultAvatar,
          role: "member",
          totalQuantity: 0,
          metasCount: 0,
          products: {}
        };
      }
      const guest = membersMap[guestKey];
      guest.totalQuantity += qty;
      guest.metasCount += 1;
      guest.products[prod] = (guest.products[prod] || 0) + qty;
    }
  });

  // Retorna apenas membros que possuem progresso / metas enviadas, ordenados por totalQuantity
  const activeMembers = Object.values(membersMap).filter(m => m.metasCount > 0 || m.totalQuantity > 0);
  return activeMembers.sort((a, b) => b.totalQuantity - a.totalQuantity);
}

// ==========================================
// ARMAS / PREÇOS
// ==========================================
export async function db_getFarmInfo() {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const farmRef = firebaseCollection(firestore, "farm_info");
        const querySnapshot = await firebaseGetDocs(farmRef);
        const farmList = [];
        querySnapshot.forEach((doc) => {
          farmList.push({ id: doc.id, ...doc.data() });
        });
        return farmList;
      }
    } catch (error) {
      console.error("Erro ao buscar informações no Firebase:", error);
    }
  }

  return JSON.parse(localStorage.getItem("mafia_farm_info") || "[]");
}

export async function db_saveFarmInfo(id, title, desc, price, difficulty) {
  const farmData = {
    title: title.trim(),
    desc: desc.trim(),
    price: price.trim(),
    difficulty: difficulty.trim()
  };

  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        if (id) {
          await firebaseSetDoc(firebaseDoc(firestore, "farm_info", id), farmData);
        } else {
          await firebaseAddDoc(firebaseCollection(firestore, "farm_info"), farmData);
        }
        return true;
      }
    } catch (error) {
      console.error("Erro ao salvar item no Firebase:", error);
      throw error;
    }
  }

  const farms = JSON.parse(localStorage.getItem("mafia_farm_info") || "[]");
  if (id) {
    const idx = farms.findIndex(f => f.id === id);
    if (idx !== -1) {
      farms[idx] = { id, ...farmData };
    }
  } else {
    farmData.id = "f_" + Date.now();
    farms.push(farmData);
  }
  localStorage.setItem("mafia_farm_info", JSON.stringify(farms));
  return true;
}

export async function db_deleteFarmInfo(id) {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseDeleteDoc(firebaseDoc(firestore, "farm_info", id));
        return true;
      }
    } catch (error) {
      console.error("Erro ao deletar item no Firebase:", error);
      throw error;
    }
  }

  let farms = JSON.parse(localStorage.getItem("mafia_farm_info") || "[]");
  farms = farms.filter(f => f.id !== id);
  localStorage.setItem("mafia_farm_info", JSON.stringify(farms));
  return true;
}

// ==========================================
// GERENCIAMENTO DE PRODUTOS
// ==========================================

export async function db_getProducts() {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const ref = firebaseCollection(firestore, "products");
        const snap = await firebaseGetDocs(ref);
        const list = [];
        snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
        return list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      }
    } catch (error) {
      console.error("Erro ao obter produtos:", error);
    }
  }

  const list = JSON.parse(localStorage.getItem("mafia_products") || "[]");
  return list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

export async function db_addProduct(name) {
  const data = { name: name.trim(), timestamp: Date.now() };
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseAddDoc(firebaseCollection(firestore, "products"), data);
        return true;
      }
    } catch (error) {
      console.error("Erro ao adicionar produto:", error);
      throw error;
    }
  }

  const list = JSON.parse(localStorage.getItem("mafia_products") || "[]");
  data.id = "prod_" + Date.now();
  list.push(data);
  localStorage.setItem("mafia_products", JSON.stringify(list));
  return true;
}

export async function db_deleteProduct(id) {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseDeleteDoc(firebaseDoc(firestore, "products", id));
        return true;
      }
    } catch (error) {
      console.error("Erro ao deletar produto:", error);
      throw error;
    }
  }

  let list = JSON.parse(localStorage.getItem("mafia_products") || "[]");
  list = list.filter(item => item.id !== id);
  localStorage.setItem("mafia_products", JSON.stringify(list));
  return true;
}

// ==========================================
// GERENCIAMENTO DE MATERIAL DE FARM
// ==========================================

export async function db_getMaterials() {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const ref = firebaseCollection(firestore, "materials");
        const snap = await firebaseGetDocs(ref);
        const list = [];
        snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
        return list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      }
    } catch (error) {
      console.error("Erro ao obter materiais:", error);
    }
  }

  const list = JSON.parse(localStorage.getItem("mafia_materials") || "[]");
  return list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

export async function db_addMaterial(name) {
  const data = { name: name.trim(), timestamp: Date.now() };
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseAddDoc(firebaseCollection(firestore, "materials"), data);
        return true;
      }
    } catch (error) {
      console.error("Erro ao adicionar material:", error);
      throw error;
    }
  }

  const list = JSON.parse(localStorage.getItem("mafia_materials") || "[]");
  data.id = "mat_" + Date.now();
  list.push(data);
  localStorage.setItem("mafia_materials", JSON.stringify(list));
  return true;
}

export async function db_deleteMaterial(id) {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseDeleteDoc(firebaseDoc(firestore, "materials", id));
        return true;
      }
    } catch (error) {
      console.error("Erro ao deletar material:", error);
      throw error;
    }
  }

  let list = JSON.parse(localStorage.getItem("mafia_materials") || "[]");
  list = list.filter(item => item.id !== id);
  localStorage.setItem("mafia_materials", JSON.stringify(list));
  return true;
}

// ==========================================
// GERENCIAMENTO DE PEDIDOS (ORDERS)
// ==========================================

export async function db_getOrders() {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const ref = firebaseCollection(firestore, "orders");
        const snap = await firebaseGetDocs(ref);
        const list = [];
        snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
        return list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      }
    } catch (error) {
      console.error("Erro ao obter pedidos:", error);
    }
  }

  const list = JSON.parse(localStorage.getItem("mafia_orders") || "[]");
  return list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export async function db_addOrder(factionOrData, product, quantity, status, date) {
  let orderData;

  if (typeof factionOrData === "object" && factionOrData !== null) {
    const d = factionOrData;
    const items = Array.isArray(d.items) ? d.items : [];
    const totalQty = d.totalQuantity || items.reduce((acc, i) => acc + (parseInt(i.quantity) || 0), 0) || (parseInt(d.quantity) || 0);
    const totalVal = d.totalValue || items.reduce((acc, i) => acc + (parseInt(i.subtotal) || 0), 0) || 0;

    orderData = {
      faction: String(d.faction || "").trim(),
      items: items,
      totalValue: totalVal,
      totalQuantity: totalQty,
      product: d.product || items.map(i => `${i.product} (x${i.quantity})`).join(", "),
      quantity: totalQty,
      status: (d.status === "pago" || d.status === "sim") ? "pago" : (d.status === "entregue" ? "entregue" : "pendente"),
      date: d.date || new Date().toISOString().split("T")[0],
      timestamp: Date.now()
    };
  } else {
    const qty = parseInt(quantity) || 0;
    orderData = {
      faction: String(factionOrData || "").trim(),
      items: [{ product: String(product || "").trim(), quantity: qty, unitPrice: 0, subtotal: 0 }],
      totalValue: 0,
      totalQuantity: qty,
      product: String(product || "").trim(),
      quantity: qty,
      status: status === "sim" || status === "pago" ? "pago" : (status === "entregue" ? "entregue" : "pendente"),
      date: date || new Date().toISOString().split("T")[0],
      timestamp: Date.now()
    };
  }

  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseAddDoc(firebaseCollection(firestore, "orders"), orderData);
        return true;
      }
    } catch (error) {
      console.error("Erro ao registrar pedido no Firebase:", error);
      throw error;
    }
  }

  const list = JSON.parse(localStorage.getItem("mafia_orders") || "[]");
  orderData.id = "o_" + Date.now();
  list.push(orderData);
  localStorage.setItem("mafia_orders", JSON.stringify(list));
  return true;
}

export async function db_updateOrderStatus(id, newStatus) {
  const allowed = ["pendente", "pago", "entregue"];
  const status = allowed.includes(newStatus) ? newStatus : "pendente";

  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        const orderRef = firebaseDoc(firestore, "orders", id);
        await firebaseUpdateDoc(orderRef, { status: status });
        return true;
      }
    } catch (error) {
      console.error("Erro ao atualizar status do pedido no Firebase:", error);
      throw error;
    }
  }

  const list = JSON.parse(localStorage.getItem("mafia_orders") || "[]");
  const idx = list.findIndex(item => item.id === id);
  if (idx !== -1) {
    list[idx].status = status;
    localStorage.setItem("mafia_orders", JSON.stringify(list));
  }
  return true;
}

export async function db_deleteOrder(id) {
  if (isFirebaseConfigured) {
    try {
      await initFirebase();
      if (firestore) {
        await firebaseDeleteDoc(firebaseDoc(firestore, "orders", id));
        return true;
      }
    } catch (error) {
      console.error("Erro ao deletar pedido:", error);
      throw error;
    }
  }

  let list = JSON.parse(localStorage.getItem("mafia_orders") || "[]");
  list = list.filter(item => item.id !== id);
  localStorage.setItem("mafia_orders", JSON.stringify(list));
  return true;
}
