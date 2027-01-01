import { pbkdf2Sync, randomBytes, timingSafeEqual } from "crypto";

type User = { id: number; email: string; passwordHash: string; salt: string; role: string };
type Session = { token: string; email: string; expiresAt: number };

const users = new Map<string, User>();
const sessions = new Map<string, Session>();
const experiments: Array<Record<string, unknown>> = [];
const predictions: Array<Record<string, unknown>> = [];
const reports: Array<Record<string, unknown>> = [];
const settings = { ayanamsha: "lahiri", default_location: "chennai" };

function hashPassword(password: string, salt: string) {
  return pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
}

export function getSettings() {
  return { ...settings };
}

export function setSettings(next: { ayanamsha?: string; default_location?: string }) {
  if (next.ayanamsha) settings.ayanamsha = next.ayanamsha;
  if (next.default_location) settings.default_location = next.default_location;
  return getSettings();
}

export function saveExperiment(record: Record<string, unknown>) {
  experiments.unshift(record);
  if (experiments.length > 20) experiments.pop();
}

export function listExperiments() {
  return experiments;
}

export function savePrediction(record: Record<string, unknown>) {
  const id = record.prediction_id;
  const existing = predictions.findIndex((item) => item.prediction_id === id);
  if (existing >= 0) predictions.splice(existing, 1);
  predictions.unshift(record);
  if (predictions.length > 30) predictions.pop();
}

export function listPredictions() {
  return predictions;
}

export function saveReport(record: Record<string, unknown>) {
  reports.unshift(record);
  if (reports.length > 30) reports.pop();
}

export function listReports() {
  return reports;
}

export function registerUser(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes("@") || password.length < 8) {
    throw new Error("Use a valid email and a password of at least 8 characters");
  }
  if (users.has(normalized)) throw new Error("Email already registered");
  const salt = randomBytes(16).toString("hex");
  const user = { id: users.size + 1, email: normalized, passwordHash: hashPassword(password, salt), salt, role: "researcher" };
  users.set(normalized, user);
  return { id: user.id, email: user.email, role: user.role };
}

export function authenticate(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  const user = users.get(normalized);
  if (!user) throw new Error("Invalid email or password");
  const candidate = Buffer.from(hashPassword(password, user.salt), "hex");
  const stored = Buffer.from(user.passwordHash, "hex");
  if (candidate.length !== stored.length || !timingSafeEqual(candidate, stored)) {
    throw new Error("Invalid email or password");
  }
  const token = randomBytes(24).toString("hex");
  sessions.set(token, { token, email: user.email, expiresAt: Date.now() + 24 * 3600 * 1000 });
  return { access_token: token, user: { email: user.email, role: user.role } };
}
