import assert from "node:assert/strict";
import test from "node:test";
import { emptyDraft, validateStep, type Draft } from "./submission-validation";

const complete: Draft = {
  ...emptyDraft,
  organization: "Town Sports Club",
  contactName: "Alex Morgan",
  email: "alex@example.ca",
  phone: "416-555-0123",
  website: "https://example.ca/program",
  programTitle: "Junior Basketball",
  activity: "Basketball",
  schedule: "Tuesdays for 8 weeks",
  age: "Ages 8–10",
  price: "$200",
  location: "123 Main Street",
  province: "Ontario",
  municipality: "Toronto",
  postalCode: "M5V 2T6",
};

test("contact step reports required and malformed contact fields", () => {
  assert.deepEqual(validateStep(emptyDraft, 0), {
    organization: "Enter a value.",
    contactName: "Enter a value.",
    email: "Enter a value.",
    phone: "Enter a value.",
  });
  const errors = validateStep({ ...complete, email: "not-an-email", phone: "12" }, 0);
  assert.match(errors.email ?? "", /valid email/);
  assert.match(errors.phone ?? "", /valid phone/);
});

test("manual method requires one program's complete details", () => {
  const errors = validateStep({ ...complete, programTitle: "", schedule: "", age: "", price: "" }, 1);
  assert.deepEqual(Object.keys(errors).sort(), ["age", "price", "programTitle", "schedule"]);
});

test("website import requires a valid website but keeps primary activity required", () => {
  const importDraft: Draft = { ...complete, listingMethod: "website-import", programTitle: "", schedule: "", age: "", price: "" };
  assert.deepEqual(validateStep(importDraft, 1), {});
  assert.deepEqual(validateStep({ ...importDraft, website: "", activity: "" }, 1), {
    activity: "Enter a value.",
    website: "Enter a value.",
  });
  assert.match(validateStep({ ...importDraft, website: "example.ca" }, 1).website ?? "", /https:\/\//);
});

test("location step accepts Canadian postal codes with or without a space", () => {
  assert.deepEqual(validateStep(complete, 2), {});
  assert.deepEqual(validateStep({ ...complete, postalCode: "M5V2T6" }, 2), {});
  assert.match(validateStep({ ...complete, postalCode: "12345" }, 2).postalCode ?? "", /Canadian postal code/);
});
