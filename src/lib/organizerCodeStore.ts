import { readDocument, updateDocument } from "./durableStore";

export type OrganizerLoginCode = { hash: string; expires: number; attempts: number };
type Codes = Record<string, OrganizerLoginCode>;
const key = "organizer-login-codes";
const empty = async (): Promise<Codes> => ({});

export const readOrganizerCodes = () => readDocument(key, empty);
export const updateOrganizerCodes = (update: (codes: Codes) => Codes | Promise<Codes>) => updateDocument(key, empty, update);
