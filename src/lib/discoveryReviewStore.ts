import { readDocument, updateDocument } from "./durableStore";
import type { DiscoveryReviewCandidate } from "./discoveryQualityGate";

const key = "discovery-review-queue";
const empty = async (): Promise<DiscoveryReviewCandidate[]> => [];

export const readDiscoveryReviewQueue = () => readDocument(key, empty);

export async function addDiscoveryReviewCandidates(candidates: DiscoveryReviewCandidate[]) {
  if (!candidates.length) return;
  if (process.env.LOCALPLAY_STORE_DISCOVERY_REVIEW_QUEUE !== "1") return;
  await updateDocument<DiscoveryReviewCandidate[]>(key, empty, (current) => {
    const id = (item: DiscoveryReviewCandidate) => `${item.url}|${item.title.toLowerCase()}|${item.location.toLowerCase()}`;
    const byIdentity = new Map(current.map((item) => [id(item), item]));
    for (const candidate of candidates) byIdentity.set(id(candidate), candidate);
    return [...byIdentity.values()].sort((a, b) => b.observedAt.localeCompare(a.observedAt)).slice(0, 2_000);
  });
}
