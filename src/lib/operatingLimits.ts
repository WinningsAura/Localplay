export const operatingLimits = {
  analyticsWrites: process.env.LOCALPLAY_ANALYTICS_WRITES_ENABLED === "1",
  durableEnrichmentWrites: process.env.LOCALPLAY_DURABLE_ENRICHMENT_WRITES_ENABLED === "1",
  enrichment: process.env.LOCALPLAY_ENRICHMENT_ENABLED === "1",
  paidDiscovery: process.env.LOCALPLAY_PAID_DISCOVERY_ENABLED === "1",
  publicDiscovery: process.env.LOCALPLAY_PUBLIC_DISCOVERY_ENABLED === "1",
};

export function enrichmentAllowed(internal: boolean) {
  if (!operatingLimits.enrichment || !operatingLimits.durableEnrichmentWrites) return false;
  return internal || operatingLimits.publicDiscovery;
}
