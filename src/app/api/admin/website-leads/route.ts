import { NextResponse } from "next/server";
import { email, phone, requireAdmin, requireSameOrigin, text } from "../../../../lib/security";
import { readWebsiteLeads, updateWebsiteLead, type WebsiteLeadStatus } from "../../../../lib/websiteLeadStore";

const statuses = new Set<WebsiteLeadStatus>(["new", "contacted", "interested", "not_interested", "website_found"]);

export async function GET(request: Request) {
  const denied = await requireAdmin(request); if (denied) return denied;
  const leads = await readWebsiteLeads();
  return NextResponse.json({ leads, generatedAt: new Date().toISOString() });
}

export async function PATCH(request: Request) {
  const denied = (await requireAdmin(request)) || requireSameOrigin(request); if (denied) return denied;
  try {
    const body = await request.json();
    const id = text(body.id, 200, true);
    const status = text(body.status, 40, true) as WebsiteLeadStatus;
    if (!statuses.has(status)) throw new Error("Invalid lead status.");
    // A page that was open before these fields existed does not send them.
    const contact = {
      ...(typeof body.phone === "string" ? { phone: phone(body.phone) } : {}),
      ...(typeof body.email === "string" ? { email: body.email.trim() ? email(body.email) : "" } : {}),
    };
    const lead = await updateWebsiteLead(id, { status, notes: text(body.notes, 2_000), ...contact });
    return lead ? NextResponse.json({ lead }) : NextResponse.json({ error: "Lead not found." }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update lead." }, { status: 400 });
  }
}
