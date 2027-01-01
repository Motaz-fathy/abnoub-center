import "dotenv/config";
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveEffectivePermissions } from "@/lib/permissions";
import { getBackupStatusSummary } from "@/lib/backup-status";
import {
  getCorrespondenceReportQuery,
  getMembersReportQuery,
  getMonthlyFinanceReportQuery,
  getStockReportQuery,
  getTasksCompletionReportQuery,
} from "@/modules/reports/queries/reports-queries";

describe("Phase 5 — Hardening, Reports & Backup Status", () => {
  it("keeps ADMIN isolated from all financial & operational report permissions", () => {
    const perms = resolveEffectivePermissions({
      roleKeys: ["ADMIN"],
      rolePermissionKeys: [
        "finance.budget.view",
        "finance.receipt.view",
        "settings.system.manage",
        "backup.system.manage",
      ],
      delegations: [],
    });
    expect(perms.has("finance.budget.view")).toBe(false);
    expect(perms.has("finance.receipt.view")).toBe(false);
    expect(perms.has("backup.system.manage")).toBe(true);
  });

  it("keeps AUDITOR strictly read-only on work mutations", () => {
    const perms = resolveEffectivePermissions({
      roleKeys: ["AUDITOR"],
      rolePermissionKeys: [
        "work.task.view",
        "work.task.update_own",
        "work.task.assign",
      ],
      delegations: [],
    });
    expect(perms.has("work.task.view")).toBe(true);
    expect(perms.has("work.task.update_own")).toBe(false);
    expect(perms.has("work.task.assign")).toBe(false);
  });

  it("returns structured data for all 5 reports", async () => {
    const [finance, members, stock, correspondence, tasks] = await Promise.all([
      getMonthlyFinanceReportQuery(),
      getMembersReportQuery(),
      getStockReportQuery(),
      getCorrespondenceReportQuery(),
      getTasksCompletionReportQuery(),
    ]);

    expect(Array.isArray(finance.budgetRows)).toBe(true);
    expect(Array.isArray(finance.accountRows)).toBe(true);
    expect(typeof members.totalMembers).toBe("number");
    expect(Array.isArray(members.byCategory)).toBe(true);
    expect(typeof stock.totalItems).toBe("number");
    expect(Array.isArray(stock.itemRows)).toBe(true);
    expect(typeof correspondence.totalLetters).toBe("number");
    expect(typeof tasks.overallCompletionRate).toBe("number");
  });

  it("reads backup status from configured BACKUP_DIR", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "abnoub-bkp-"));
    const dailyDir = path.join(tmpDir, "daily");
    fs.mkdirSync(dailyDir, { recursive: true });
    fs.writeFileSync(path.join(dailyDir, "db_20270101.dump.enc"), "encrypted-bytes");

    const prev = process.env.BACKUP_DIR;
    try {
      process.env.BACKUP_DIR = tmpDir;
      const summary = getBackupStatusSummary();
      expect(summary.directoryExists).toBe(true);
      expect(summary.dailyCount).toBe(1);
      expect(summary.monthlyCount).toBe(0);
      expect(summary.latestFileName).toBe("db_20270101.dump.enc");
      expect(summary.status).toBe("HEALTHY");
    } finally {
      if (prev === undefined) delete process.env.BACKUP_DIR;
      else process.env.BACKUP_DIR = prev;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
