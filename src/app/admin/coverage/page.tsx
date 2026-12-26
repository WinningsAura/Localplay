"use client";

import { useEffect, useMemo, useState } from "react";
import AdminNavigation from "../../../components/AdminNavigation";

type LocationQuality = {
  province: string;
  region: string;
  municipality: string;
  programCount: number;
  organizationCount: number;
  awaitingProgramEnrichmentCount: number;
  awaitingProgramEnrichmentOrganizations: string[];
  coverageScore: number;
  qualityScore: number;
  exactAge: number;
  specificSchedule: number;
  publishedPrice: number;
  verifiedDetails: number;
  availability: number;
  officialSource: number;
  reviewCount: number;
};
type Response = {
  locations: LocationQuality[];
  summary: {
    provinces: number;
    regions: number;
    municipalities: number;
    programs: number;
    organizations: number;
    verifiedDetails: number;
    unresolvedLocations: number;
  };
  generatedAt: string;
};

export default function AdminCoverage() {
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [province, setProvince] = useState("");
  const [region, setRegion] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [sort, setSort] = useState("quality");
  useEffect(() => {
    fetch("/api/admin/coverage-quality", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok)
          throw new Error("Unable to load coverage and quality data.");
        return response.json();
      })
      .then(setData)
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "Unable to load coverage and quality data.",
        ),
      );
  }, []);
  const provinces = useMemo(
    () =>
      [...new Set((data?.locations || []).map((item) => item.province))].sort(),
    [data],
  );
  const regions = useMemo(
    () =>
      [
        ...new Set(
          (data?.locations || [])
            .filter((item) => !province || item.province === province)
            .map((item) => item.region),
        ),
      ].sort(),
    [data, province],
  );
  const municipalities = useMemo(
    () =>
      [
        ...new Set(
          (data?.locations || [])
            .filter(
              (item) =>
                (!province || item.province === province) &&
                (!region || item.region === region),
            )
            .map((item) => item.municipality),
        ),
      ].sort(),
    [data, province, region],
  );
  const rows = useMemo(
    () =>
      (data?.locations || [])
        .filter(
          (item) =>
            (!province || item.province === province) &&
            (!region || item.region === region) &&
            (!municipality || item.municipality === municipality) &&
            (!search.trim() ||
              `${item.municipality} ${item.region} ${item.province}`
                .toLocaleLowerCase("en-CA")
                .includes(search.trim().toLocaleLowerCase("en-CA"))),
        )
        .sort((left, right) =>
          sort === "coverage"
            ? right.coverageScore - left.coverageScore
            : sort === "programs"
              ? right.programCount - left.programCount
              : sort === "needs-review"
                ? right.reviewCount - left.reviewCount
                : right.qualityScore - left.qualityScore,
        ),
    [data, province, region, municipality, search, sort],
  );
  const clear = () => {
    setSearch("");
    setProvince("");
    setRegion("");
    setMunicipality("");
  };
  return (
    <main className="adminPage">
      <AdminNavigation active="/admin/coverage" />
      <section className="adminContent">
        <div className="adminTitle">
          <div>
            <span className="kicker">CANADA COVERAGE</span>
            <h1>Coverage &amp; program quality</h1>
            <p>
              Find strong municipalities, expose geographic gaps and target
              records that need better age, schedule, price or source
              information.
            </p>
          </div>
          {data && (
            <div className="reviewTotal">
              <strong>{data.summary.verifiedDetails}%</strong>
              <span>Verified detail rate</span>
            </div>
          )}
        </div>
        {error ? (
          <div className="adminEmpty">{error}</div>
        ) : !data ? (
          <div className="adminEmpty">Loading coverage and quality…</div>
        ) : (
          <>
            <div className="watchMetricGrid coverageMetricGrid">
              <div>
                <strong>{data.summary.provinces}</strong>
                <span>Provinces covered</span>
              </div>
              <div>
                <strong>{data.summary.regions}</strong>
                <span>Regions/counties</span>
              </div>
              <div>
                <strong>{data.summary.municipalities}</strong>
                <span>Municipalities</span>
              </div>
              <div>
                <strong>{data.summary.programs}</strong>
                <span>Programs measured</span>
              </div>
              <div>
                <strong>{data.summary.organizations}</strong>
                <span>Organizations</span>
              </div>
              <div>
                <strong>{data.summary.unresolvedLocations}</strong>
                <span>Locations to classify</span>
              </div>
            </div>
            <section className="analyticsPanel pendingVerificationPanel">
              <div className="analyticsPanelHead">
                <div>
                  <span className="kicker">FILTER AND TARGET</span>
                  <h2>Location quality directory</h2>
                </div>
                <small>
                  {rows.length} of {data.locations.length} locations
                </small>
              </div>
              <div className="coverageFilters">
                <label>
                  <span>Search location</span>
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Municipality, region or province"
                  />
                </label>
                <label>
                  <span>Province</span>
                  <select
                    value={province}
                    onChange={(event) => {
                      setProvince(event.target.value);
                      setRegion("");
                      setMunicipality("");
                    }}
                  >
                    <option value="">All provinces</option>
                    {provinces.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>District / region / county</span>
                  <select
                    value={region}
                    onChange={(event) => {
                      setRegion(event.target.value);
                      setMunicipality("");
                    }}
                  >
                    <option value="">All regions</option>
                    {regions.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Municipality</span>
                  <select
                    value={municipality}
                    onChange={(event) => setMunicipality(event.target.value)}
                  >
                    <option value="">All municipalities</option>
                    {municipalities.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Sort by</span>
                  <select
                    value={sort}
                    onChange={(event) => setSort(event.target.value)}
                  >
                    <option value="quality">Best quality</option>
                    <option value="coverage">Best coverage</option>
                    <option value="programs">Most programs</option>
                    <option value="needs-review">Most review required</option>
                  </select>
                </label>
                {(search || province || region || municipality) && (
                  <button type="button" onClick={clear}>
                    Clear filters
                  </button>
                )}
              </div>
              <div className="demandTableWrap">
                <table className="demandTable coverageTable">
                  <thead>
                    <tr>
                      <th>Location</th>
                      <th>Coverage</th>
                      <th>Awaiting programs</th>
                      <th>Quality</th>
                      <th>Age</th>
                      <th>Schedule</th>
                      <th>Price</th>
                      <th>Fully detailed programs</th>
                      <th>Availability</th>
                      <th title="Percentage of programs linked to an official organization or municipal source">Official source</th>
                      <th>Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item) => (
                      <tr
                        key={`${item.province}|${item.region}|${item.municipality}`}
                      >
                        <td>
                          <strong>{item.municipality}</strong>
                          <small>
                            {item.region}
                            <br />
                            {item.province}
                          </small>
                        </td>
                        <td>
                          <strong>{item.coverageScore}/100</strong>
                          <small>
                            {item.programCount} programs
                            <br />
                            {item.organizationCount} program-backed
                            organizations
                          </small>
                        </td>
                        <td>
                          <strong>{item.awaitingProgramEnrichmentCount}</strong>
                          <small
                            title={item.awaitingProgramEnrichmentOrganizations.join(
                              ", ",
                            )}
                          >
                            Directory listings without programs
                          </small>
                        </td>
                        <td>
                          <strong
                            className={`qualityScore quality${Math.floor(item.qualityScore / 20)}`}
                          >
                            {item.qualityScore}
                          </strong>
                        </td>
                        <td>{item.exactAge}%</td>
                        <td>{item.specificSchedule}%</td>
                        <td>{item.publishedPrice}%</td>
                        <td>
                          <strong>{item.verifiedDetails}%</strong>
                        </td>
                        <td>{item.availability}%</td>
                        <td title="Programs backed by an official organization or municipal source">{item.officialSource}%</td>
                        <td>{item.reviewCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!rows.length && (
                <div className="analyticsEmpty">
                  No locations match these filters.
                </div>
              )}
            </section>
            <p className="analyticsUpdated">
              Coverage score targets 30 programs and 12 organizations per
              municipality. Quality is calculated from completeness, source
              confidence, freshness and registration actionability. Updated{" "}
              {new Date(data.generatedAt).toLocaleString("en-CA")}.
            </p>
          </>
        )}
      </section>
    </main>
  );
}
