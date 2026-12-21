import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { enrichActiveNetPrograms } from "./active-net-details.mjs";

const root = path.resolve(import.meta.dirname, "..");
const file = path.join(root, "data", "bwg-active-programs.json");
const programs = JSON.parse(await readFile(file, "utf8"));
const enriched = await enrichActiveNetPrograms(programs);
const temporary = `${file}.tmp`;
await writeFile(temporary, `${JSON.stringify(enriched, null, 2)}\n`, "utf8");
await rename(temporary, file);
console.log(JSON.stringify({ programs: enriched.length, priced: enriched.filter((item) => /\$\s*\d|\bfree\b/i.test(item.price || "")).length, exactAge: enriched.filter((item) => !/see program|all ages|multiple levels/i.test(item.age || "") && /\d|grade|adult|preschool|toddler|youth|child|teen/i.test(`${item.age || ""} ${item.title || ""}`)).length, availability: enriched.filter((item) => !/check availability/i.test(item.availability || "")).length }));
