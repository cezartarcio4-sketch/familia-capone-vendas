# Família Capone — Pacote Frontend para FiveM (`tr_laptop`)

Este diretório contém o frontend completo pronto para ser hospedado **localmente dentro do recurso `tr_laptop`**, sem depender de iframe externo (evitando a restrição do Chromium ao underscore `_` em `frame-ancestors`), conectado à API oficial via CORS autorizado e autenticação por `Authorization: Bearer <token>`.

## Como instalar no `tr_laptop`

1. Copie toda esta pasta `fivem-tr-laptop-app/` para dentro do diretório web do recurso `tr_laptop` (ex.: `tr_laptop/web/capone/`).
2. Abra o arquivo `config.js` e confirme o domínio da API em produção:
   ```js
   window.CAPONE_API_BASE = "https://familia-capone-vendas.vercel.app";
   ```
3. Garanta que os arquivos estejam declarados em `files { ... }` no `fxmanifest.lua` do `tr_laptop` (ex.: `'web/capone/**/*'`) e aponte o app do laptop para `./capone/index.html` (ou `https://cfx-nui-tr_laptop/web/capone/index.html`).

## Segurança & Sessões
- **CORS restrito**: a API autoriza explicitamente a origem `https://cfx-nui-tr_laptop`.
- **Autenticação real**: o login chama `POST /api/auth/login` e recebe o token de sessão validado no banco (mesma tabela `sessions`, com expiração e revogação no `/api/auth/logout`), respeitando rigorosamente as permissões `ADMIN` e `MEMBER`.
- **Comprovantes e Mapas em PNG**: os links gerados (`/img/<token>.png` e `/img/acao/<token>.png`) apontam automaticamente para o domínio público configurado em `config.js`, prontos para colar no FiveM ou Discord.
