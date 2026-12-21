export type Draft = {
  listingMethod: "manual" | "website-import";
  organization: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  programTitle: string;
  activity: string;
  schedule: string;
  age: string;
  price: string;
  availability: string;
  location: string;
  province: string;
  municipality: string;
  postalCode: string;
};

export type FieldName = keyof Draft;
export type Errors = Partial<Record<FieldName, string>>;

export const emptyDraft: Draft = {
  listingMethod: "manual",
  organization: "",
  contactName: "",
  email: "",
  phone: "",
  website: "",
  programTitle: "",
  activity: "",
  schedule: "",
  age: "",
  price: "",
  availability: "Check organizer",
  location: "",
  province: "",
  municipality: "",
  postalCode: "",
};

export const fieldLabels: Record<FieldName, string> = {
  listingMethod: "Listing method",
  organization: "Organization name",
  contactName: "Contact name",
  email: "Email",
  phone: "Phone number",
  website: "Website",
  programTitle: "Program name",
  activity: "Primary activity",
  schedule: "Schedule",
  age: "Age group",
  price: "Price",
  availability: "Availability",
  location: "Program street address",
  province: "Province or territory",
  municipality: "City or municipality",
  postalCode: "Postal code",
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[+\d][\d\s().-]{6,}$/;
const postalPattern = /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/;

function required(draft: Draft, names: FieldName[], errors: Errors) {
  for (const name of names) if (!draft[name].trim()) errors[name] = "Enter a value.";
}

export function validateStep(draft: Draft, step: number): Errors {
  const errors: Errors = {};
  if (step === 0) {
    required(draft, ["organization", "contactName", "email", "phone"], errors);
    if (draft.email && !emailPattern.test(draft.email)) errors.email = "Enter a valid email address.";
    if (draft.phone && !phonePattern.test(draft.phone)) errors.phone = "Enter a valid phone number.";
  }
  if (step === 1) {
    required(draft, ["activity"], errors);
    if (draft.listingMethod === "manual") required(draft, ["programTitle", "schedule", "age", "price", "availability"], errors);
    if (draft.listingMethod === "website-import") required(draft, ["website"], errors);
    if (draft.website) {
      try {
        const url = new URL(draft.website);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
      } catch {
        errors.website = "Enter a complete website address beginning with https://.";
      }
    }
  }
  if (step === 2) {
    required(draft, ["location", "province", "municipality", "postalCode"], errors);
    if (draft.postalCode && !postalPattern.test(draft.postalCode)) errors.postalCode = "Enter a valid Canadian postal code, such as A1A 1A1.";
  }
  return errors;
}
