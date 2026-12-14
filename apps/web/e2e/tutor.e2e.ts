import { modelPort } from "../playwright.config";
import { expect, test } from "./coverage";
import { freshEmail, signUpWithInvite } from "./invitee";

/**
 * The tutor with a model behind it. The e2e server points the model router at a mock OpenAI-compatible endpoint
 * (e2e/mock-model.mjs) that always answers the same sentence: what the learner sees is what the tutor passes on, and the
 * mock keeps what the app sent, so the test can check the request too. practice.e2e.ts covers the lesson flow and the
 * static explanations.
 */
const MOCK_REPLY = "Hi! I'm the PyLab tutor.";
const sentToModel = async (request: import("@playwright/test").APIRequestContext) =>
  (await (await request.get(`http://127.0.0.1:${modelPort}/__requests`)).json()) as {
    messages: { role: string; content: string }[];
  }[];

test("a graded hint and the explanation of a rare error come from the model", async ({ page, request }) => {
  await signUpWithInvite(page, "en", freshEmail("tutor"));
  await page.goto("/en/app/lesson/p1-m1-l1");
  const run = page.getByRole("button", { name: /^Run/ });
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await page.getByTestId("next-step").click();
  await page.getByRole("radio", { name: "Total:10" }).click();
  await page.getByTestId("check").click();
  await page.getByTestId("next-step").click();
  // Exercise 2 is code: a wrong try, then a graded hint, which is the model's text with the learner's code in its request.
  const editor = page.getByRole("textbox", { name: "Code editor" });
  const typeCode = async (code: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(code);
  };
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode('print("Hello")');
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toContainText("Not yet");
  await page.getByTestId("tutor-toggle").click();
  const drawer = page.getByTestId("tutor-drawer");
  await drawer.getByTestId("tutor-next-hint").click();
  await expect(drawer.getByTestId("tutor-hint").first()).toContainText(MOCK_REPLY);
  await page.getByRole("button", { name: "Close the tutor" }).click();
  const requests = await sentToModel(request);
  expect(requests.length).toBeGreaterThanOrEqual(1);
  expect(
    requests.some((r) =>
      r.messages
        .map((m) => m.content)
        .join("\n")
        .includes('print("Hello")'),
    ),
  ).toBe(true);

  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText('print("Hello")\nprint("I am learning Python")');
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toContainText("Solved");
  await page.getByTestId("next-step").click();
  await page.getByRole("radio", { name: "Nothing: it is a comment" }).click();
  await page.getByTestId("check").click();
  await page.getByTestId("next-step").click();

  // An error the static map does not know goes to the model.
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode('raise RuntimeError("boom")');
  await page.getByTestId("check").click();
  const error = page.getByTestId("error-panel");
  await expect(error).toContainText("RuntimeError");
  await error.getByTestId("explain-error").click();
  await expect(page.getByTestId("tutor-explain")).toContainText(MOCK_REPLY);
});
