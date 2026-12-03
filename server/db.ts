import fs from "node:fs";
import path from "node:path";
import { createSeedDatabase } from "../shared/seedData";
import type { MockTest, PortalDatabase, TestAttempt } from "../shared/types";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "portal-db.json");

export function loadDatabase(): PortalDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, "utf-8");
    const parsed = JSON.parse(raw) as PortalDatabase;
    if (!Array.isArray(parsed.tests) || !Array.isArray(parsed.attempts)) {
      throw new Error("Invalid DB shape");
    }
    return parsed;
  } catch {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
}

export function saveDatabase(db: PortalDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf-8");
}

export function resetDatabase(): PortalDatabase {
  const seed = createSeedDatabase();
  saveDatabase(seed);
  return seed;
}

export function addTestToDb(test: MockTest): PortalDatabase {
  const db = loadDatabase();
  db.tests.push(test);
  saveDatabase(db);
  return db;
}

export function addAttemptToDb(attempt: TestAttempt): PortalDatabase {
  const db = loadDatabase();
  db.attempts.push(attempt);
  saveDatabase(db);
  return db;
}
