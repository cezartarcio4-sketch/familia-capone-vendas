const crypto = require("node:crypto");
const multer = require("multer");
const { UPLOADS_DIR } = require("./db");

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

const ALLOWED_MIMES = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif"
};

const storage = IS_SERVERLESS
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
      filename: (_req, file, cb) => {
        const ext = ALLOWED_MIMES[file.mimetype] || ".png";
        const id = crypto.randomBytes(12).toString("hex");
        cb(null, `${Date.now()}_${id}${ext}`);
      }
    });

const uploadImage = multer({
  storage,
  limits: { fileSize: IS_SERVERLESS ? 1.5 * 1024 * 1024 : 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES[file.mimetype]) {
      return cb(new Error("Formato inválido. Envie apenas imagens JPG, PNG, WEBP ou GIF."));
    }
    cb(null, true);
  }
});

module.exports = { uploadImage, IS_SERVERLESS };
