import WatchlistManager from "../../components/WatchlistManager";
import SiteHeader from "../../components/SiteHeader";

export default function WatchlistPage() {
  return (
    <main className="watchlistPage">
      <SiteHeader />
      <div className="shell"><WatchlistManager /></div>
    </main>
  );
}
