import fs from "node:fs";
import path from "node:path";

export interface BackupStatusSummary {
  mode?: "local" | "managed";
  backupDir: string;
  directoryExists: boolean;
  dailyCount: number;
  monthlyCount: number;
  latestFileName: string | null;
  latestTimestamp: string | null;
  latestSizeBytes: number | null;
  status: "HEALTHY" | "WARNING" | "MISSING";
  summaryAr?: string;
}

function scanEncryptedFiles(dirPath: string): Array<{
  name: string;
  mtimeMs: number;
  size: number;
}> {
  if (!fs.existsSync(dirPath)) return [];
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    const results: Array<{ name: string; mtimeMs: number; size: number }> = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!entry.name.endsWith(".enc") && !entry.name.endsWith(".dump") && !entry.name.endsWith(".gz")) {
        continue;
      }
      const stat = fs.statSync(path.join(dirPath, entry.name));
      results.push({
        name: entry.name,
        mtimeMs: stat.mtimeMs,
        size: stat.size,
      });
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Reads local backup directory metadata (daily & monthly encrypted backups)
 * for display inside /admin/settings (visible only to backup.system.manage).
 */
export function getBackupStatusSummary(): BackupStatusSummary {
  const explicitBackupDir = process.env.BACKUP_DIR?.trim();
  const isManagedMode =
    !explicitBackupDir &&
    (process.env.VERCEL === "1" || process.env.BACKUP_MODE === "managed");

  if (isManagedMode) {
    return {
      mode: "managed",
      backupDir: "تخزين سحابي مُدار (Cloud PostgreSQL + Object Storage)",
      directoryExists: true,
      dailyCount: 0,
      monthlyCount: 0,
      latestFileName: null,
      latestTimestamp: null,
      latestSizeBytes: null,
      status: "HEALTHY",
      summaryAr:
        "النسخ الاحتياطي التلقائي لقاعدة البيانات والملفات مُدار عبر البنية السحابية (استعادة زمنية لقاعدة البيانات + تخزين سحابي دائم).",
    };
  }

  const configuredDir =
    explicitBackupDir ||
    (fs.existsSync("/backups") ? "/backups" : path.join(process.cwd(), "data", "backups"));

  const exists = fs.existsSync(configuredDir);
  if (!exists) {
    return {
      mode: "local",
      backupDir: configuredDir,
      directoryExists: false,
      dailyCount: 0,
      monthlyCount: 0,
      latestFileName: null,
      latestTimestamp: null,
      latestSizeBytes: null,
      status: "MISSING",
    };
  }

  const dailyFiles = scanEncryptedFiles(path.join(configuredDir, "daily"));
  const monthlyFiles = scanEncryptedFiles(path.join(configuredDir, "monthly"));
  const rootFiles = scanEncryptedFiles(configuredDir);
  const allFiles = [...dailyFiles, ...monthlyFiles, ...rootFiles].sort(
    (a, b) => b.mtimeMs - a.mtimeMs,
  );

  const latest = allFiles[0] ?? null;
  const hoursSinceLatest = latest
    ? (Date.now() - latest.mtimeMs) / (1000 * 60 * 60)
    : Infinity;

  let status: BackupStatusSummary["status"] = "MISSING";
  if (latest) {
    status = hoursSinceLatest <= 36 ? "HEALTHY" : "WARNING";
  }

  return {
    mode: "local",
    backupDir: configuredDir,
    directoryExists: true,
    dailyCount: dailyFiles.length,
    monthlyCount: monthlyFiles.length,
    latestFileName: latest?.name ?? null,
    latestTimestamp: latest ? new Date(latest.mtimeMs).toISOString() : null,
    latestSizeBytes: latest?.size ?? null,
    status,
  };
}
