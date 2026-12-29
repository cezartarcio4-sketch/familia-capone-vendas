# Documentação da API — Integração FiveM (`tr_laptop`)

Esta API permite integrar o sistema **Família Capone** diretamente ao recurso `tr_laptop` do FiveM sem usar iframe cross-origin (evitando a rejeição do Chromium ao underscore `_` em `Content-Security-Policy: frame-ancestors`).

Estão disponíveis **duas opções oficiais de integração**:
1. **Frontend pronto para hospedar no `tr_laptop`**: basta copiar a pasta [`fivem-tr-laptop-app/`](./fivem-tr-laptop-app/) para dentro do recurso e ajustar o domínio em `config.js`.
2. **Desenvolvimento de interface própria no `tr_laptop`**: consumindo os endpoints REST documentados abaixo.

---

## 1. Base URL, CORS e Segurança

- **Base URL (produção)**: `https://<seu-dominio-vercel>` (ex.: `https://familia-capone-vendas.vercel.app`)
- **CORS autorizado**: a API aceita requisições cross-origin das origens configuradas (`https://cfx-nui-tr_laptop` e `http://cfx-nui-tr_laptop`). Para autorizar origens adicionais sem alterar código, defina a variável de ambiente `ALLOWED_CORS_ORIGINS` (separadas por vírgula ou espaço) na Vercel.
- **Cabeçalhos preservados no site hospedado**: `X-Frame-Options: SAMEORIGIN`, `Content-Security-Policy: frame-ancestors 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

---

## 2. Autenticação e Sessões (`Bearer Token`)

Toda a autenticação é validada no servidor com hash `scrypt` e sessões persistidas em banco de dados (validade de 7 dias, revogação imediata no logout).

### `POST /api/auth/login`
Envie o cabeçalho `X-Client-Mode: api` (ou a origem `https://cfx-nui-tr_laptop`) para receber o token de sessão no JSON.

**Request:**
```http
POST /api/auth/login
Content-Type: application/json
X-Client-Mode: api

{
  "username": "usuario",
  "password": "senha_do_usuario"
}
```

**Response (`200 OK`):**
```json
{
  "user": {
    "id": 1,
    "fullName": "Nome do Membro",
    "username": "usuario",
    "jobTitle": "Cargo",
    "avatarUrl": "...",
    "active": true,
    "role": "ADMIN",
    "roleName": "Administrador",
    "permissions": ["dashboard:view", "sales:create", "..."]
  },
  "token": "<token_hex_64_caracteres>",
  "expiresAt": "2027-01-05T18:00:00.000Z"
}
```

Nas requisições autenticadas seguintes, envie:
```http
Authorization: Bearer <token>
```

### Outros endpoints de autenticação
| Método | Rota | Autenticação | Descrição |
|---|---|---|---|
| `GET` | `/api/auth/status` | Opcional (`Bearer`) | Retorna `{ needsSetup, user }` |
| `GET` | `/api/auth/me` | Obrigatória | Retorna `{ user }` da sessão atual |
| `POST` | `/api/auth/logout` | Obrigatória | Revoga o token no banco de dados |

---

## 3. Permissões (RBAC)

- **`MEMBER`**: acesso a produtos ativos, criação/aprovação/listagem de pedidos, confirmação de entrega/pagamento no Registro, Dashboard e gerenciamento de Ações/Equipes no mapa GTA V.
- **`ADMIN`**: tudo de `MEMBER` + gerenciamento de produtos, gerenciamento de membros/senhas, cancelamento auditado de pedidos, exclusão silenciosa de vendas e visualização de logs de auditoria.

---

## 4. Endpoints da API

### Produtos
| Método | Rota | Permissão | Descrição |
|---|---|---|---|
| `GET` | `/api/products` | Autenticado | Lista produtos ativos (`?includeInactive=true` para todos) |
| `POST` | `/api/products` | `ADMIN` | Cadastra produto (`name`, `description`, `unitPrice`, `imageUrl`, `active`) |
| `PUT` | `/api/products/:id` | `ADMIN` | Edita produto (não altera valores congelados de pedidos antigos) |
| `PATCH` | `/api/products/:id/toggle` | `ADMIN` | Ativa/desativa produto |
| `DELETE` | `/api/products/:id` | `ADMIN` | Exclui produto |

### Vendas e Pedidos
| Método | Rota | Permissão | Descrição |
|---|---|---|---|
| `GET` | `/api/orders` | Autenticado | Lista pedidos (filtros: `status=APROVADO\|RASCUNHO\|CANCELADO`, `paymentStatus=paid\|pending`, `search`, `limit`) |
| `GET` | `/api/orders/:id` | Autenticado | Detalhes do pedido + `auditLogs` |
| `POST` | `/api/orders` | Autenticado | Cria pedido (`factionName`, `items: [{ productId, quantity }]`, `action: "approve"\|"draft"`, `paymentMethod: "DINHEIRO_SUJO"\|"LIMPO"`, `extraDiscountPercent: 0..100`, `isPaid: true\|false`) |
| `PUT` | `/api/orders/:id` | Autenticado | Atualiza rascunho existente |
| `POST` | `/api/orders/:id/approve` | Autenticado | Aprova rascunho |
| `POST` | `/api/orders/:id/confirm-payment` | Autenticado | Confirma entrega e pagamento de pedido pendente (entra no Dashboard) |
| `POST` | `/api/orders/:id/cancel` | `ADMIN` | Cancela pedido aprovado com motivo obrigatório (`{ reason }`) e notifica Discord |
| `DELETE` | `/api/orders/:id` | `ADMIN` (ou dono em rascunho) | Apaga venda silenciosamente sem notificar Discord |
| `PUT` | `/api/orders/:id/receipt-image` | Autenticado | Salva PNG base64 (`{ imageDataUrl }`) e retorna `{ shareToken, imagePath, imageUrl }` |

### Dashboard & Auditoria
| Método | Rota | Permissão | Descrição |
|---|---|---|---|
| `GET` | `/api/dashboard` | Autenticado | Indicadores, ranking e séries (`?period=today\|7d\|30d\|month\|custom&start=YYYY-MM-DD&end=YYYY-MM-DD`) |
| `GET` | `/api/audit` | `ADMIN` | Logs de auditoria (`?limit=60`) |

### Usuários / Membros
| Método | Rota | Permissão | Descrição |
|---|---|---|---|
| `GET` | `/api/users` | `ADMIN` | Lista membros cadastrados |
| `POST` | `/api/users` | `ADMIN` | Cadastra membro (`fullName`, `username`, `password`, `jobTitle`, `role`, `avatarUrl`, `active`) |
| `PUT` | `/api/users/:id` | `ADMIN` | Edita dados/cargo/permissão |
| `PATCH` | `/api/users/:id/toggle` | `ADMIN` | Ativa/desativa conta |
| `POST` | `/api/users/:id/reset-password` | `ADMIN` | Redefine senha (`{ password }`) |

### Ações Táticas (Mapa GTA V)
| Método | Rota | Permissão | Descrição |
|---|---|---|---|
| `GET` | `/api/actions` | Autenticado | Lista ações táticas salvas |
| `GET` | `/api/actions/:id` | Autenticado | Retorna ação completa (`startX/Y`, `waypoints`, `notes`, `barriers`, `teams`) |
| `POST` | `/api/actions` | Autenticado | Cria nova ação |
| `PUT` | `/api/actions/:id` | Autenticado | Atualiza rota, estilo do mapa, notas e barreiras |
| `DELETE` | `/api/actions/:id` | Autenticado | Exclui ação e suas equipes |
| `POST` | `/api/actions/:id/teams` | Autenticado | Cria equipe com membros (`name`, `roleLabel`, `color`, `members`, `posX`, `posY`) |
| `PUT` | `/api/actions/:id/teams/:teamId` | Autenticado | Atualiza equipe ou posição no mapa |
| `DELETE` | `/api/actions/:id/teams/:teamId` | Autenticado | Remove equipe |
| `PUT` | `/api/actions/:id/map-image` | Autenticado | Salva PNG base64 do plano tático e retorna `{ shareToken, imagePath, imageUrl }` |

---

## 5. Imagens Públicas Diretas (`.png`, sem HTML)

Estas rotas são públicas e respondem diretamente com `Content-Type: image/png` e `Access-Control-Allow-Origin: *`, ideais para exibir dentro do FiveM ou enviar no Discord:

- **Comprovante de Venda**: `GET /img/<shareToken>.png`
- **Plano Tático de Ação**: `GET /img/acao/<shareToken>.png`
- **Logo Oficial (CORS-safe)**: `GET /api/brand-logo`
