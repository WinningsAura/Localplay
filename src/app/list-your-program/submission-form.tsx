"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import styles from "./submission.module.css";
import { emptyDraft, fieldLabels, type Draft, type FieldName, validateStep } from "./submission-validation";

const DRAFT_KEY = "localplay-organizer-submission-draft-v1";
const steps = ["Contact & organization", "Program details", "Location & review"];

function FieldError({ name, errors }: { name: FieldName; errors: Partial<Record<FieldName, string>> }) {
  return errors[name] ? <span className={styles.fieldError} id={`${name}-error`}>{errors[name]}</span> : null;
}

function describedBy(name: FieldName, errors: Partial<Record<FieldName, string>>, hint?: string) {
  return [hint, errors[name] ? `${name}-error` : ""].filter(Boolean).join(" ") || undefined;
}

export default function SubmissionForm() {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) setDraft({ ...emptyDraft, ...JSON.parse(saved) });
    } catch {
      localStorage.removeItem(DRAFT_KEY);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || status === "done") return;
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft, ready, status]);

  function update(name: FieldName, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  }

  function validateCurrentStep() {
    const nextErrors = validateStep(draft, step);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      requestAnimationFrame(() => summaryRef.current?.focus());
      return false;
    }
    return true;
  }

  function goTo(nextStep: number) {
    setErrors({});
    setStep(nextStep);
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function next() {
    if (validateCurrentStep()) goTo(step + 1);
  }

  function blur(name: FieldName) {
    const fieldError = validateStep(draft, step)[name];
    setErrors((current) => ({ ...current, [name]: fieldError }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateCurrentStep()) return;
    setStatus("sending");
    setMessage("");
    try {
      const response = await fetch("/api/organizer-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "The submission could not be saved.");
      localStorage.removeItem(DRAFT_KEY);
      setStatus("done");
      setMessage("Thank you. Your program was received for review.");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "The submission could not be saved. Please try again.");
    }
  }

  function startAgain() {
    setDraft(emptyDraft);
    setStep(0);
    setErrors({});
    setMessage("");
    setStatus("idle");
    localStorage.removeItem(DRAFT_KEY);
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  if (status === "done") {
    return <section className={styles.success} aria-labelledby="success-title">
      <span className={styles.successMark} aria-hidden="true">✓</span>
      <h2 id="success-title">Your program is in review</h2>
      <p role="status">{message}</p>
      <p>LocalPlay will review this one-program submission before it appears publicly.</p>
      <button type="button" onClick={startAgain}>List another program</button>
    </section>;
  }

  const stepErrors = Object.entries(errors).filter((entry): entry is [FieldName, string] => Boolean(entry[1]));
  const fieldProps = (name: FieldName, hint?: string) => ({
    id: name,
    name,
    value: draft[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => update(name, event.target.value),
    onBlur: () => blur(name),
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": describedBy(name, errors, hint),
  });

  return <form className={styles.form} onSubmit={submit} noValidate>
    <ol className={styles.progress} aria-label="Submission progress">
      {steps.map((label, index) => <li key={label} className={index === step ? styles.currentStep : index < step ? styles.completeStep : ""} aria-current={index === step ? "step" : undefined}>
        <span aria-hidden="true">{index < step ? "✓" : index + 1}</span><small>{label}</small>
      </li>)}
    </ol>

    <div className={styles.stepHeading}>
      <p>Step {step + 1} of 3</p>
      <h2 ref={headingRef} tabIndex={-1}>{steps[step]}</h2>
      <p>Fields marked <span className={styles.required} aria-hidden="true">*</span> are required.</p>
    </div>

    {stepErrors.length > 0 && <div ref={summaryRef} className={styles.errorSummary} role="alert" tabIndex={-1} aria-labelledby="error-title">
      <h3 id="error-title">Please fix {stepErrors.length === 1 ? "this field" : "these fields"}:</h3>
      <ul>{stepErrors.map(([name, error]) => <li key={name}><a href={`#${name}`}>{fieldLabels[name]}: {error}</a></li>)}</ul>
    </div>}

    {step === 0 && <div className={styles.fields}>
      <fieldset className={styles.methodFieldset}>
        <legend>How would you like to add this program? <span className={styles.required} aria-hidden="true">*</span></legend>
        <div className={styles.methodChoices}>
          <label className={draft.listingMethod === "manual" ? styles.selectedMethod : ""}>
            <input type="radio" name="listingMethod" value="manual" checked={draft.listingMethod === "manual"} onChange={() => update("listingMethod", "manual")} />
            <span><strong>Enter program details</strong><small>I’ll provide the information now.</small></span>
          </label>
          <label className={draft.listingMethod === "website-import" ? styles.selectedMethod : ""}>
            <input type="radio" name="listingMethod" value="website-import" checked={draft.listingMethod === "website-import"} onChange={() => update("listingMethod", "website-import")} />
            <span><strong>Import from my website</strong><small>LocalPlay will prepare details from my public website.</small></span>
          </label>
        </div>
      </fieldset>
      <label htmlFor="organization">Organization name <span className={styles.required} aria-hidden="true">*</span></label>
      <input {...fieldProps("organization")} autoComplete="organization" />
      <FieldError name="organization" errors={errors} />
      <div className={styles.twoColumns}>
        <div><label htmlFor="contactName">Contact name <span className={styles.required} aria-hidden="true">*</span></label><input {...fieldProps("contactName")} autoComplete="name" /><FieldError name="contactName" errors={errors} /></div>
        <div><label htmlFor="email">Email <span className={styles.required} aria-hidden="true">*</span></label><input {...fieldProps("email")} type="email" autoComplete="email" /><FieldError name="email" errors={errors} /></div>
      </div>
      <label htmlFor="phone">Phone number <span className={styles.required} aria-hidden="true">*</span></label>
      <input {...fieldProps("phone")} type="tel" autoComplete="tel" placeholder="(000) 000-0000" />
      <FieldError name="phone" errors={errors} />
    </div>}

    {step === 1 && <div className={styles.fields}>
      <aside className={styles.oneProgramNote}><strong>Submit one program at a time.</strong><span>You can start another submission after this one is sent.</span></aside>
      <label htmlFor="website">Website {draft.listingMethod === "website-import" && <span className={styles.required} aria-hidden="true">*</span>}</label>
      <input {...fieldProps("website", "website-hint")} type="url" inputMode="url" placeholder="https://example.ca/program" />
      <small id="website-hint">Include https:// and link directly to the program page when possible.</small>
      <FieldError name="website" errors={errors} />
      {draft.listingMethod === "manual" && <>
        <label htmlFor="programTitle">Program name <span className={styles.required} aria-hidden="true">*</span></label>
        <input {...fieldProps("programTitle")} placeholder="U9 Recreational Basketball" />
        <FieldError name="programTitle" errors={errors} />
      </>}
      <label htmlFor="activity">Primary activity <span className={styles.required} aria-hidden="true">*</span></label>
      <input {...fieldProps("activity", "activity-hint")} placeholder="Basketball" />
      <small id="activity-hint">Choose one primary activity for this program.</small>
      <FieldError name="activity" errors={errors} />
      {draft.listingMethod === "manual" && <>
        <div className={styles.twoColumns}>
          <div><label htmlFor="schedule">Schedule <span className={styles.required} aria-hidden="true">*</span></label><input {...fieldProps("schedule")} placeholder="Tuesdays · 8 weeks" /><FieldError name="schedule" errors={errors} /></div>
          <div><label htmlFor="age">Age group <span className={styles.required} aria-hidden="true">*</span></label><input {...fieldProps("age")} placeholder="Ages 8–10" /><FieldError name="age" errors={errors} /></div>
        </div>
        <div className={styles.twoColumns}>
          <div><label htmlFor="price">Price <span className={styles.required} aria-hidden="true">*</span></label><input {...fieldProps("price")} placeholder="$200 or Free" /><FieldError name="price" errors={errors} /></div>
          <div><label htmlFor="availability">Availability <span className={styles.required} aria-hidden="true">*</span></label><select {...fieldProps("availability")}><option>Open</option><option>Limited</option><option>Waitlist</option><option>Closed</option><option>Check organizer</option></select><FieldError name="availability" errors={errors} /></div>
        </div>
      </>}
    </div>}

    {step === 2 && <div className={styles.fields}>
      <label htmlFor="location">Program street address <span className={styles.required} aria-hidden="true">*</span></label>
      <input {...fieldProps("location")} autoComplete="street-address" placeholder="123 Main Street" />
      <FieldError name="location" errors={errors} />
      <div className={styles.twoColumns}>
        <div><label htmlFor="municipality">City or municipality <span className={styles.required} aria-hidden="true">*</span></label><input {...fieldProps("municipality")} autoComplete="address-level2" /><FieldError name="municipality" errors={errors} /></div>
        <div><label htmlFor="province">Province or territory <span className={styles.required} aria-hidden="true">*</span></label><input {...fieldProps("province")} autoComplete="address-level1" /><FieldError name="province" errors={errors} /></div>
      </div>
      <label htmlFor="postalCode">Postal code <span className={styles.required} aria-hidden="true">*</span></label>
      <input {...fieldProps("postalCode", "postal-hint")} autoComplete="postal-code" placeholder="A1A 1A1" />
      <small id="postal-hint">Canadian postal code, for example A1A 1A1.</small>
      <FieldError name="postalCode" errors={errors} />
      <section className={styles.review} aria-labelledby="review-title">
        <div><p>Final review</p><h3 id="review-title">Check before you submit</h3></div>
        <dl>
          <div><dt>Method</dt><dd>{draft.listingMethod === "manual" ? "Enter program details" : "Website import"}</dd></div>
          <div><dt>Organization</dt><dd>{draft.organization}</dd></div>
          <div><dt>Program</dt><dd>{draft.programTitle || draft.activity}</dd></div>
          <div><dt>Location</dt><dd>{[draft.location, draft.municipality, draft.province, draft.postalCode].filter(Boolean).join(", ") || "Complete the location fields above"}</dd></div>
        </dl>
        <button type="button" className={styles.editButton} onClick={() => goTo(0)}>Edit contact</button>
        <button type="button" className={styles.editButton} onClick={() => goTo(1)}>Edit program</button>
      </section>
    </div>}

    {status === "error" && <p role="alert" className={styles.submitError}>{message}</p>}
    <div className={styles.actions}>
      {step > 0 && <button className={styles.secondaryButton} type="button" onClick={() => goTo(step - 1)}>← Back</button>}
      {step < 2 ? <button className={styles.primaryButton} type="button" onClick={next}>Continue</button> : <button className={styles.primaryButton} disabled={status === "sending"} type="submit">{status === "sending" ? "Sending…" : "Submit for review"}</button>}
    </div>
    <p className={styles.draftNote} aria-live="polite">Your draft is saved on this device as you type.</p>
  </form>;
}
