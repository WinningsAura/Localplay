import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Program } from "../components/ProgramComparison";
import { readDocument, updateDocument } from "./durableStore";
import type { ExtractionEvidence } from "./playwrightExtractor";

export type StoredProgram = Program & { discoveryId: string; source: string; region?: string; community?: string; evidence?: ExtractionEvidence[] };
const file = path.join(process.cwd(), "data", "discovered-programs.json");
export async function readBundledDiscoveredPrograms(): Promise<StoredProgram[]> { try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; } }
export const readDiscoveredPrograms = () => readDocument("discovered-programs", readBundledDiscoveredPrograms);
export const updateDiscoveredPrograms = (update: (items: StoredProgram[]) => StoredProgram[] | Promise<StoredProgram[]>) => updateDocument("discovered-programs", readBundledDiscoveredPrograms, update);
