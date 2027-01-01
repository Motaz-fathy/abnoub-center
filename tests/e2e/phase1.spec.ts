import { expect, test } from "@playwright/test";

test.describe("Phase 1 Auth & RBAC E2E", () => {
  test("admin forced password change on first login and technical audit isolation", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("اسم المستخدم").fill("admin");
    await page.getByLabel("كلمة المرور").fill("AdminChangeMe2026!");
    await page.getByRole("button", { name: "دخول" }).click();

    await expect(page).toHaveURL(/\/change-password/);
    await page.getByLabel("كلمة المرور الحالية").fill("AdminChangeMe2026!");
    await page.getByLabel("كلمة المرور الجديدة", { exact: true }).fill("NewAdminPass2026!");
    await page.getByLabel("تأكيد كلمة المرور الجديدة").fill("NewAdminPass2026!");
    await page.getByRole("button", { name: "حفظ كلمة المرور" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "المستخدمون" })).toBeVisible();
    await expect(page.getByRole("link", { name: "سجل التدقيق" })).toBeVisible();

    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: "إدارة المستخدمين" })).toBeVisible();

    // Logout
    await page.getByRole("button", { name: "تسجيل الخروج" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("auditor has read-only access and employee cannot access admin or audit", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("اسم المستخدم").fill("auditor");
    await page.getByLabel("كلمة المرور").fill("DemoPass2026!");
    await page.getByRole("button", { name: "دخول" }).click();

    await expect(page).toHaveURL(/\/$/);
    await page.goto("/admin/users");
    await expect(page.getByRole("button", { name: "مستخدم جديد" })).toHaveCount(0);
    await page.goto("/audit");
    await expect(page.getByRole("heading", { name: "سجل التدقيق" })).toBeVisible();

    await page.getByRole("button", { name: "تسجيل الخروج" }).click();

    // Employee without admin/audit permissions
    await page.getByLabel("اسم المستخدم").fill("emp_members");
    await page.getByLabel("كلمة المرور").fill("DemoPass2026!");
    await page.getByRole("button", { name: "دخول" }).click();

    await expect(page).toHaveURL(/\/$/);
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/audit");
    await expect(page).toHaveURL(/\/$/);
  });
});
