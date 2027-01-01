import SiteHeader from "../../../components/SiteHeader";
import WatchlistEmailAction from "../../../components/WatchlistEmailAction";

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <main className="watchlistPage">
    <SiteHeader />
    <div className="shell"><WatchlistEmailAction
      kicker="YOUR WATCHLIST" title="Turn on updates"
      message="Tap the button to get emails about the programs you saved. Anything you saved before with this email stays on your list."
      button="Confirm my watchlist" path="/api/watchlist/verify" body={{ token: typeof token === "string" ? token : "" }} next="/watchlist?verified=1" done=""
    /></div>
  </main>;
}
