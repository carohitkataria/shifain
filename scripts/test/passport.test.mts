/** Filling in the visa form from the passport page: what is kept, and what the patient typed is never replaced. */
import assert from "node:assert/strict";
import { fillFromPassport, normalisePassport } from "../../src/lib/passport-rules.ts";
import type { VisaDetails } from "../../src/lib/visa-rules.ts";

const empty = {} as VisaDetails;
const read = normalisePassport({ fullName: "MALIKA<<KARIMOVA", dateOfBirth: "1972-03-04", nationality: "Uzbekistan", passportNumber: "fa 1234567", passportIssued: "2022-01-10", passportExpires: "2032-01-09", motherName: "" });
assert.equal(read.fullName, "MALIKA KARIMOVA");
assert.equal(read.passportNumber, "FA1234567");
assert.equal("motherName" in read, false);

// Impossible or contradicting values are left empty for the patient to type.
assert.equal(normalisePassport({ dateOfBirth: "1972-02-31" }).dateOfBirth, undefined);
assert.equal(normalisePassport({ passportNumber: "FA12?4567" }).passportNumber, undefined);
assert.equal(normalisePassport({ passportIssued: "2032-01-01", passportExpires: "2022-01-01" }).passportExpires, undefined);
assert.deepEqual(normalisePassport(null), {});

const typed = fillFromPassport({ ...empty, fullName: "Malika Karimova", passportNumber: "FA1234567" } as VisaDetails, read, empty);
assert.equal(typed.fullName, "Malika Karimova", "what the patient typed stays");
assert.equal(typed.dateOfBirth, "1972-03-04", "blanks are filled");
const renewed = fillFromPassport({ ...empty, passportNumber: "AA0000001", passportExpires: "2026-01-01" } as VisaDetails, read, empty);
assert.equal(renewed.passportExpires, "2032-01-09", "a new passport replaces the old one's details");

console.log("passport: reading, checking and filling pass");
