import SiteHeader from "../../../components/SiteHeader";
import WatchlistEmailAction from "../../../components/WatchlistEmailAction";
import { readSubscribers, savedProgram, validUnsubscribeToken } from "../../../lib/watchlistStore";

const one = (value?: string | string[]) => typeof value === "string" ? value : "";

async function saved(id: string, token: string, program: string) {
  try { if (!id || !validUnsubscribeToken(id, token)) return { valid: false }; } catch { return { valid: false }; }
  const subscriber = (await readSubscribers()).find((item) => item.id === id);
  return { valid: true, subscribed: Boolean(subscriber), title: subscriber && program ? savedProgram(subscriber, program)?.title : undefined };
}

export default async function StopPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const id = one(query.id), token = one(query.token), program = one(query.program), weekly = one(query.weekly) === "1";
  const { valid, subscribed, title } = await saved(id, token, program);
  const path = (more: Record<string, string> = {}) => `/api/watchlist/unsubscribe?${new URLSearchParams({ id, token, ...more })}`;
  const info = (heading: string, message: string) => <WatchlistEmailAction kicker="YOUR WATCHLIST" title={heading} message={message} />;
  return <main className="watchlistPage">
    <SiteHeader />
    <div className="shell">{
      !valid ? info("This link is not complete", "Open it again from your email, or contact us and we’ll stop the emails for you.")
        : !subscribed ? info("Your emails are already off", "You won’t get any more watchlist emails from LocalPlay.")
          : program && !title ? info("Already removed", "This program is no longer on your list, so you won’t get updates about it.")
            : program ? <WatchlistEmailAction kicker="YOUR WATCHLIST" title="Remove this program?" message={`You’ll stop getting updates about ${title}. Updates for your other programs continue.`} button="Remove this program" path={path({ program })} done={`Removed. You won’t get updates about ${title}. Updates for your other programs continue.`} removed={program} />
              : weekly ? <WatchlistEmailAction kicker="YOUR WATCHLIST" title="Stop weekly summaries?" message="You’ll still get an email when something changes for a saved program." button="Stop weekly summaries" path={path({ weekly: "1" })} done="Weekly summaries are off. You’ll still get an email when something changes." />
                : <WatchlistEmailAction kicker="YOUR WATCHLIST" title="Stop all watchlist emails?" message="This stops updates for every saved program. To stop just one, use its Remove button in the email instead." button="Unsubscribe from all" path={path()} done="All watchlist emails are off." />
    }</div>
  </main>;
}
