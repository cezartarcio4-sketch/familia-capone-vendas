# Família Capone — Sistema Profissional de Gestão de Vendas (Roleplay Fivem)

Plataforma web SaaS Full-Stack (Node.js + Express + PostgreSQL Neon / SQLite local) para gestão comercial de vendas, pedidos, catálogo de produtos, membros, entregas pendentes e envio automático de comprovantes para o Discord.

## Recursos Principais
- **Autenticação Segura & Primeiro Acesso:** Senhas com hash `scrypt` + salt aleatório e sessões em cookies `HttpOnly`. Sem senhas fixas no código.
- **Mobile First & Dark SaaS:** Interface responsiva adaptada para celulares e desktop.
- **Dashboard Analítico em Tempo Real:** Indicadores em `R$` (BRL), filtros por **Hoje**, **7 dias**, **30 dias**, **Este mês** e **Personalizado**, gráficos Chart.js e ranking de produtos mais vendidos.
- **Pedidos com até 3 Produtos, Desconto 20% e Controle de Pagamento:**
  - Forma de pagamento **Dinheiro Sujo** ou **Limpo (20% de desconto automático)**.
  - **Foi Pago? Sim / Não:** pagos entram direto no Dashboard; pendentes vão para o menu **REGISTRO** para confirmação após entrega.
  - Rascunhos editáveis, aprovação com numeração sequencial (`#000001`), snapshots imutáveis de preço e cancelamento auditado.
- **Animação Térmica, Link `/comprovante/...` e Webhook Discord:** Emissão com link público compartilhável e envio automático do relatório para o canal do Discord.
- **Administração (Exclusivo ADM):** Gerenciamento de Produtos, Membros e Auditoria completa.

## Deploy Gratuito na Vercel + Neon PostgreSQL
1. Suba o repositório para o GitHub.
2. Na **Vercel**, importe o repositório e faça o deploy inicial.
3. No projeto na Vercel, vá em **Storage → Create Database → Neon (Serverless Postgres)** e conecte ao projeto (cria `DATABASE_URL` automaticamente).
4. Em **Settings → Environment Variables**, adicione `DISCORD_WEBHOOK_URL` com o link do seu webhook do Discord.
5. Faça um **Redeploy** — todas as tabelas do PostgreSQL são criadas automaticamente na primeira requisição.

## Execução Local
```bash
npm install
npm start
```
Acesse em `http://localhost:5500`.
