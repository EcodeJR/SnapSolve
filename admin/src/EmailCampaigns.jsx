import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import {
  useData,
  Load,
  Panel,
  Table,
  Badge,
  Confirm,
  ErrorNotice,
  Pagination,
  number,
  date,
} from "./ui";
export default function EmailCampaigns({ notify, refreshKey }) {
  const [page, setPage] = useState(1),
    r = useData("/emails/campaigns?page=" + page),
    [active, setActive] = useState(null),
    [running, setRunning] = useState(false),
    [error, setError] = useState(""),
    [cancel, setCancel] = useState(null);
  const stopped = useRef(false),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopped.current = true;
    };
  }, []);
  const { reload } = r;
  useEffect(() => {
    reload();
  }, [refreshKey, reload]);
  async function run(item) {
    if (running) return;
    setRunning(true);
    setActive(item);
    setError("");
    stopped.current = false;
    try {
      let current = item;
      while (
        !stopped.current &&
        !["complete", "cancelled"].includes(current.status)
      ) {
        current = await api(
          "/emails/campaigns/" + item._id + "/process",
          "POST",
          {},
        );
        if (alive.current) setActive(current);
        if (
          !["complete", "cancelled"].includes(current.status) &&
          !stopped.current
        )
          await new Promise((resolve) => setTimeout(resolve, 1100));
      }
      if (alive.current) {
        r.reload();
        if (current.status === "complete")
          notify(
            "Campaign finished. Review accepted, failed, and uncertain delivery totals.",
          );
      }
    } catch (e) {
      if (alive.current) {
        setError(e.message);
        r.reload();
      }
    } finally {
      if (alive.current) setRunning(false);
    }
  }
  const totals = (x) =>
    `${number(x.counts?.accepted)} accepted · ${number(x.counts?.failed)} failed · ${number(x.counts?.uncertain)} uncertain · ${number(x.counts?.skipped)} skipped`;
  return (
    <Panel
      title="Audience campaigns"
      description="Saved for 30 days. Keep this page open while sending, or pause and resume later. Messages are processed individually; provider sending limits still apply."
    >
      {error && (
        <div className="campaign-padding">
          <ErrorNotice error={error} />
        </div>
      )}
      {running && active && (
        <div className="campaign-live" role="status">
          <div>
            <strong>
              {active.status === "preparing"
                ? "Preparing recipients…"
                : "Sending " + active.subject}
            </strong>
            <small>
              {totals(active)} · {number(active.counts?.pending)} queued
            </small>
          </div>
          <button
            onClick={() => {
              stopped.current = true;
            }}
          >
            Pause after current message
          </button>
        </div>
      )}
      <Load resource={r}>
        {(d) => (
          <>
            <Table
              items={d.items}
              columns={[
                {
                  label: "Subject / audience",
                  render: (x) => (
                    <>
                      <strong>{x.subject}</strong>
                      <small>
                        {x.audience} · {number(x.plannedRecipients)} planned
                      </small>
                    </>
                  ),
                },
                { label: "Status", render: (x) => <Badge>{x.status}</Badge> },
                {
                  label: "Progress",
                  render: (x) => <small>{totals(x)}</small>,
                },
                { label: "Created", render: (x) => date(x.createdAt) },
                {
                  label: "Actions",
                  render: (x) =>
                    ["preparing", "sending"].includes(x.status) ? (
                      <div className="campaign-actions">
                        <button disabled={running} onClick={() => run(x)}>
                          Start / resume sending
                        </button>
                        <button disabled={running} onClick={() => setCancel(x)}>
                          Cancel campaign
                        </button>
                      </div>
                    ) : (
                      "Finished"
                    ),
                },
              ]}
            />
            <Pagination data={d} page={page} change={setPage} />
          </>
        )}
      </Load>
      {cancel && (
        <Confirm
          title="Cancel this audience email?"
          description="Queued messages will stop. A message already in flight may still finish."
          onClose={() => setCancel(null)}
          onConfirm={async (fields) => {
            const result = await api(
              "/emails/campaigns/" + cancel._id + "/cancel",
              "POST",
              fields,
            );
            notify(result.message);
            r.reload();
          }}
        />
      )}
    </Panel>
  );
}
