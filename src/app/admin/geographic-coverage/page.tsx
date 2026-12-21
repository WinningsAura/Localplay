"use client";

import { useEffect, useMemo, useState } from "react";
import { censusSubdivisionReference } from "../../../lib/canadaCoverageReference";
import AdminNavigation from "../../../components/AdminNavigation";

type Location = {
  province: string;
  region: string;
  municipality: string;
  programCount: number;
  organizationCount: number;
};
type MunicipalityReference = {
  province: string;
  region: string;
  municipality: string;
};
type Community = {
  province: string;
  region: string;
  municipality: string;
  community: string;
  programCount: number;
  organizationCount: number;
  covered: boolean;
};
type Response = {
  locations: Location[];
  municipalityReference: MunicipalityReference[];
  communities: Community[];
  generatedAt: string;
};
const percentage = (covered: number, total: number) =>
  total ? Number(((covered * 100) / total).toFixed(1)) : 0;

export default function GeographicCoverage() {
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState("");
  const [province, setProvince] = useState("");
  const [region, setRegion] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetch("/api/admin/coverage-quality", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok)
          throw new Error("Unable to load geographic coverage.");
        return response.json();
      })
      .then(setData)
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "Unable to load geographic coverage.",
        ),
      );
  }, []);

  const query = search.trim().toLocaleLowerCase("en-CA");
  const validLocations = useMemo(
    () =>
      (data?.locations || []).filter(
        (item) =>
          censusSubdivisionReference.provinces[item.province] &&
          item.municipality !== "Needs location review",
      ),
    [data],
  );
  const selectedLocations = useMemo(
    () =>
      validLocations.filter((item) => !province || item.province === province),
    [validLocations, province],
  );
  const selectedTotal = province
    ? censusSubdivisionReference.provinces[province]
    : censusSubdivisionReference.total;
  const selectedCovered = new Set(
    selectedLocations.map((item) =>
      `${item.province}|${item.municipality}`.toLocaleLowerCase("en-CA"),
    ),
  ).size;

  const provinceRows = useMemo(
    () =>
      Object.entries(censusSubdivisionReference.provinces)
        .map(([name, total]) => {
          const locations = validLocations.filter(
            (item) => item.province === name,
          );
          return {
            name,
            total,
            covered: new Set(
              locations.map((item) =>
                item.municipality.toLocaleLowerCase("en-CA"),
              ),
            ).size,
            programs: locations.reduce(
              (sum, item) => sum + item.programCount,
              0,
            ),
            organizations: locations.reduce(
              (sum, item) => sum + item.organizationCount,
              0,
            ),
          };
        })
        .filter(
          (item) =>
            !query ||
            item.name.toLocaleLowerCase("en-CA").includes(query) ||
            validLocations.some(
              (location) =>
                location.province === item.name &&
                `${location.region} ${location.municipality}`
                  .toLocaleLowerCase("en-CA")
                  .includes(query),
            ) ||
            (data?.municipalityReference || []).some(
              (location) =>
                location.province === item.name &&
                `${location.region} ${location.municipality}`
                  .toLocaleLowerCase("en-CA")
                  .includes(query),
            ) ||
            (data?.communities || []).some(
              (community) =>
                community.province === item.name &&
                `${community.region} ${community.municipality} ${community.community}`
                  .toLocaleLowerCase("en-CA")
                  .includes(query),
            ),
        )
        .sort(
          (left, right) =>
            percentage(right.covered, right.total) -
            percentage(left.covered, left.total),
        ),
    [validLocations, data, query],
  );

  const regionRows = useMemo(() => {
    if (!province) return [];
    const references = censusSubdivisionReference.regions[province] || {};
    const provinceReferences = (data?.municipalityReference || []).filter(
      (item) => item.province === province,
    );
    const names = new Set([
      ...Object.keys(references),
      ...provinceReferences.map((item) => item.region),
      ...selectedLocations.map((item) => item.region),
    ]);
    return [...names]
      .map((name) => {
        const locations = selectedLocations.filter(
          (item) => item.region === name,
        );
        const regionCommunityEntries = (data?.communities || []).filter(
          (item) => item.province === province && item.region === name,
        );
        const communityMunicipalities = [
          ...new Set(regionCommunityEntries.map((item) => item.municipality)),
        ];
        const singleMunicipality =
          locations.length === 1
            ? locations[0].municipality
            : communityMunicipalities.length === 1
              ? communityMunicipalities[0]
              : "";
        const communityEntries = singleMunicipality
          ? regionCommunityEntries.filter(
              (item) => item.municipality === singleMunicipality,
            )
          : [];
        const communityLevel =
          communityEntries.length > 0 && name.startsWith("City of ");
        const referenceTotal = provinceReferences.filter(
          (item) => item.region === name,
        ).length;
        return {
          name,
          covered: communityLevel
            ? communityEntries.filter((item) => item.covered).length
            : new Set(
                locations.map((item) =>
                  item.municipality.toLocaleLowerCase("en-CA"),
                ),
              ).size,
          total: communityLevel
            ? communityEntries.length
            : referenceTotal || references[name] || 0,
          unit: communityLevel ? "communities" : "municipalities",
          programs: locations.reduce((sum, item) => sum + item.programCount, 0),
          organizations: locations.reduce(
            (sum, item) => sum + item.organizationCount,
            0,
          ),
        };
      })
      .filter(
        (item) =>
          !query ||
          item.name.toLocaleLowerCase("en-CA").includes(query) ||
          selectedLocations.some(
            (location) =>
              location.region === item.name &&
              location.municipality.toLocaleLowerCase("en-CA").includes(query),
          ) ||
          (data?.communities || []).some(
            (community) =>
              community.province === province &&
              community.region === item.name &&
              `${community.municipality} ${community.community}`
                .toLocaleLowerCase("en-CA")
                .includes(query),
          ),
      )
      .sort(
        (left, right) =>
          (right.total ? percentage(right.covered, right.total) : -1) -
          (left.total ? percentage(left.covered, left.total) : -1),
      );
  }, [province, selectedLocations, data, query]);

  const municipalityRows = useMemo(() => {
    const locations = selectedLocations.filter(
      (item) => item.region === region,
    );
    const communityEntries = (data?.communities || []).filter(
      (item) => item.province === province && item.region === region,
    );
    const referenceNames = (data?.municipalityReference || [])
      .filter((item) => item.province === province && item.region === region)
      .map((item) => item.municipality);
    const names = new Set([
      ...referenceNames,
      ...locations.map((item) => item.municipality),
      ...communityEntries.map((item) => item.municipality),
    ]);
    return [...names]
      .map((name) => {
        const location = locations.find((item) => item.municipality === name);
        const communities = communityEntries.filter(
          (community) => community.municipality === name,
        );
        return {
          province,
          region,
          municipality: name,
          programCount: location?.programCount || 0,
          organizationCount: location?.organizationCount || 0,
          communities: communities.length,
          communitiesCovered: communities.filter(
            (community) => community.covered,
          ).length,
        };
      })
      .filter(
        (item) =>
          !query ||
          `${item.municipality} ${item.region}`
            .toLocaleLowerCase("en-CA")
            .includes(query) ||
          communityEntries.some(
            (community) =>
              community.municipality === item.municipality &&
              community.community.toLocaleLowerCase("en-CA").includes(query),
          ),
      )
      .sort((left, right) =>
        left.municipality.localeCompare(right.municipality, "en-CA"),
      );
  }, [selectedLocations, province, region, data, query]);

  const communityRows = useMemo(
    () =>
      (data?.communities || [])
        .filter(
          (item) =>
            item.municipality === municipality &&
            (!query ||
              item.community.toLocaleLowerCase("en-CA").includes(query)),
        )
        .sort((left, right) =>
          left.community.localeCompare(right.community, "en-CA"),
        ),
    [data, municipality, query],
  );

  const clear = () => {
    setSearch("");
    setProvince("");
    setRegion("");
    setMunicipality("");
  };

  return (
    <main className="adminPage">
      <AdminNavigation active="/admin/geographic-coverage" />
      <section className="adminContent">
        <div className="adminTitle">
          <div>
            <span className="kicker">CANADA GEOGRAPHIC COVERAGE</span>
            <h1>Municipal coverage</h1>
            <p>
              Measures LocalPlay municipalities with organizations or programs
              against real Canadian census subdivisions.
            </p>
          </div>
          <div className="reviewTotal">
            <strong>{percentage(selectedCovered, selectedTotal)}%</strong>
            <span>{province || "Canada"} covered</span>
          </div>
        </div>
        {error ? (
          <div className="adminEmpty">{error}</div>
        ) : !data ? (
          <div className="adminEmpty">Loading geographic coverage…</div>
        ) : (
          <>
            <div className="coverageFilters geographicCoverageFilters">
              <label>
                <span>Search</span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Province, municipality, region or community"
                />
              </label>
              <label>
                <span>Province or territory</span>
                <select
                  value={province}
                  onChange={(event) => {
                    setProvince(event.target.value);
                    setRegion("");
                    setMunicipality("");
                  }}
                >
                  <option value="">Canada</option>
                  {Object.keys(censusSubdivisionReference.provinces).map(
                    (name) => (
                      <option key={name}>{name}</option>
                    ),
                  )}
                </select>
              </label>
              {province && (
                <label>
                  <span>Region / district / county</span>
                  <select
                    value={region}
                    onChange={(event) => {
                      setRegion(event.target.value);
                      setMunicipality("");
                    }}
                  >
                    <option value="">All regions</option>
                    {regionRows.map((item) => (
                      <option key={item.name}>{item.name}</option>
                    ))}
                  </select>
                </label>
              )}
              {region && municipalityRows.length > 0 && (
                <label>
                  <span>Municipality</span>
                  <select
                    value={municipality}
                    onChange={(event) => setMunicipality(event.target.value)}
                  >
                    <option value="">All municipalities</option>
                    {municipalityRows.map((item) => (
                      <option key={item.municipality}>
                        {item.municipality}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(search || province || region || municipality) && (
                <button type="button" onClick={clear}>
                  Clear filters
                </button>
              )}
            </div>
            <div className="watchMetricGrid coverageMetricGrid">
              <div>
                <strong>{selectedCovered}</strong>
                <span>Locations covered</span>
              </div>
              <div>
                <strong>{selectedTotal}</strong>
                <span>Real census subdivisions</span>
              </div>
              <div>
                <strong>{Math.max(0, selectedTotal - selectedCovered)}</strong>
                <span>Locations not yet covered</span>
              </div>
              <div>
                <strong>
                  {selectedLocations.reduce(
                    (sum, item) => sum + item.organizationCount,
                    0,
                  )}
                </strong>
                <span>Organization records</span>
              </div>
              <div>
                <strong>
                  {selectedLocations.reduce(
                    (sum, item) => sum + item.programCount,
                    0,
                  )}
                </strong>
                <span>Program records</span>
              </div>
            </div>
            {!province ? (
              <section className="analyticsPanel pendingVerificationPanel">
                <div className="analyticsPanelHead">
                  <div>
                    <span className="kicker">PROVINCE / TERRITORY</span>
                    <h2>Coverage across Canada</h2>
                  </div>
                  <small>{provinceRows.length} provinces and territories</small>
                </div>
                <div className="demandTableWrap">
                  <table className="demandTable coverageTable">
                    <thead>
                      <tr>
                        <th>Province / territory</th>
                        <th>Covered locations</th>
                        <th>Real locations</th>
                        <th>Coverage</th>
                        <th>Organizations</th>
                        <th>Programs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {provinceRows.map((item) => (
                        <tr key={item.name}>
                          <td>
                            <button
                              className="coverageDrilldown"
                              onClick={() => {
                                setProvince(item.name);
                                setRegion("");
                                setMunicipality("");
                              }}
                            >
                              <strong>{item.name}</strong>
                            </button>
                          </td>
                          <td>{item.covered}</td>
                          <td>{item.total}</td>
                          <td>
                            <strong>
                              {percentage(item.covered, item.total)}%
                            </strong>
                          </td>
                          <td>{item.organizations}</td>
                          <td>{item.programs}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : !region ? (
              <section className="analyticsPanel pendingVerificationPanel">
                <div className="analyticsPanelHead">
                  <div>
                    <span className="kicker">REGION / DISTRICT / COUNTY</span>
                    <h2>{province}</h2>
                  </div>
                  <small>{regionRows.length} regions shown</small>
                </div>
                <div className="demandTableWrap">
                  <table className="demandTable coverageTable">
                    <thead>
                      <tr>
                        <th>Region / district / county</th>
                        <th>Covered locations</th>
                        <th>Real locations</th>
                        <th>Coverage</th>
                        <th>Organizations</th>
                        <th>Programs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {regionRows.map((item) => (
                        <tr key={item.name}>
                          <td>
                            <button
                              className="coverageDrilldown"
                              onClick={() => {
                                setRegion(item.name);
                                setMunicipality("");
                              }}
                            >
                              <strong>{item.name}</strong>
                              <small>{item.unit}</small>
                            </button>
                          </td>
                          <td>{item.covered}</td>
                          <td>{item.total || "Reference needed"}</td>
                          <td>
                            <strong>
                              {item.total
                                ? `${percentage(item.covered, item.total)}%`
                                : "—"}
                            </strong>
                          </td>
                          <td>{item.organizations}</td>
                          <td>{item.programs}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : !municipality ? (
              <section className="analyticsPanel pendingVerificationPanel">
                <div className="analyticsPanelHead">
                  <div>
                    <span className="kicker">MUNICIPALITIES</span>
                    <h2>{region}</h2>
                  </div>
                  <small>{municipalityRows.length} locations shown</small>
                </div>
                <div className="demandTableWrap">
                  <table className="demandTable coverageTable">
                    <thead>
                      <tr>
                        <th>Municipality</th>
                        <th>Community coverage</th>
                        <th>Communities covered</th>
                        <th>Organizations</th>
                        <th>Programs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {municipalityRows.map((item) => (
                        <tr key={`${item.province}|${item.municipality}`}>
                          <td>
                            {item.communities ? (
                              <button
                                className="coverageDrilldown"
                                onClick={() =>
                                  setMunicipality(item.municipality)
                                }
                              >
                                <strong>{item.municipality}</strong>
                                <small>View communities</small>
                              </button>
                            ) : (
                              <strong>{item.municipality}</strong>
                            )}
                          </td>
                          <td>
                            <strong>
                              {item.communities
                                ? `${percentage(item.communitiesCovered, item.communities)}%`
                                : "—"}
                            </strong>
                            <small>
                              {item.communities
                                ? "Based on community records"
                                : "Community reference required"}
                            </small>
                          </td>
                          <td>
                            {item.communities
                              ? `${item.communitiesCovered} of ${item.communities}`
                              : "Reference needed"}
                          </td>
                          <td>{item.organizationCount}</td>
                          <td>{item.programCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!municipalityRows.length && (
                  <div className="analyticsEmpty">
                    No covered municipalities match this search.
                  </div>
                )}
              </section>
            ) : (
              <section className="analyticsPanel pendingVerificationPanel">
                <div className="analyticsPanelHead">
                  <div>
                    <span className="kicker">COMMUNITIES</span>
                    <h2>{municipality}</h2>
                  </div>
                  <small>
                    {communityRows.filter((item) => item.covered).length} of{" "}
                    {communityRows.length} communities covered
                  </small>
                </div>
                <div className="demandTableWrap">
                  <table className="demandTable coverageTable">
                    <thead>
                      <tr>
                        <th>Community</th>
                        <th>Geographic coverage</th>
                        <th>Organizations</th>
                        <th>Programs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {communityRows.map((item) => (
                        <tr key={item.community}>
                          <td>
                            <strong>{item.community}</strong>
                          </td>
                          <td>
                            <strong>{item.covered ? "100%" : "0%"}</strong>
                            <small>
                              {item.covered
                                ? "Covered in LocalPlay"
                                : "Not yet covered"}
                            </small>
                          </td>
                          <td>{item.organizationCount}</td>
                          <td>{item.programCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!communityRows.length && (
                  <div className="analyticsEmpty">
                    No communities match this search.
                  </div>
                )}
              </section>
            )}
            <p className="analyticsUpdated">
              Province denominator:{" "}
              <a
                href={censusSubdivisionReference.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                {censusSubdivisionReference.source}
              </a>{" "}
              ({censusSubdivisionReference.total.toLocaleString("en-CA")} census
              subdivisions). Municipality coverage counts a location once when
              LocalPlay has an organization or program. Community coverage
              requires a matching community reference; a municipality-wide
              record does not automatically cover every community. Updated{" "}
              {new Date(data.generatedAt).toLocaleString("en-CA")}.
            </p>
          </>
        )}
      </section>
    </main>
  );
}
