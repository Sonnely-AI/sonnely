// @vitest-environment happy-dom
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
import { expect, it } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { Onboarding } from "../src/web/areas/console/onboarding.tsx";

function renderOnboarding({ termsRequired = false, onAcceptTerms = () => Promise.resolve(true) } = {}) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => {
    root.render(
      <Onboarding
        wallet="So11111111111111111111111111111111111111112"
        settings={undefined}
        cluster="mainnet"
        canFund={false}
        termsRequired={termsRequired}
        onSignIn={() => Promise.resolve(true)}
        onSignOut={() => Promise.resolve(true)}
        onSaveProfile={() => Promise.resolve(true)}
        onAcceptTerms={onAcceptTerms}
        onFinish={() => Promise.resolve(true)}
        onChooseTheme={() => Promise.resolve(true)}
        onClose={() => {}}
      />,
    );
  });
  return el;
}

function type(input: HTMLInputElement, value: string) {
  const prototype = window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

// spec/app/console/index.md, "Story: Set up the workspace profile"
it("keeps the profile input focused while typing", () => {
  const el = renderOnboarding();
  const input = el.querySelector<HTMLInputElement>('form[data-onboarding-part="form"] input');
  if (!input) throw new Error("profile input did not render");
  input.focus();
  expect(document.activeElement).toBe(input);
  act(() => type(input, "A"));
  expect(input.value).toBe("A");
  expect(document.activeElement).toBe(input);
});

// spec/app/console/index.md, "Story: Set up the workspace profile"
it("moves focus to the step heading when the step changes", async () => {
  const el = renderOnboarding();
  const form = el.querySelector('form[data-onboarding-part="form"]');
  if (!form) throw new Error("profile form did not render");
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  expect(document.activeElement).toBe(el.querySelector("#onboarding-title"));
});

it('keeps consent editable after a failed terms acceptance (spec/app/admin/crm.md, "Customer profiles are keyed by wallet")', async () => {
  const acceptance = Promise.withResolvers<boolean>();
  const el = renderOnboarding({ termsRequired: true, onAcceptTerms: () => acceptance.promise });
  const checkbox = el.querySelector<HTMLButtonElement>('[role="checkbox"]');
  const submit = el.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!checkbox || !submit) throw new Error("Consent controls did not render.");

  expect(submit.disabled).toBe(true);
  act(() => checkbox.click());
  expect(checkbox.getAttribute("aria-checked")).toBe("true");
  expect(submit.disabled).toBe(false);

  act(() => submit.click());
  expect({ submitDisabled: submit.disabled, checkboxDisabled: checkbox.disabled }).toEqual({
    submitDisabled: true,
    checkboxDisabled: true,
  });
  await act(async () => {
    acceptance.resolve(false);
    await acceptance.promise;
  });

  expect(el.querySelector('[role="alert"]')).not.toBeNull();
  expect({ submitDisabled: submit.disabled, checkboxDisabled: checkbox.disabled }).toEqual({
    submitDisabled: false,
    checkboxDisabled: false,
  });
});

function renderOnboardingWithFinish(onFinish: () => Promise<boolean>, close: () => void) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => {
    root.render(
      <Onboarding
        wallet="So11111111111111111111111111111111111111112"
        settings={undefined}
        cluster="mainnet"
        canFund
        onSignIn={() => Promise.resolve(true)}
        onSignOut={() => Promise.resolve(true)}
        onSaveProfile={() => Promise.resolve(true)}
        onAcceptTerms={() => Promise.resolve(true)}
        onFinish={onFinish}
        onChooseTheme={() => Promise.resolve(true)}
        onClose={close}
      />,
    );
  });
  return el;
}

// spec/app/console/index.md, "Story: Set up the workspace profile"
it("stays open and surfaces the failure when finishing the setup fails", async () => {
  let closed = false;
  const el = renderOnboardingWithFinish(() => Promise.resolve(false), () => { closed = true; });
  const form = el.querySelector('form[data-onboarding-part="form"]');
  if (!form) throw new Error("profile form did not render");
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  const addCredits = [...el.querySelectorAll("button")].find((button) => button.textContent?.includes("Add credits"));
  if (!addCredits) throw new Error("funding step did not render");
  await act(async () => {
    addCredits.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
  expect({ closed, errorShown: el.querySelector('p[data-onboarding-part="error"]')?.textContent ?? "" }).toEqual({
    closed: false,
    errorShown: "Could not save your setup choice. Check your connection and try again.",
  });
});
