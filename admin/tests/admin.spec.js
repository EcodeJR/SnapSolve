import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createRequire } from "node:module";
const { renderEmail } = createRequire(import.meta.url)(
  "../../backend/lib/email-template.js",
);
const uid = "111111111111111111111111",
  ticketId = "222222222222222222222222";
const settings = {
  aiEnabled: true,
  signupEnabled: true,
  maintenanceEnabled: false,
  maintenanceMessage: "We will be right back.",
  globalDailyLimit: 500,
  userDailyLimit: 30,
  guestDailyLimit: 5,
  aiModel: "gemini-3.5-flash-lite",
};
const learner = {
  _id: uid,
  username: "Amara Bello",
  email: "amara@example.test",
  createdAt: "2026-12-12T12:00:00Z",
};
const admin = {
  id: "333333333333333333333333",
  name: "Emmanuel",
  email: "owner@example.test",
  role: "owner",
};
const audit = {
  _id: "a1",
  action: "settings.update",
  actorEmail: "owner@example.test",
  status: "complete",
  createdAt: "2026-12-18T12:00:00Z",
  target: "operations",
  details: { reason: "Pilot quota review" },
};
const pageData = (items) => ({ items, total: items.length, page: 1, pages: 1 });
async function fixtures(page, { role = "owner", signedIn = true } = {}) {
  const campaigns = [];
  let processed = 0;
  let logged = signedIn,
    currentSettings = { ...settings },
    suspended = false;
  const writes = [];
  await page.route("**/api/admin/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname.replace("/api/admin", ""),
      method = request.method(),
      body = method === "GET" ? null : request.postDataJSON();
    const send = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    if (method !== "GET") writes.push({ path, method, body });
    if (path === "/auth/signin") {
      logged = true;
      return send({ user: { ...admin, role }, csrf: "test-csrf" });
    }
    if (path === "/auth/me")
      return logged
        ? send({ user: { ...admin, role }, csrf: "test-csrf" })
        : send(
            {
              error: {
                code: "ADMIN_SESSION",
                message: "Sign in to the admin console.",
              },
            },
            401,
          );
    if (path === "/auth/signout") {
      logged = false;
      return send({ message: "Signed out." });
    }
    if (!logged)
      return send(
        { error: { code: "ADMIN_SESSION", message: "Session expired." } },
        401,
      );
    if (path === "/overview")
      return send({
        counts: {
          users: 1284,
          artifacts: 6430,
          attempts: 8992,
          classes: 24,
          sources: 312,
        },
        newUsers: 42,
        activeUsers: 84,
        openTickets: 6,
        jobs: [{ _id: "complete", count: 48 }],
        recent: [audit],
        daily: Array.from({ length: 7 }, (_, i) => ({
          _id: new Date(Date.now() - (6 - i) * 86400000)
            .toISOString()
            .slice(0, 10),
          count: [42, 67, 51, 89, 73, 104, 96][i],
        })),
        settings: currentSettings,
      });
    if (path === "/users")
      return send(
        pageData(
          url.searchParams.get("status") === "admins"
            ? [{ ...learner, adminRole: role }]
            : [
                {
                  ...learner,
                  ...(suspended ? { suspendedAt: "2026-12-18T12:00:00Z" } : {}),
                },
              ],
        ),
      );
    if (path === "/users/" + uid)
      return send({
        user: {
          ...learner,
          ...(suspended ? { suspendedAt: "2026-12-18T12:00:00Z" } : {}),
        },
        counts: {
          artifacts: 24,
          attempts: 83,
          sources: 3,
          classes: 1,
          sessions: 2,
        },
      });
    if (path === "/users/" + uid + "/action") {
      suspended = body.action === "suspend";
      return send({ message: "User action completed." });
    }
    if (path === "/settings") {
      if (method === "PATCH") currentSettings = body.settings;
      return send(
        method === "GET"
          ? currentSettings
          : { message: "Settings are live for new requests." },
      );
    }
    if (path === "/ai")
      return send({
        ...pageData([
          {
            _id: "job1",
            owner: uid,
            status: "complete",
            createdAt: learner.createdAt,
            finishedAt: learner.createdAt,
          },
        ]),
        usage: [
          {
            _id: settings.aiModel,
            requests: 280,
            inputTokens: 54000,
            outputTokens: 28000,
            durationMs: 1800,
            failures: 3,
          },
        ],
        dailyUsed: 184,
        settings: currentSettings,
        configured: true,
        retention: "Jobs expire after 24 hours.",
      });
    if (path === "/emails/preview")
      return send({
        recipients: { all: 11, learners: 8, staff: 3 }[body.audience] || 1,
        html: renderEmail({ subject: body.subject, text: body.message }, true)
          .html,
      });
    if (path === "/emails/campaigns") {
      if (method === "GET") return send(pageData(campaigns));
      const campaign = {
        _id: "444444444444444444444444",
        subject: body.subject,
        audience: body.audience,
        plannedRecipients: body.expectedCount,
        status: "preparing",
        counts: {},
        createdAt: learner.createdAt,
      };
      campaigns.push(campaign);
      return send(
        {
          campaign,
          message:
            "Campaign queued. Start sending to process the saved audience.",
        },
        201,
      );
    }
    if (path.endsWith("/process")) {
      processed++;
      campaigns[0].status = processed >= 2 ? "complete" : "sending";
      campaigns[0].counts = {
        accepted: processed >= 2 ? 8 : 0,
        pending: processed >= 2 ? 0 : 8,
      };
      return send(campaigns[0]);
    }
    if (path === "/emails")
      return send(
        method === "GET"
          ? {
              ...pageData([
                {
                  _id: "mail1",
                  to: learner.email,
                  subject: "Reset your SnapSolve password",
                  status: "accepted",
                  createdAt: learner.createdAt,
                },
              ]),
              configured: true,
              sender: "support@example.test",
            }
          : { message: "Email accepted by the mail provider." },
      );
    if (path === "/support")
      return send(
        pageData([
          {
            _id: ticketId,
            name: learner.username,
            email: learner.email,
            topic: "Help with my account",
            status: "open",
            createdAt: learner.createdAt,
          },
        ]),
      );
    if (path === "/support/" + ticketId)
      return send(
        method === "GET"
          ? {
              _id: ticketId,
              name: learner.username,
              email: learner.email,
              topic: "Help with my account",
              status: "open",
              message: "I need help accessing a saved study guide.",
              createdAt: learner.createdAt,
              notes: [],
              replies: [],
            }
          : { message: "Ticket updated." },
      );
    if (path === "/support/" + ticketId + "/reply")
      return send({ message: "Reply accepted by the mail provider." });
    if (path === "/content")
      return send({
        ...pageData([
          {
            _id: uid,
            title:
              url.searchParams.get("type") === "classes"
                ? "Algebra study group"
                : "Balancing linear equations",
            kind: "problem",
            owner: uid,
            createdAt: learner.createdAt,
          },
        ]),
        type: url.searchParams.get("type"),
      });
    if (path === "/audit") return send(pageData([audit]));
    if (path === "/sessions")
      return send(
        pageData([
          {
            _id: "a".repeat(64),
            email: admin.email,
            createdAt: learner.createdAt,
            expiresAt: "2026-12-19T12:00:00Z",
            current: true,
          },
        ]),
      );
    if (path === "/system")
      return send({
        database: "connected",
        node: "v22.13.0",
        environment: "test",
        aiConfigured: true,
        emailConfigured: true,
        adminOriginConfigured: true,
        imageBytes: 12582912,
        plan: "Free beta",
        checkedAt: "2026-12-18T12:00:00Z",
      });
    return send({ message: "Action completed." });
  });
  return writes;
}
test("admin login is accessible and signs in through the admin API", async ({
  page,
}, info) => {
  await fixtures(page, { signedIn: false });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Welcome to the console." }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: `../docs/screenshots/admin-login-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByLabel("Email address").fill(admin.email);
  await page.getByLabel("Password", { exact: true }).fill("example-password");
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await expect(
    page.getByRole("heading", { name: "A clear view of SnapSolve." }),
  ).toBeVisible();
});
test("all admin pages render without accessibility violations or horizontal page overflow", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  await fixtures(page);
  for (const path of [
    "/",
    "/users",
    "/users/" + uid,
    "/ai",
    "/emails",
    "/support",
    "/support/" + ticketId,
    "/content",
    "/classes",
    "/team",
    "/audit",
    "/sessions",
    "/system",
    "/settings",
  ]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page.locator(".loading")).toHaveCount(0);
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
      `Accessibility on ${path}`,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `Overflow on ${path}`,
    ).toBe(true);
    if (path === "/" || path === "/users" || path === "/settings")
      await page.screenshot({
        path: `../docs/screenshots/admin-${path === "/" ? "overview" : path.slice(1)}-${info.project.name}.png`,
        fullPage: true,
      });
  }
  if (info.project.name === "mobile") {
    const toggle = page.getByRole("button", { name: "Toggle navigation" });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page
      .getByRole("navigation", { name: "Admin navigation" })
      .getByRole("link", { name: "Users", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Care for your learners." }),
    ).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  }
});
test("user suspension requires a reason and password and updates account state", async ({
  page,
}) => {
  const writes = await fixtures(page);
  await page.goto("/users/" + uid);
  await page
    .getByRole("button", { name: "Suspend account", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page
    .getByLabel("Reason for this change")
    .fill("Investigate account abuse");
  await page.getByLabel("Your admin password").fill("example-password");
  await page.getByRole("button", { name: "Confirm action" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Restore account" }),
  ).toBeVisible();
  expect(writes.find((x) => x.path.endsWith("/action")).body).toMatchObject({
    action: "suspend",
    reason: "Investigate account abuse",
    password: "example-password",
  });
});
test("settings save only after review and reauthentication", async ({
  page,
}) => {
  const writes = await fixtures(page);
  await page.goto("/settings");
  await page.getByLabel("Per learner / day").fill("40");
  await page.getByRole("button", { name: "Review & save settings" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(writes).toHaveLength(0);
  await page
    .getByLabel("Reason for this change")
    .fill("Pilot demand adjustment");
  await page.getByLabel("Your admin password").fill("example-password");
  await page.getByRole("button", { name: "Confirm action" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(
    writes.find((x) => x.method === "PATCH").body.settings.userDailyLimit,
  ).toBe(40);
});
test("viewer sees read-only controls and session expiry returns to login", async ({
  page,
}) => {
  await fixtures(page, { role: "viewer" });
  await page.goto("/users/" + uid);
  await expect(page.getByText("Your role allows viewing only.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Suspend account" }),
  ).toHaveCount(0);
  await page.goto("/settings");
  await expect(page.getByLabel("Per learner / day")).toBeDisabled();
  await page.route("**/api/admin/settings", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "ADMIN_SESSION", message: "Session expired." },
      }),
    }),
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Welcome to the console." }),
  ).toBeVisible();
  await expect(
    page.getByText("Your session ended. Sign in again to continue."),
  ).toBeVisible();
});
test("support replies and service emails submit only on explicit confirmation", async ({
  page,
}) => {
  const writes = await fixtures(page);
  await page.goto("/support/" + ticketId);
  await page.getByRole("button", { name: "Reply by email" }).click();
  await page
    .getByLabel("Reply", { exact: true })
    .fill("We can help you recover your guide.");
  await page
    .getByLabel("Reason for this change")
    .fill("Answer account request");
  await page.getByRole("button", { name: "Confirm action" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes[0].path).toBe("/support/" + ticketId + "/reply");
  await page.goto("/emails");
  await page.getByRole("button", { name: "Compose email" }).click();
  await page.getByLabel("Subject", { exact: true }).fill("Test message");
  await page
    .getByLabel("Message", { exact: true })
    .fill("Checking email configuration.");
  await page
    .getByRole("button", { name: "Preview email & recipients" })
    .click();
  await page.getByLabel("Reason for this message").fill("Delivery check");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes.find((x) => x.path === "/emails").body.test).toBe(true);
});
test("branded audience email previews count recipients and only sends after owner confirmation", async ({
  page,
}, info) => {
  const writes = await fixtures(page);
  await page.goto("/emails");
  await page.getByRole("button", { name: "Compose email" }).click();
  await page.getByLabel("Recipient", { exact: true }).selectOption("learners");
  await page
    .getByLabel("Subject", { exact: true })
    .fill("A clearer week of learning");
  await page
    .getByLabel("Message", { exact: true })
    .fill("Hello learners,\n\nHere is what is new in SnapSolve.");
  await page
    .getByRole("button", { name: "Preview email & recipients" })
    .click();
  await expect(page.getByText("8 recipients", { exact: true })).toBeVisible();
  const preview = page.frameLocator('iframe[title="Branded email preview"]');
  await expect(
    preview.getByRole("heading", { name: "A clearer week of learning" }),
  ).toBeVisible();
  await expect(preview.locator("img")).toHaveAttribute(
    "src",
    /^data:image\/png/,
  );
  expect(writes.some((x) => x.path === "/emails/campaigns")).toBe(false);
  await page.getByLabel("Subject", { exact: true }).fill("A clearer week");
  await expect(page.locator("iframe")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Preview email & recipients" })
    .click();
  await page.getByLabel("Reason for this message").fill("Learning update");
  await page.getByLabel("Your admin password").fill("example-password");
  await page.screenshot({
    path: `../docs/screenshots/admin-email-preview-${info.project.name}.png`,
    fullPage: true,
  });
  const emailPage = await page.context().newPage();
  await emailPage.setContent(
    renderEmail(
      {
        subject: "A clearer week",
        text: "Hello learners,\n\nHere is what is new in SnapSolve.",
      },
      true,
    ).html,
  );
  await emailPage.screenshot({
    path: `../docs/screenshots/snapsolve-email-${info.project.name}.png`,
    fullPage: true,
  });
  await emailPage.close();
  await page
    .getByRole("button", { name: "Queue email for 8 recipients" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const created = writes.find((x) => x.path === "/emails/campaigns");
  expect(created.body).toMatchObject({
    audience: "learners",
    expectedCount: 8,
    password: "example-password",
  });
  await page.getByRole("button", { name: "Start / resume sending" }).click();
  await expect(page.getByText("complete", { exact: true })).toBeVisible();
  await expect(page.getByText(/8 accepted/)).toBeVisible();
});
test("API errors preserve the action form and are retryable", async ({
  page,
}) => {
  await fixtures(page);
  await page.route("**/api/admin/users/" + uid + "/action", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "REAUTH", message: "Your admin password is incorrect." },
      }),
    }),
  );
  await page.goto("/users/" + uid);
  await page
    .getByRole("button", { name: "Suspend account", exact: true })
    .click();
  await page.getByLabel("Reason for this change").fill("Review");
  await page.getByLabel("Your admin password").fill("wrong");
  await page.getByRole("button", { name: "Confirm action" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Your admin password is incorrect.",
  );
  await expect(page.getByLabel("Reason for this change")).toHaveValue("Review");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
