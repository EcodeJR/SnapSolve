import { Link } from "react-router-dom";
import { FiArrowUpRight } from "react-icons/fi";
import {
  useData,
  useList,
  PageTitle,
  Load,
  Stats,
  Panel,
  Table,
  Badge,
  Pagination,
  number,
  date,
} from "./ui";
function AI() {
  const { params, page, change } = useList(),
    r = useData(
      "/ai?" +
        new URLSearchParams({ page, status: params.get("status") || "" }),
    );
  return (
    <>
      <PageTitle
        title="Keep the tutor in good shape."
        eyebrow="AI & USAGE"
        description="Shared quotas, provider metrics, and recent generation jobs."
      >
        <Link className="button" to="/settings">
          Manage limits
          <FiArrowUpRight />
        </Link>
      </PageTitle>
      <Load resource={r}>
        {(d) => (
          <>
            {!d.configured && (
              <div className="notice error">
                AI provider key is not configured on the backend.
              </div>
            )}
            <Stats
              items={[
                [
                  "Today's generation quota",
                  `${number(d.dailyUsed)} / ${number(d.settings.globalDailyLimit)}`,
                  "UTC reset · includes checked solves",
                ],
                ["Per learner / day", d.settings.userDailyLimit],
                ["Per guest / day", d.settings.guestDailyLimit],
                [
                  "Service",
                  d.settings.aiEnabled && !d.settings.maintenanceEnabled
                    ? "Enabled"
                    : "Paused",
                ],
              ]}
            />
            <Panel
              title="Provider activity"
              description="Past 7 days · Provider calls only. Tokens do not represent billing totals."
            >
              <Table
                items={d.usage}
                columns={[
                  { label: "Model", render: (x) => x._id },
                  { label: "Requests", render: (x) => number(x.requests) },
                  { label: "Failures", render: (x) => number(x.failures) },
                  {
                    label: "Input tokens",
                    render: (x) => number(x.inputTokens),
                  },
                  {
                    label: "Output tokens",
                    render: (x) => number(x.outputTokens),
                  },
                  {
                    label: "Mean response",
                    render: (x) => (x.durationMs / 1000).toFixed(1) + "s",
                  },
                ]}
              />
            </Panel>
            <Panel title="Recent generation jobs" description={d.retention}>
              <div className="toolbar">
                <select
                  aria-label="Job status"
                  value={params.get("status") || ""}
                  onChange={(e) => change({ status: e.target.value, page: 1 })}
                >
                  <option value="">All job statuses</option>
                  {["pending", "complete", "failed"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
              <Table
                items={d.items}
                columns={[
                  {
                    label: "User / guest",
                    render: (x) => <code>{x.owner}</code>,
                  },
                  { label: "Status", render: (x) => <Badge>{x.status}</Badge> },
                  { label: "Error code", render: (x) => x.code || "—" },
                  { label: "Started", render: (x) => date(x.createdAt) },
                  { label: "Finished", render: (x) => date(x.finishedAt) },
                ]}
              />
              <Pagination
                data={d}
                page={page}
                change={(v) => change({ page: v })}
              />
            </Panel>
          </>
        )}
      </Load>
    </>
  );
}

export { AI };
