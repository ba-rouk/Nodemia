import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  isValidEmailAddress,
  isValidLoginIdentifier,
  isValidUsername,
  normalizeEmailAddress
} from "../supabase/functions/_shared/email-validation.mjs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("app/page.jsx");
const login = read("supabase/functions/username-login/index.ts");
const signup = read("supabase/functions/username-signup/index.ts");

const validEmails = [
  "person@example.com",
  "first.last+tag@sub.example.co.uk",
  "O'Connor@example.org",
  "user_name-123@example.io",
  "  PERSON+tag@Example.COM  "
];
for (const email of validEmails) {
  assert.equal(isValidEmailAddress(email), true, "expected valid email: " + email);
}
assert.equal(normalizeEmailAddress("  PERSON+tag@Example.COM  "), "person+tag@example.com");

const invalidEmails = [
  "",
  "not-an-email",
  "person@",
  "@example.com",
  "person@example",
  "person@@example.com",
  "person name@example.com",
  "person..name@example.com",
  ".person@example.com",
  "person.@example.com",
  "person@example..com",
  "person@-example.com",
  "person@example-.com",
  "person@exa_mple.com",
  "person@example.c",
  "person@" + "a".repeat(250) + ".com",
  "a".repeat(65) + "@example.com"
];
for (const email of invalidEmails) {
  assert.equal(isValidEmailAddress(email), false, "expected invalid email: " + email);
}

assert.equal(isValidLoginIdentifier("barouk_123"), true);
assert.equal(isValidLoginIdentifier("person@example.com"), true);
assert.equal(isValidLoginIdentifier("  PERSON@EXAMPLE.COM "), true);
assert.equal(isValidLoginIdentifier("invalid@"), false);
assert.equal(isValidLoginIdentifier("bad username"), false);
assert.equal(isValidUsername("nodemia_user"), true);
assert.equal(isValidUsername("no"), false);

assert.match(page, /isValidEmailAddress/);
assert.match(page, /isValidLoginIdentifier/);
assert.match(page, /Email or username/);
assert.match(page, /Use the email address or username you registered with/);
assert.match(page, /normalizeEmailAddress\(email\)/);
assert.match(page, /supabase\.functions\.invoke\("username-password-reset"/);
assert.match(page, /recoveryData\?\.matched === true/);
assert.match(page, /reset link sent to email/);
assert.match(page, /invalid email or username/);
const resetFunction = read("supabase/functions/username-password-reset/index.ts");
assert.match(resetFunction, /redirect_to/);
assert.match(resetFunction, /return json\(\{ success: true, matched \}/);
assert.match(page, /Account username/);
assert.match(page, /Enter the username of the account you want to recover/);
assert.match(page, /mode === "forgot" \? \(/);
assert.match(page, /id="recovery-password"/);
assert.match(page, /id="recovery-confirm"/);
assert.match(page, /setRecoveryComplete\(true\)/);
assert.match(page, /Go to home page/);
assert.doesNotMatch(page, /window\.location\.origin \+ "\/"/);
assert.doesNotMatch(page, /window\.location\.replace\("\/#\/home"\)/);
assert.doesNotMatch(page, /\\{2}s@/, "the old double-escaped whitespace regex must not return");

assert.match(login, /isValidLoginIdentifier\(identifier\)/);
assert.match(login, /isEmailIdentifier \? "email" : "username"/);
assert.match(login, /consumeLoginRateLimit/);
assert.match(login, /p_max_attempts: 20, p_window_seconds: 900/, "username login limit must allow 20 attempts per 15-minute window");
assert.match(signup, /isValidEmailAddress\(email\)/);
assert.match(signup, /normalizeEmailAddress\(body\.email\)/);
const signupRateLimitIndex = signup.indexOf('consumeIdentityRateLimit(projectUrl, adminKey, "signup:v3:" + email');
const usernameValidationIndex = signup.indexOf('if (!/^[a-z0-9_]{3,24}$/.test(username))');
const emailValidationIndex = signup.indexOf('if (!isValidEmailAddress(email))');
const passwordValidationIndex = signup.indexOf('if (password.length < 8 || password.length > 72)');
const existingUsernameCheckIndex = signup.indexOf('if (Array.isArray(existingProfiles) && existingProfiles.length > 0)');
assert.ok(signupRateLimitIndex > usernameValidationIndex, "signup rate limit must follow username validation");
assert.ok(signupRateLimitIndex > emailValidationIndex, "signup rate limit must follow email validation");
assert.ok(signupRateLimitIndex > passwordValidationIndex, "signup rate limit must follow password validation");
assert.ok(signupRateLimitIndex > existingUsernameCheckIndex, "username conflicts must not consume signup attempts");
assert.match(signup, /requestId, 8, 900/);
const resetPage = read("app/reset-password/page.jsx");
assert.match(resetPage, /New password/);
assert.match(resetPage, /Re-enter new password/);
assert.match(resetPage, /Save password/);
assert.match(resetPage, /supabase\.auth\.updateUser\(\{ password \}\)/);
assert.match(resetPage, /router\.replace\("\/"\)/);
assert.match(resetPage, /PASSWORD_RECOVERY/);

for (const source of [login, signup]) {
  assert.match(source, /https:\/\/nodemia\.vercel\.app/);
  assert.match(source, /function originAllowed/);
  assert.match(source, /origin && originAllowed\(origin\)/);
  assert.match(source, /nodemia-\[a-z0-9-\]\+/);
}

console.log("Auth email validation and login identifier tests passed.");
