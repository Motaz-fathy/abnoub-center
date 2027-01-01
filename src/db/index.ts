import { drizzle } from "drizzle-orm/postgres-js";
import type postgres from "postgres";
import { createPgClient } from "./connection";
import * as schema from "./schema";

function createDrizzleDb(client: postgres.Sql) {
  return drizzle(client, { schema });
}

export type DbClient = ReturnType<typeof createDrizzleDb>;
export type DbTransaction = Parameters<Parameters<DbClient["transaction"]>[0]>[0];

declare global {
  var __abnoubPgClient: postgres.Sql | undefined;
  var __abnoubDrizzleDb: DbClient | undefined;
}

function getDb(): DbClient {
  if (globalThis.__abnoubDrizzleDb) {
    return globalThis.__abnoubDrizzleDb;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set — انسخ .env.example إلى .env واضبط بيانات القاعدة");
  }

  const client = globalThis.__abnoubPgClient ?? createPgClient(connectionString);
  globalThis.__abnoubPgClient = client;

  const realDb = createDrizzleDb(client);
  globalThis.__abnoubDrizzleDb = realDb;

  return realDb;
}

export const db: DbClient = new Proxy({} as DbClient, {
  get(_target, prop) {
    const realDb = getDb();
    const value = Reflect.get(realDb, prop, realDb);
    return typeof value === "function" ? value.bind(realDb) : value;
  },
  has(_target, prop) {
    return prop in getDb();
  },
  ownKeys() {
    return Reflect.ownKeys(getDb());
  },
  getOwnPropertyDescriptor(_target, prop) {
    return Reflect.getOwnPropertyDescriptor(getDb(), prop);
  },
});
