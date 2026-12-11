import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import bookRoutes from "./routes/books.js";

const app = express();
const port = Number(process.env.PORT) || 5000;
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim());
const allowsLocalOrigins = allowedOrigins.some((origin) => {
  const { hostname } = new URL(origin);
  return hostname === "localhost" || hostname === "127.0.0.1";
});

if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required in server/.env");
if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required in server/.env");

app.use(cors({
  origin: (origin, callback) => {
    const localOrigin = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin || "");
    callback(null, !origin || allowedOrigins.includes(origin) || (allowsLocalOrigins && localOrigin));
  },
}));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/books", bookRoutes);
app.use((_req, res) => res.status(404).json({ message: "Route not found." }));
app.use((error, _req, res, _next) => {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Request body must be valid JSON." });
  }
  console.error(error);
  return res.status(500).json({ message: "An unexpected server error occurred." });
});

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    app.listen(port, () => console.log(`Digital Bookshelf API listening on port ${port}`));
  })
  .catch((error) => {
    console.error("Could not connect to MongoDB:", error.message);
    process.exitCode = 1;
  });
