"use client";

import { useEffect, useMemo, useState } from "react";
import AdminNavigation from "../../../components/AdminNavigation";

type Status = "pending" | "approved" | "rejected";
type Submission = {
  id: string;
  submittedAt: string;
  organization: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  activities: string;
  location: string;
  province: string;
  municipality: string;
  postalCode: string;
  status: Status;
  notes: string;
  programTitle: string;
  schedule: string;
  age: string;
  price: string;
  availability: string;
};
type Listing = {
  id: string;
  sourceSubmissionId: string;
  ownerEmail?: string;
  icon: string;
  name: string;
  programTitle?: string;
  activity: string;
  address: string;
  province: string;
  municipality: string;
  postalCode: string;
  phone: string;
  website: string;
  schedule?: string;
  age?: string;
  price?: string;
  availability?: string;
};

export default function AdminSubmissions() {
  const [items, setItems] = useState<Submission[]>([]);
  const [filter, setFilter] = useState<Status | "all">("pending");
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [listings, setListings] = useState<Listing[]>([]);
  const [editingListing, setEditingListing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [submissionBackup, setSubmissionBackup] = useState<Submission | null>(null);
  const [listingBackup, setListingBackup] = useState<Listing | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/organizer-submissions", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error("Unable to load submissions."); return r.json(); }),
      fetch("/api/listings", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error("Unable to load listings."); return r.json(); }),
    ])
      .then(([submissions, publicListings]) => { setItems(submissions); setListings(publicListings); })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to load review data."))
      .finally(() => setLoading(false));
  }, []);
  const visible = useMemo(
    () => items.filter((item) => filter === "all" || item.status === filter),
    [items, filter],
  );
  const count = (status: Status) =>
    items.filter((item) => item.status === status).length;

  async function save(item: Submission, status?: Status) {
    setBusy(item.id); setMessage("");
    try {
      const next = { ...item, status: status ?? item.status };
      const response = await fetch("/api/organizer-submissions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
      const updated = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(updated.error || "The submission could not be saved.");
      setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
      setEditing(null); setSubmissionBackup(null); setMessage("Submission saved.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "The submission could not be saved."); }
    finally { setBusy(null); }
  }

  async function approveAndPublish(item: Submission) {
    if (!window.confirm(`Approve and publish ${item.programTitle || item.activities}?`)) return;
    setBusy(item.id); setMessage("");
    try {
      const response = await fetch("/api/organizer-submissions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...item, action: "approve-and-publish" }) });
      const updated = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(updated.error || "Approval and publishing failed.");
      setItems((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      const listingsResponse = await fetch("/api/listings", { cache: "no-store" });
      if (listingsResponse.ok) setListings(await listingsResponse.json());
      setEditing(null); setSubmissionBackup(null); setMessage("Submission approved and listing published.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Approval and publishing failed."); }
    finally { setBusy(null); }
  }

  function updateListing(id: string, field: keyof Listing, value: string) {
    setListings((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
  }
  async function saveListing(item: Listing) {
    setBusy(item.id); setMessage("");
    try {
      const response = await fetch("/api/listings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      const updated = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(updated.error || "The listing could not be saved.");
      setListings((current) =>
        current.map((entry) => (entry.id === updated.id ? updated : entry)),
      );
      setEditingListing(null); setListingBackup(null); setMessage("Listing saved.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "The listing could not be saved.");
    } finally {
      setBusy(null);
    }
  }
  async function removeListing(item: Listing) {
    if (!window.confirm(`Remove ${item.name} from LocalPlay?`)) return;
    setBusy(item.id); setMessage("");
    try {
      if (item.sourceSubmissionId) {
        const submission = items.find((entry) => entry.id === item.sourceSubmissionId);
        if (!submission) throw new Error("The linked submission could not be found.");
        const response = await fetch("/api/organizer-submissions", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...submission, status: "pending" }),
        });
        const updated = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(updated.error || "The listing could not be unpublished.");
        setItems((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      } else {
        const response = await fetch("/api/listings", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "The listing could not be removed.");
      }
      setListings((current) => current.filter((entry) => entry.id !== item.id));
      setMessage(item.sourceSubmissionId ? "Listing unpublished and submission returned to pending." : "Listing removed.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "The listing could not be removed.");
    } finally {
      setBusy(null);
    }
  }

  function update(id: string, field: keyof Submission, value: string) {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
  }

  return (
    <main className="adminPage">
      <AdminNavigation active="/admin/submissions" />
      <section className="adminContent">
        <div className="adminTitle">
          <div>
            <span className="kicker">ORGANIZER REVIEW</span>
            <h1>Submissions</h1>
            <p>
              Review organizer information before it is published on LocalPlay.
            </p>
          </div>
          <div className="reviewTotal">
            <strong>{items.length}</strong>
            <span>Total submissions</span>
          </div>
        </div>
        <div className="adminTabs">
          {(["pending", "approved", "rejected", "all"] as const).map(
            (status) => (
              <button
                className={filter === status ? "active" : ""}
                onClick={() => setFilter(status)}
                key={status}
              >
                {status[0].toUpperCase() + status.slice(1)}{" "}
                {status !== "all" && <b>{count(status)}</b>}
              </button>
            ),
          )}
        </div>
        {message && <p role="status" aria-live="polite" className={message.includes("failed") || message.includes("could not") ? "formError" : "formSuccess"}>{message}</p>}
        {error ? (
          <div className="adminEmpty" role="alert">{error}</div>
        ) : loading ? (
          <div className="adminEmpty" role="status">Loading submissions…</div>
        ) : visible.length === 0 ? (
          <div className="adminEmpty">
            No {filter === "all" ? "" : filter} submissions.
          </div>
        ) : (
          <div className="reviewList">
            {visible.map((item) => (
              <article className="reviewCard" key={item.id}>
                <div className="reviewHeader">
                  <div>
                    <span className={`status ${item.status}`}>
                      {item.status === "approved" && !listings.some((listing) => listing.sourceSubmissionId === item.id) ? "approved · not published" : item.status}
                    </span>
                    <h2>{item.organization}</h2>
                    <small>
                      Submitted{" "}
                      {new Date(item.submittedAt).toLocaleString("en-CA")}
                    </small>
                  </div>
                  <button
                    className="editButton"
                    onClick={() => {
                      if (editing === item.id) {
                        if (submissionBackup) setItems((current) => current.map((entry) => entry.id === item.id ? submissionBackup : entry));
                        setEditing(null); setSubmissionBackup(null);
                      } else { setSubmissionBackup({ ...item }); setEditing(item.id); }
                    }}
                  >
                    {editing === item.id ? "Cancel changes" : "Edit"}
                  </button>
                </div>
                {editing === item.id ? (
                  <div className="editGrid">
                    <label>
                      Organization
                      <input
                        value={item.organization}
                        onChange={(e) =>
                          update(item.id, "organization", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Contact
                      <input
                        value={item.contactName}
                        onChange={(e) =>
                          update(item.id, "contactName", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Email
                      <input
                        value={item.email}
                        onChange={(e) =>
                          update(item.id, "email", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Phone
                      <input
                        value={item.phone ?? ""}
                        onChange={(e) =>
                          update(item.id, "phone", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Website
                      <input
                        value={item.website || "https://www."}
                        onChange={(e) =>
                          update(item.id, "website", e.target.value)
                        }
                      />
                    </label>
                    <label>Program name<input value={item.programTitle || ""} onChange={(e) => update(item.id, "programTitle", e.target.value)} /></label>
                    <label>Primary activity<input value={item.activities} onChange={(e) => update(item.id, "activities", e.target.value)} /></label>
                    <label>Schedule<input value={item.schedule || ""} onChange={(e) => update(item.id, "schedule", e.target.value)} /></label>
                    <label>Age group<input value={item.age || ""} onChange={(e) => update(item.id, "age", e.target.value)} /></label>
                    <label>Price<input value={item.price || ""} onChange={(e) => update(item.id, "price", e.target.value)} /></label>
                    <label>Availability<select value={item.availability || "Check organizer"} onChange={(e) => update(item.id, "availability", e.target.value)}><option>Open</option><option>Limited</option><option>Waitlist</option><option>Closed</option><option>Check organizer</option></select></label>
                    <label>
                      Street address
                      <textarea
                        value={item.location}
                        onChange={(e) =>
                          update(item.id, "location", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Province
                      <input
                        value={item.province}
                        onChange={(e) =>
                          update(item.id, "province", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      City or municipality
                      <input
                        value={item.municipality}
                        onChange={(e) =>
                          update(item.id, "municipality", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Postal code
                      <input
                        value={item.postalCode ?? ""}
                        onChange={(e) =>
                          update(item.id, "postalCode", e.target.value)
                        }
                      />
                    </label>
                    <label className="wide">
                      Review notes
                      <textarea
                        value={item.notes}
                        onChange={(e) =>
                          update(item.id, "notes", e.target.value)
                        }
                        placeholder="Internal notes—not shown publicly"
                      />
                    </label>
                    <button className="saveButton" disabled={busy === item.id} onClick={() => save(item)}>
                      {busy === item.id ? "Saving…" : "Save changes"}
                    </button>
                  </div>
                ) : (
                  <div className="reviewDetails">
                    <div>
                      <span>Contact</span>
                      <strong>{item.contactName}</strong>
                      <a href={`mailto:${item.email}`}>{item.email}</a>
                      <strong>{item.phone || "Phone not provided"}</strong>
                    </div>
                    <div>
                      <span>Program</span>
                      <strong>{item.programTitle || "Program name pending"} · {item.activities}</strong>
                    </div>
                    <div>
                      <span>Location</span>
                      <strong>
                        {item.location} · {item.municipality}, {item.province}{" "}
                        {item.postalCode}
                      </strong>
                    </div>
                    <div>
                      <span>Website</span>
                      {item.website ? (
                        <a href={item.website} target="_blank" rel="noreferrer">
                          {item.website} ↗
                        </a>
                      ) : (
                        <strong>Not provided</strong>
                      )}
                    </div>
                    {item.notes && (
                      <div className="notes">
                        <span>Review notes</span>
                        <p>{item.notes}</p>
                      </div>
                    )}
                  </div>
                )}
                <div className="reviewActions">
                  <span>
                    Approval publishes this organizer in the public directory
                    immediately.
                  </span>
                  <div>
                    <button
                      className="rejectButton"
                      disabled={busy === item.id}
                      onClick={() => save(item, "rejected")}
                    >
                      Reject
                    </button>
                    <button
                      className="pendingButton"
                      disabled={busy === item.id}
                      onClick={() => save(item, "pending")}
                    >
                      Return to pending
                    </button>
                    <button
                      className="approveButton"
                      disabled={busy === item.id}
                      onClick={() => approveAndPublish(item)}
                    >
                      {busy === item.id ? "Working…" : "Approve & Publish"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="listingManagerTitle">
          <div>
            <span className="kicker">PUBLIC DIRECTORY</span>
            <h1>Published listings</h1>
            <p>Edit or remove any listing currently visible on LocalPlay.</p>
          </div>
          <div className="reviewTotal">
            <strong>{listings.length}</strong>
            <span>Live listings</span>
          </div>
        </div>
        <div className="reviewList">
          {listings.map((listing) => (
            <article className="reviewCard" key={listing.id}>
              <div className="reviewHeader">
                <div>
                  <span className="listingEmoji">{listing.icon}</span>
                  <h2>{listing.name}</h2>
                  <small>Visible in the public directory</small>
                </div>
                <button
                  className="editButton"
                  onClick={() => {
                    if (editingListing === listing.id) {
                      if (listingBackup) setListings((current) => current.map((entry) => entry.id === listing.id ? listingBackup : entry));
                      setEditingListing(null); setListingBackup(null);
                    } else { setListingBackup({ ...listing }); setEditingListing(listing.id); }
                  }}
                >
                  {editingListing === listing.id ? "Cancel changes" : "Edit"}
                </button>
              </div>
              {editingListing === listing.id ? (
                <div className="editGrid">
                  <label>
                    Icon
                    <input
                      value={listing.icon}
                      onChange={(e) =>
                        updateListing(listing.id, "icon", e.target.value)
                      }
                    />
                  </label>
                  <label>
                    Organization
                    <input
                      value={listing.name}
                      onChange={(e) =>
                        updateListing(listing.id, "name", e.target.value)
                      }
                    />
                  </label>
                  <label>
                    Activities
                    <textarea
                      value={listing.activity}
                      onChange={(e) =>
                        updateListing(listing.id, "activity", e.target.value)
                      }
                    />
                  </label>
                  <label>
                    Street address
                    <textarea
                      value={listing.address}
                      onChange={(e) =>
                        updateListing(listing.id, "address", e.target.value)
                      }
                    />
                  </label>
                  <label>
                    Province
                    <input
                      value={listing.province ?? ""}
                      onChange={(e) =>
                        updateListing(listing.id, "province", e.target.value)
                      }
                    />
                  </label>
                  <label>
                    City or municipality
                    <input
                      value={listing.municipality ?? ""}
                      onChange={(e) =>
                        updateListing(
                          listing.id,
                          "municipality",
                          e.target.value,
                        )
                      }
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      value={listing.phone ?? ""}
                      onChange={(e) =>
                        updateListing(listing.id, "phone", e.target.value)
                      }
                    />
                  </label>
                  <label className="wide">
                    Website
                    <input
                      value={listing.website || "https://www."}
                      onChange={(e) =>
                        updateListing(listing.id, "website", e.target.value)
                      }
                    />
                  </label>
                  <button
                    className="saveButton"
                    onClick={() => saveListing(listing)}
                  >
                    Save public listing
                  </button>
                </div>
              ) : (
                <div className="reviewDetails">
                  <div>
                    <span>Activities</span>
                    <strong>{listing.activity}</strong>
                  </div>
                  <div>
                    <span>Location</span>
                    <strong>
                      {listing.address} · {listing.municipality},{" "}
                      {listing.province}
                    </strong>
                  </div>
                  <div>
                    <span>Phone</span>
                    <strong>{listing.phone || "Not provided"}</strong>
                  </div>
                  <div>
                    <span>Website</span>
                    {listing.website ? (
                      <a
                        href={listing.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {listing.website} ↗
                      </a>
                    ) : (
                      <strong>Not provided</strong>
                    )}
                  </div>
                </div>
              )}
              <div className="reviewActions">
                <span>Changes appear on the homepage after saving.</span>
                <div>
                  <button
                    className="rejectButton"
                    onClick={() => removeListing(listing)}
                  >
                    Remove listing
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
