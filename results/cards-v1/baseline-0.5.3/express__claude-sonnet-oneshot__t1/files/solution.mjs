import express from "express";

export function createApp() {
  const app = express();

  app.get("/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/files/*filepath", (req, res) => {
    res.json({ path: req.params.filepath.join("/") });
  });

  app.get("/boom", async (req, res) => {
    throw new Error("boom");
  });

  app.use((err, req, res, next) => {
    res.status(500).json({ error: err.message });
  });

  return app;
}
