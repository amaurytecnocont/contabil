import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import Database from "better-sqlite3";
import cors from "cors";
import bodyParser from "body-parser";
import { Server } from "socket.io";
import { createServer } from "http";

const db = new Database("erp.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT DEFAULT 'user'
  );

  CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cnpj TEXT UNIQUE,
    name TEXT,
    tax_regime TEXT,
    active INTEGER DEFAULT 1,
    responsible_id INTEGER,
    FOREIGN KEY (responsible_id) REFERENCES responsibles(id)
  );

  CREATE TABLE IF NOT EXISTS responsibles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT
  );

  CREATE TABLE IF NOT EXISTS conciliations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER,
    month_year TEXT,
    department TEXT,
    conciliator TEXT,
    status TEXT,
    FOREIGN KEY (company_id) REFERENCES companies(id)
  );

  -- Insert default admin if not exists
  INSERT OR IGNORE INTO users (username, password, role) VALUES ('admin', 'admin', 'admin');
`);

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: "*" }
  });
  const PORT = 3000;

  app.use(cors());
  app.use(bodyParser.json());

  // Socket.io connection
  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);
    socket.on("disconnect", () => console.log("User disconnected"));
  });

  // API Routes
  app.post("/api/login", (req, res) => {
    const { username, password } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE username = ? AND password = ?").get(username, password);
    if (user) {
      res.json({ id: user.id, username: user.username, role: user.role });
    } else {
      res.status(401).json({ error: "Credenciais inválidas" });
    }
  });

  app.get("/api/companies", (req, res) => {
    const companies = db.prepare(`
      SELECT c.*, r.name as responsible_name 
      FROM companies c 
      LEFT JOIN responsibles r ON c.responsible_id = r.id
    `).all();
    res.json(companies);
  });

  app.post("/api/companies", (req, res) => {
    const { cnpj, name, tax_regime, responsible_id } = req.body;
    try {
      const info = db.prepare("INSERT INTO companies (cnpj, name, tax_regime, responsible_id) VALUES (?, ?, ?, ?)")
        .run(cnpj, name, tax_regime, responsible_id);
      io.emit("data_changed");
      res.json({ id: info.lastInsertRowid });
    } catch (err) {
      res.status(400).json({ error: "CNPJ already exists" });
    }
  });

  app.delete("/api/companies/:id", (req, res) => {
    db.prepare("DELETE FROM companies WHERE id = ?").run(req.params.id);
    io.emit("data_changed");
    res.json({ success: true });
  });

  app.patch("/api/companies/:id/toggle", (req, res) => {
    db.prepare("UPDATE companies SET active = 1 - active WHERE id = ?").run(req.params.id);
    io.emit("data_changed");
    res.json({ success: true });
  });

  app.get("/api/responsibles", (req, res) => {
    const responsibles = db.prepare("SELECT * FROM responsibles").all();
    res.json(responsibles);
  });

  app.post("/api/responsibles", (req, res) => {
    const { name, email } = req.body;
    const info = db.prepare("INSERT INTO responsibles (name, email) VALUES (?, ?)")
      .run(name, email);
    io.emit("data_changed");
    res.json({ id: info.lastInsertRowid });
  });

  app.get("/api/conciliations", (req, res) => {
    const conciliations = db.prepare(`
      SELECT con.*, com.name as company_name 
      FROM conciliations con
      JOIN companies com ON con.company_id = com.id
    `).all();
    res.json(conciliations);
  });

  app.post("/api/conciliations", (req, res) => {
    const { company_id, month_year, department, conciliator, status } = req.body;
    const info = db.prepare("INSERT INTO conciliations (company_id, month_year, department, conciliator, status) VALUES (?, ?, ?, ?, ?)")
      .run(company_id, month_year, department, conciliator, status);
    io.emit("data_changed");
    res.json({ id: info.lastInsertRowid });
  });

  app.patch("/api/conciliations/:id", (req, res) => {
    const { status } = req.body;
    db.prepare("UPDATE conciliations SET status = ? WHERE id = ?").run(status, req.params.id);
    io.emit("data_changed");
    res.json({ success: true });
  });

  app.get("/api/users", (req, res) => {
    const users = db.prepare("SELECT id, username, role FROM users").all();
    res.json(users);
  });

  app.post("/api/users", (req, res) => {
    const { username, password, role } = req.body;
    try {
      const info = db.prepare("INSERT INTO users (username, password, role) VALUES (?, ?, ?)")
        .run(username, password, role || 'user');
      res.json({ id: info.lastInsertRowid });
    } catch (err) {
      res.status(400).json({ error: "Usuário já existe" });
    }
  });

  app.delete("/api/users/:id", (req, res) => {
    db.prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
