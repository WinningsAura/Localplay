import AdvertisementManager from "../../../components/AdvertisementManager";
import AdminNavigation from "../../../components/AdminNavigation";
export default function AdvertisingPage() {
  return (
    <main className="adminPage">
      <AdminNavigation active="/admin/advertising" />
      <section className="adminContent">
        <div className="adminPageHeading">
          <span className="kicker">REVIEW QUEUE</span>
          <h1>Advertising</h1>
          <p>Review, manage, and verify community campaign placements.</p>
        </div>
        <AdvertisementManager />
      </section>
    </main>
  );
}
