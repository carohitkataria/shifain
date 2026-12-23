/**
 * Sign-up against the in-memory database: the account opens only once the
 * email code (and the mobile code, when one went out) comes back, and it opens
 * with the password chosen on the form. Run with the scenario hooks:
 *
 *   node --conditions=react-server --import ./scripts/test/scenario-hooks.mjs --experimental-strip-types scripts/test/signup.test.mts
 */
import assert from "node:assert/strict";
const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const auth = await import("../../src/lib/patient-auth.ts");
const phones = await import("../../src/lib/phone-codes.ts");
const { hashPassword } = await import("../../src/lib/password-hash.ts");
const { checkPassword } = await import("../../src/lib/patient-password.ts");

resetFakeDb();
const email = "asha@example.com";
const details = { firstName: "Asha", lastName: "Rao", address: "12 Lake Road", city: "Pune", postalCode: "411001", country: "India", dial: "+91", phone: "98123 45678", locale: "en" };

// Nothing is set up to send, so (outside production) both codes come back for the test.
const mail = await auth.requestEmailCode(email, details, await hashPassword("correct horse"));
assert.equal(mail.status, "dev");
const emailCode = (mail as { code: string }).code;
assert.equal(fakeCollection("patient_accounts").length, 0, "no account before the code");
assert.ok(!JSON.stringify(fakeCollection("signin_codes")).includes("correct horse"), "the password is never stored, only its hash");

// A sign-up may send a code to a number nobody has yet; a sign-in may not.
assert.deepEqual(await phones.requestPhoneCode("+91 98123 45678"), { status: "sent" }, "unknown number on sign-in: nothing sent");
const phone = await phones.requestPhoneCode("+91 98123 45678", { signUp: true });
assert.equal(phone.status, "dev");
const phoneCode = (phone as { code: string }).code;
await auth.requirePhoneForSignUp(email);
assert.deepEqual(await auth.pendingSignUp(email), { phone: "+9198123 45678", phoneCheck: true });

// The email code alone is not enough once a mobile code went out.
assert.equal(await auth.verifyEmailCode(email, emailCode), null);
assert.equal(fakeCollection("patient_accounts").length, 0);
// A wrong mobile code is refused; a right one, checked without spending it, then the email code opens the account.
assert.equal(await phones.verifyPhoneCode("+919812345678", phoneCode === "000000" ? "111111" : "000000", { consume: false }), null);
assert.equal(await phones.verifyPhoneCode("+919812345678", phoneCode, { consume: false }), "919812345678");
assert.equal(await auth.verifyEmailCode(email, emailCode, { phoneVerified: true }), email);
await phones.spendPhoneCode("+919812345678");

const [account] = fakeCollection("patient_accounts") as { passwordHash?: string; phoneVerifiedAt?: string; firstName: string }[];
assert.equal(account.firstName, "Asha");
assert.ok(account.passwordHash && account.phoneVerifiedAt, "opened with the password, the mobile proved");
assert.ok(await checkPassword(email, "correct horse"), "signs in with the sign-up password");
assert.ok(await checkPassword("+91 98123 45678", "correct horse"), "and with the mobile number");
assert.equal(await checkPassword(email, "wrong horse"), null);
assert.equal(await phones.verifyPhoneCode("+919812345678", phoneCode), null, "one code, one use");

// Without a mobile code the email code alone opens the account, still with the password.
resetFakeDb();
const solo = await auth.requestEmailCode("ravi@example.com", { ...details, phone: "99887 76655" }, await hashPassword("another one"));
assert.equal(await auth.verifyEmailCode("ravi@example.com", (solo as { code: string }).code), "ravi@example.com");
assert.ok(await checkPassword("ravi@example.com", "another one"));

console.log("sign-up: codes before the account, mobile code when sent, password from the form pass");
