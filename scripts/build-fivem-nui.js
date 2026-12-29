const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const OUT_DIR = path.join(ROOT, "fivem-tr-laptop-app");
const DEFAULT_API_BASE = process.env.CAPONE_API_BASE || "https://familia-capone-vendas.vercel.app";

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// Copia css, js e data (malha viária GTA V)
copyDir(path.join(PUBLIC_DIR, "css"), path.join(OUT_DIR, "css"));
copyDir(path.join(PUBLIC_DIR, "js"), path.join(OUT_DIR, "js"));
copyDir(path.join(PUBLIC_DIR, "data"), path.join(OUT_DIR, "data"));

// Gera config.js simples para apontar para o domínio da API em produção
fs.writeFileSync(
  path.join(OUT_DIR, "config.js"),
  `// Domínio da API oficial (sem barra no final)\nwindow.CAPONE_API_BASE = ${JSON.stringify(DEFAULT_API_BASE)};\n`,
  "utf8"
);

// Adapta index.html para caminhos relativos (funciona em qualquer subpasta do tr_laptop)
let html = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
html = html.replace('href="/css/styles.css"', 'href="./css/styles.css"');
html = html.replace(
  '<script type="module" src="/js/app.js"></script>',
  '<script src="./config.js"></script>\n  <script type="module" src="./js/app.js"></script>'
);
fs.writeFileSync(path.join(OUT_DIR, "index.html"), html, "utf8");

// README rápido dentro do pacote para a equipe do servidor FiveM
const readme = `# Família Capone — Pacote Frontend para FiveM (\`tr_laptop\`)

Este diretório contém o frontend completo pronto para ser hospedado **localmente dentro do recurso \`tr_laptop\`**, sem depender de iframe externo (evitando a restrição do Chromium ao underscore \`_\` em \`frame-ancestors\`), conectado à API oficial via CORS autorizado e autenticação por \`Authorization: Bearer <token>\`.

## Como instalar no \`tr_laptop\`

1. Copie toda esta pasta \`fivem-tr-laptop-app/\` para dentro do diretório web do recurso \`tr_laptop\` (ex.: \`tr_laptop/web/capone/\`).
2. Abra o arquivo \`config.js\` e confirme o domínio da API em produção:
   \`\`\`js
   window.CAPONE_API_BASE = "https://familia-capone-vendas.vercel.app";
   \`\`\`
3. Garanta que os arquivos estejam declarados em \`files { ... }\` no \`fxmanifest.lua\` do \`tr_laptop\` (ex.: \`'web/capone/**/*'\`) e aponte o app do laptop para \`./capone/index.html\` (ou \`https://cfx-nui-tr_laptop/web/capone/index.html\`).

## Segurança & Sessões
- **CORS restrito**: a API autoriza explicitamente a origem \`https://cfx-nui-tr_laptop\`.
- **Autenticação real**: o login chama \`POST /api/auth/login\` e recebe o token de sessão validado no banco (mesma tabela \`sessions\`, com expiração e revogação no \`/api/auth/logout\`), respeitando rigorosamente as permissões \`ADMIN\` e \`MEMBER\`.
- **Comprovantes e Mapas em PNG**: os links gerados (\`/img/<token>.png\` e \`/img/acao/<token>.png\`) apontam automaticamente para o domínio público configurado em \`config.js\`, prontos para colar no FiveM ou Discord.
`;
fs.writeFileSync(path.join(OUT_DIR, "README.md"), readme, "utf8");

console.log(`Pacote FiveM gerado em: ${OUT_DIR}`);
