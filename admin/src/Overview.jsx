import { Link } from "react-router-dom";
import { FiRefreshCw, FiCpu, FiArrowUpRight } from "react-icons/fi";
import {
  useData,
  PageTitle,
  Stats,
  Load,
  Panel,
  Table,
  Badge,
  number,
  date,
} from "./ui";
function Overview() {
  const r = useData("/overview");
  return (
    <>
      <PageTitle
        eyebrow="THE BIG PICTURE"
        title="A clear view of SnapSolve."
        description="The people, learning, and systems behind your free beta."
      >
        <button onClick={r.reload}>
          <FiRefreshCw />
          Refresh
        </button>
      </PageTitle>
      <Load resource={r}>
        {(d) => (
          <>
            <Stats
              items={[
                [
                  "Learners",
                  d.counts.users,
                  `${number(d.newUsers)} joined in the past 7 days`,
                ],
                [
                  "Active sessions",
                  d.activeUsers,
                  "Distinct users with unexpired sessions",
                ],
                [
                  "Learning attempts",
                  d.counts.attempts,
                  "All-time practice activity",
                ],
                ["Open support", d.openTickets, "Tickets awaiting resolution"],
              ]}
            />
            <div className="overview-grid">
              <Panel
                title="Learning, day by day"
                description="Practice attempts in the past 7 days · UTC"
              >
                <div className="chart">
                  {Array.from({ length: 7 }, (_, i) => {
                    const key = new Date(Date.now() - (6 - i) * 86400000)
                        .toISOString()
                        .slice(0, 10),
                      amount = d.daily.find((x) => x._id === key)?.count || 0,
                      max = Math.max(1, ...d.daily.map((x) => x.count));
                    return (
                      <div className="chart-column" key={key}>
                        <span>{amount}</span>
                        <div className="chart-track">
                          <div
                            style={{
                              height: `${Math.max(2, (amount / max) * 100)}%`,
                            }}
                          />
                        </div>
                        <small>
                          {new Date(key + "T12:00:00Z").toLocaleDateString(
                            undefined,
                            { weekday: "short", timeZone: "UTC" },
                          )}
                        </small>
                      </div>
                    );
                  })}
                </div>
              </Panel>
              <section className="care-card">
                <span className="icon-tile">
                  <FiCpu />
                </span>
                <p className="eyebrow">STUDY SERVICES</p>
                <h2>
                  {d.settings.maintenanceEnabled
                    ? "Study generation paused."
                    : "Room to keep learning."}
                </h2>
                <p>
                  {number(d.counts.artifacts)} saved artifacts,{" "}
                  {number(d.counts.sources)} sources, and{" "}
                  {number(d.counts.classes)} classrooms.
                </p>
                <Link className="button" to="/ai">
                  Check AI & usage
                  <FiArrowUpRight />
                </Link>
              </section>
            </div>
            <Panel
              title="Recent admin activity"
              action={<Link to="/audit">View audit log →</Link>}
            >
              <AuditTable items={d.recent} />
            </Panel>
          </>
        )}
      </Load>
    </>
  );
}
function AuditTable({ items }) {
  return (
    <Table
      items={items}
      columns={[
        { label: "Action", render: (x) => <strong>{x.action}</strong> },
        { label: "Team member", render: (x) => x.actorEmail || x.actor },
        { label: "Status", render: (x) => <Badge>{x.status}</Badge> },
        { label: "When", render: (x) => date(x.createdAt) },
      ]}
    />
  );
}

export { Overview };
