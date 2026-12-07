import { expect, test } from "@playwright/test";

test.describe("public routes", () => {
  test("health endpoint returns ok", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.status).toBe("ok");
  });

  test("sign-in page is reachable", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: /DocuMind/i })).toBeVisible();
  });

  test("protected app routes redirect anonymous users to sign-in", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/sign-in/);
    expect(page.url()).toMatch(/callbackUrl=/);
  });

  test("callbackUrl preserves query parameters through the redirect", async ({
    page,
  }) => {
    await page.goto("/documents?status=in_progress");
    await expect(page).toHaveURL(/\/sign-in/);
    const url = new URL(page.url());
    const callbackUrl = url.searchParams.get("callbackUrl");
    expect(callbackUrl).toBe("/documents?status=in_progress");
  });
});
