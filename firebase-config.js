// Configuração do Firebase para o Site da Máfia Forest
// Credenciais de conexão em tempo real

const firebaseConfig = {
  apiKey: "AIzaSyBdHa5CIvaEOO_pIhcvnu5EK5r7KxAQZmI",
  authDomain: "mafiaforest.firebaseapp.com",
  projectId: "mafiaforest",
  storageBucket: "mafiaforest.firebasestorage.app",
  messagingSenderId: "344760740504",
  appId: "1:344760740504:web:7a5202895f7a78af04beed"
};

// Indica se o Firebase foi devidamente configurado pelo usuário
const isFirebaseConfigured = 
  firebaseConfig.apiKey && 
  firebaseConfig.apiKey !== "SUA_API_KEY_AQUI" && 
  firebaseConfig.apiKey.trim() !== "";

export { firebaseConfig, isFirebaseConfigured };
