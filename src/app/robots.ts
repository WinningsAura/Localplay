import type { MetadataRoute } from "next";
import { siteUrl } from "../lib/site";

// Private pages use noindex instead of a disallow rule: a blocked page can still be
// listed, because search engines never get to read its noindex tag.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${siteUrl}/sitemap.xml` };
}
