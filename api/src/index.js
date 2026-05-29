const http = require("http");
const { Pool } = require("pg");

const port = Number(process.env.PORT) || 3000;

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variable d'environnement manquante : ${name}`);
  }
  return value;
}

const pool = new Pool({
  host: requiredEnv("DB_HOST"),
  port: Number(process.env.DB_PORT) || 5432,
  user: requiredEnv("DB_USER"),
  password: requiredEnv("DB_PASSWORD"),
  database: requiredEnv("DB_NAME"),
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notes (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  return JSON.parse(raw);
}

const server = http.createServer(async (req, res) => {
  const { method, url } = req;

  if (method === "GET" && url === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }

  if (method === "GET" && url === "/notes") {
    try {
      const result = await pool.query(
        "SELECT id, title, content, created_at FROM notes ORDER BY id"
      );
      sendJson(res, 200, result.rows);
    } catch (err) {
      console.error(err);
      sendJson(res, 500, { error: "Impossible de lire les notes" });
    }
    return;
  }

  if (method === "POST" && url === "/notes") {
    try {
      const body = await readJsonBody(req);
      if (!body.title || !body.content) {
        sendJson(res, 400, { error: "title et content sont requis" });
        return;
      }
      const result = await pool.query(
        "INSERT INTO notes (title, content) VALUES ($1, $2) RETURNING id, title, content, created_at",
        [body.title, body.content]
      );
      sendJson(res, 201, result.rows[0]);
    } catch (err) {
      console.error(err);
      sendJson(res, 500, { error: "Impossible de créer la note" });
    }
    return;
  }

  sendJson(res, 404, { error: "Route introuvable" });
});

async function start() {
  await initDb();
  server.listen(port, () => {
    console.log(`API démarrée sur le port ${port}`);
  });
}

start().catch((err) => {
  console.error("Échec au démarrage :", err.message);
  process.exit(1);
});
