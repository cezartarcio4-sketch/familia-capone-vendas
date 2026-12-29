const path = require("node:path");
const express = require("express");
const cookieParser = require("cookie-parser");

const { IS_POSTGRES, UPLOADS_DIR, ensureReady, queryOne } = require("./src/db");
const { requireAuth, requireAdmin } = require("./src/auth");
const { uploadImage, IS_SERVERLESS } = require("./src/upload");

const authRoutes = require("./src/routes/auth.routes");
const productsRoutes = require("./src/routes/products.routes");
const usersRoutes = require("./src/routes/users.routes");
const ordersRoutes = require("./src/routes/orders.routes");
const dashboardRoutes = require("./src/routes/dashboard.routes");
const actionsRoutes = require("./src/routes/actions.routes");

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 5500;
const HOST = process.env.HOST || "0.0.0.0";

app.set("trust proxy", 1);
app.disable("x-powered-by");

const EXTRA_CORS_ORIGINS = String(process.env.ALLOWED_CORS_ORIGINS || "")
  .split(/[,\s]+/)
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const ALLOWED_CORS_ORIGINS = new Set([
  "https://cfx-nui-tr_laptop",
  "http://cfx-nui-tr_laptop",
  ...EXTRA_CORS_ORIGINS
]);

function isAllowedCorsOrigin(origin) {
  if (!origin || typeof origin !== "string") return false;
  const clean = origin.trim().replace(/\/+$/, "");
  return ALLOWED_CORS_ORIGINS.has(clean);
}

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'self'");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// CORS restrito às origens autorizadas do FiveM (ex.: https://cfx-nui-tr_laptop) para integração NUI nativa
app.use("/api", (req, res, next) => {
  const origin = req.headers.origin;
  if (isAllowedCorsOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Embed-Mode, X-Client-Mode");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  return next();
});

app.use(express.json({ limit: "6mb" }));
app.use(cookieParser());

// Garante inicialização do schema SQLite/PostgreSQL antes de qualquer rota /api
app.use("/api", async (_req, _res, next) => {
  try {
    await ensureReady();
    return next();
  } catch (err) {
    return next(err);
  }
});

if (!IS_SERVERLESS) {
  app.use("/uploads", express.static(UPLOADS_DIR, { maxAge: "7d" }));
}

// Endpoint de upload seguro de imagem (setup inicial se 0 usuários, ou ADM autenticado)
app.post("/api/upload", async (req, res, next) => {
  try {
    const row = await queryOne(`SELECT COUNT(*) AS cnt FROM users`);
    if (Number(row ? row.cnt : 0) === 0) {
      return next();
    }
    return requireAuth(req, res, () => requireAdmin(req, res, next));
  } catch (err) {
    return next(err);
  }
}, (req, res) => {
  uploadImage.single("image")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || "Falha ao enviar imagem." });
    }
    if (!req.file) {
      return res.status(400).json({ error: "Nenhuma imagem enviada." });
    }
    if (IS_SERVERLESS && req.file.buffer) {
      const b64 = req.file.buffer.toString("base64");
      return res.status(201).json({ url: `data:${req.file.mimetype};base64,${b64}` });
    }
    return res.status(201).json({ url: `/uploads/${req.file.filename}` });
  });
});

// Proxy em cache da logo oficial (permite desenhar a logo no Canvas PNG sem bloqueio de CORS)
let cachedLogoBuffer = null;
let cachedLogoType = "image/png";
const BRAND_LOGO_URL = "https://i.ibb.co/qYw9xcPX/Emblema-Familia-Capone-com-Rosa-e-Chap-u.png";

app.get("/api/brand-logo", async (_req, res) => {
  try {
    if (!cachedLogoBuffer) {
      const response = await fetch(BRAND_LOGO_URL);
      if (!response.ok) return res.status(502).end();
      cachedLogoType = response.headers.get("content-type") || "image/png";
      cachedLogoBuffer = Buffer.from(await response.arrayBuffer());
    }
    res.setHeader("Content-Type", cachedLogoType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    return res.send(cachedLogoBuffer);
  } catch (_) {
    return res.status(502).end();
  }
});

// Imagem PNG direta do plano tático da Ação no domínio (sem HTML, ex.: /img/acao/acao-1-xxxx.png)
app.get("/img/acao/:filename", async (req, res, next) => {
  try {
    await ensureReady();
    const rawName = String(req.params.filename || "").trim();
    if (!rawName.toLowerCase().endsWith(".png")) {
      return res.status(404).type("text/plain").send("Imagem não encontrada.");
    }
    const token = rawName.slice(0, -4);
    const result = await actionsRoutes.getPublicActionImageByToken(token);
    if (!result) {
      return res.status(404).type("text/plain").send("Imagem da ação ainda não gerada ou indisponível.");
    }

    const safeTitle = String(result.title).replace(/[^0-9a-zA-Z_-]/g, "_").slice(0, 40) || "acao";
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Content-Disposition", `inline; filename="acao-${safeTitle}.png"`);
    res.setHeader("Cache-Control", "public, max-age=60, must-revalidate");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    return res.send(result.buffer);
  } catch (err) {
    return next(err);
  }
});

// Imagem PNG direta do comprovante no domínio (sem HTML, ex.: /img/000001-xxxx.png)
app.get("/img/:filename", async (req, res, next) => {
  try {
    await ensureReady();
    const rawName = String(req.params.filename || "").trim();
    if (!rawName.toLowerCase().endsWith(".png")) {
      return res.status(404).type("text/plain").send("Imagem não encontrada.");
    }
    const token = rawName.slice(0, -4);
    const result = await ordersRoutes.getPublicReceiptImageByToken(token);
    if (!result) {
      return res.status(404).type("text/plain").send("Comprovante em imagem ainda não gerado ou indisponível.");
    }

    const safeNum = String(result.orderNumber).replace(/[^0-9a-zA-Z_-]/g, "") || "comprovante";
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Content-Disposition", `inline; filename="comprovante-${safeNum}.png"`);
    res.setHeader("Cache-Control", "public, max-age=60, must-revalidate");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    return res.send(result.buffer);
  } catch (err) {
    return next(err);
  }
});

// Endpoint público do comprovante compartilhado (não expõe rascunhos nem dados internos)
app.get("/api/public/comprovante/:token", async (req, res, next) => {
  try {
    const receipt = await ordersRoutes.getPublicReceiptByToken(req.params.token);
    if (!receipt) {
      return res.status(404).json({ error: "Comprovante não encontrado ou indisponível." });
    }
    return res.json({ receipt });
  } catch (err) {
    return next(err);
  }
});

// Rotas da API
app.use("/api/auth", authRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/orders", ordersRoutes);
app.use("/api/actions", actionsRoutes);
app.use("/api", dashboardRoutes);

// 404 para rotas /api desconhecidas
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Endpoint da API não encontrado." });
});

// Frontend estático (local; na Vercel public/ é servido diretamente pelo Edge CDN)
const PUBLIC_DIR = path.join(__dirname, "public");
app.use(express.static(PUBLIC_DIR));

app.get("/comprovante/:token", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "comprovante.html"));
});

app.get("/laptop", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.use((_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.use((err, _req, res, _next) => {
  console.error("Erro não tratado:", err);
  res.status(500).json({ error: "Erro interno no servidor." });
});

if (require.main === module) {
  ensureReady()
    .then(() => {
      app.listen(PORT, HOST, () => {
        console.log(`Família Capone rodando em http://localhost:${PORT} [${IS_POSTGRES ? "PostgreSQL" : "SQLite"}]`);
      });
    })
    .catch((err) => {
      console.error("Falha ao inicializar banco de dados:", err);
      process.exit(1);
    });
}

module.exports = app;
