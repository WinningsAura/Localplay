import { readDocument, updateDocument } from "./durableStore";

export type ContactMessage = { id: string; receivedAt: string; topic: string; name: string; email: string; message: string; status: "new" | "done" };

const key = "contact-messages";
const empty = async (): Promise<ContactMessage[]> => [];
/** Stops a flood of messages from filling the database. Older messages are never dropped to make room. */
const maximumMessages = 2000;

export const readContactMessages = () => readDocument(key, empty);

export const addContactMessage = (message: ContactMessage) => updateDocument(key, empty, (items) => {
  if (items.length >= maximumMessages) throw new Error("The contact inbox is full.");
  return [message, ...items];
});

export async function setContactMessageStatus(id: string, status: ContactMessage["status"]) {
  let found = false;
  await updateDocument(key, empty, (items) => items.map((item) => {
    if (item.id !== id) return item;
    found = true;
    return { ...item, status };
  }));
  return found;
}

export async function deleteContactMessage(id: string) {
  let found = false;
  await updateDocument(key, empty, (items) => {
    const kept = items.filter((item) => item.id !== id);
    found = kept.length < items.length;
    return kept;
  });
  return found;
}
