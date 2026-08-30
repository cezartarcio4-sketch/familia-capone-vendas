# Mafia Forest - Painel de Gestão de Máfia (FiveM Roleplay)

Este é um site estilo Máfia imersivo para servidores de GTA V FiveM Roleplay, desenvolvido com **HTML5**, **Tailwind CSS**, **Vanilla JS** e integração com o **Firebase Firestore**.

O site funciona no modelo **SPA (Single Page Application)** e conta com:
- **Autenticação Simples**: Apenas um campo de senha (sem formulários de cadastro). Ao digitar a senha de membro ou admin, o sistema faz o redirecionamento automático.
- **Tabela e Pódio de Ranking**: Calcula em tempo real quem mais trabalhou para a família e exibe os 3 melhores no pódio.
- **Registro de Metas**: Formulário dinâmico contendo Produto, Quantidade, Data e a confirmação se o item foi armazenado no Baú.
- **Informações de Farm**: Painel de rotas de farm ativas, retorno financeiro e nível de perigo.
- **Pedidos das Facções**: Controle de pedidos recebidos de outras organizações com status de Pago ou Pendente.
- **Painel Administrativo Embutido**: Permite ao ADM cadastrar novas senhas, cadastrar produtos e materiais de farm no catálogo, gerenciar rotas de farm, registrar pedidos e resetar o ranking.

---

## 🚀 Como Executar Localmente (Sem Firebase)

O site possui um sistema inteligente de **Fallback automático**. Se você abrir o site sem configurar o Firebase, ele funcionará perfeitamente utilizando o **LocalStorage** do seu navegador como banco de dados de testes.

1. Basta abrir o arquivo `index.html` em qualquer navegador (de preferência usando uma extensão de servidor local como "Live Server" no VS Code).
2. **Senhas Padrão de Teste**:
   - 🔒 **Acesso Membro**: `123`
   - 🔑 **Acesso Admin**: `admin`

---

## 🔥 Configuração de Produção com Firebase

Para que todos os membros compartilhem os mesmos dados reais na nuvem, você deve conectar o site ao seu próprio projeto no **Firebase**:

### 1. Criar o Projeto no Firebase Console
1. Acesse o [Firebase Console](https://console.firebase.google.com/).
2. Clique em **Adicionar projeto** e dê um nome a ele (ex: `mafia-roleplay`).
3. Desative o Google Analytics para este projeto (opcional, para acelerar a criação) e clique em **Criar projeto**.
4. No menu lateral, acesse **Build > Firestore Database** (Banco de Dados) e clique em **Criar banco de dados**.
5. Selecione **Iniciar no modo de teste** (para fins de desenvolvimento) ou **Iniciar no modo de produção** e selecione a localização dos servidores (ex: `southamerica-east1` para o Brasil).

### 2. Configurar as Regras de Segurança do Firestore
Para garantir o correto funcionamento e segurança básica do seu banco de dados, vá na aba **Rules (Regras)** do seu Firestore Database e substitua o código existente por este:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Qualquer pessoa que souber a senha (verificada via app) pode ler
    // As senhas de autenticação são verificadas pelo próprio script cliente
    match /{document=**} {
      allow read, write: if true;
    }
  }
}
```
> [!WARNING]
> Para proteção avançada contra invasões em grandes projetos, você pode ajustar as regras de gravação para validar se os campos enviados no formulário de metas correspondem ao formato esperado.

### 3. Vincular as Credenciais no Arquivo
1. Na página inicial do projeto do Firebase Console, clique no ícone de engrenagem ao lado de **Visão geral do projeto** e vá em **Configurações do projeto**.
2. Na aba **Geral**, role até o final da página e na seção *Seus aplicativos*, clique no ícone web `</>` para registrar um aplicativo.
3. Dê um apelido para o app (ex: `site-mafia-web`) e clique em **Registrar app**.
4. O Firebase exibirá um bloco de código contendo o objeto `firebaseConfig`. Copie os valores e cole-os substituindo as variáveis correspondentes dentro do arquivo [`firebase-config.js`](file:///c:/Users/tarci/Desktop/PROJETO%20FIREBASE/PROJETO%20%5BROLEPLAY%20MAFIA%5D/firebase-config.js):

```javascript
const firebaseConfig = {
  apiKey: "SUA_API_KEY_AQUI",
  authDomain: "SEU_AUTH_DOMAIN_AQUI",
  projectId: "SEU_PROJECT_ID_AQUI",
  storageBucket: "SEU_STORAGE_BUCKET_AQUI",
  messagingSenderId: "SEU_MESSAGING_SENDER_ID_AQUI",
  appId: "SEU_APP_ID_AQUI"
};
```

Assim que salvar o arquivo com as chaves válidas, o site mudará automaticamente do modo LocalStorage para o modo Firebase Firestore na próxima atualização da página!

---

## 📂 Estrutura de Pastas e Arquivos

- `index.html` - Arquivo HTML que compõe toda a estrutura visual e modais do aplicativo.
- `style.css` - Estilos temáticos da máfia, paleta de cores (preto, branco e verde) e efeitos neon.
- `firebase-config.js` - Arquivo de configuração que estabelece a ponte com a infraestrutura do Firebase.
- `db.js` - Camada de banco de dados unificada (Firestore <-> LocalStorage).
- `app.js` - Controlador principal do site, gerencia a interface (DOM), submissão de formulários e estados.
- `README.md` - Guia detalhado de implantação e configurações.

---

## ⚖️ Reinício de Ciclo (Zerar Ranking)
Ao final de toda a semana ou temporada de farm:
1. Faça login como **Admin** (senha padrão: `admin`).
2. Acesse o **Painel ADM** clicando no botão do topo.
3. Role até o final da página e clique em **Zerar Todas as Metas**.
4. Isso limpará todos os registros do banco de dados, zerando o ranking e preparando a organização para o novo ciclo semanal.
