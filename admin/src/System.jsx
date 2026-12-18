import { FiRefreshCw } from "react-icons/fi";
import {
  useData,
  PageTitle,
  Load,
  Stats,
  Panel,
  Badge,
  Table,
  date,
} from "./ui";
function System() {
  const r = useData("/system");
  return (
    <>
      <PageTitle
        eyebrow="SYSTEM HEALTH"
        title="Know what is connected."
        description="A live check of your backend and its configured services."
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
                ["Database", d.database],
                ["Image storage", (d.imageBytes / 1048576).toFixed(1) + " MB"],
                ["Active business model", d.plan],
                ["Node runtime", d.node],
              ]}
            />
            <Panel title="Service readiness">
              <div className="service-list">
                {[
                  ["MongoDB", d.database === "connected", "Live database ping"],
                  [
                    "AI provider",
                    d.aiConfigured,
                    "Credentials configured; provider availability is shown by actual requests",
                  ],
                  [
                    "Email provider",
                    d.emailConfigured,
                    "Credentials configured; use Email to send a test",
                  ],
                  [
                    "Admin origin",
                    d.adminOriginConfigured,
                    "ADMIN_URL_PROD must match your deployed admin URL",
                  ],
                ].map(([label, ok, note]) => (
                  <div key={label}>
                    <span className={"service-dot " + (ok ? "" : "offline")} />
                    <div>
                      <strong>{label}</strong>
                      <small>{note}</small>
                    </div>
                    <Badge>
                      {ok
                        ? label === "MongoDB"
                          ? "connected"
                          : "configured"
                        : "unconfigured"}
                    </Badge>
                  </div>
                ))}
              </div>
              <p className="help-text">
                Checked {date(d.checkedAt)} · {d.environment}. Backups,
                infrastructure logs, provider keys, and deployments are managed
                in MongoDB Atlas, Vercel, and your provider consoles.
              </p>
            </Panel>
            <Panel
              title="Recent server errors"
              description="Latest 20 failures with status 500 or higher · 30-day metadata retention. Request bodies, tokens, and stack traces are not stored here."
            >
              <Table
                items={d.recentErrors || []}
                columns={[
                  { label: "Code", render: (x) => <strong>{x.code}</strong> },
                  { label: "Status", render: (x) => x.status },
                  { label: "Route", render: (x) => x.method + " " + x.route },
                  {
                    label: "Request ID",
                    render: (x) => <code>{x.requestId}</code>,
                  },
                  { label: "When", render: (x) => date(x.createdAt) },
                ]}
              />
            </Panel>
          </>
        )}
      </Load>
    </>
  );
}

export { System };
