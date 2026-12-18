import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "./api";
import {
  useData,
  useList,
  PageTitle,
  Load,
  Panel,
  Table,
  Badge,
  Pagination,
  Confirm,
  Empty,
  date,
} from "./ui";
function Support({ user }) {
  const { params, page, change } = useList(),
    r = useData(
      "/support?" +
        new URLSearchParams({ page, status: params.get("status") || "" }),
    );
  return (
    <>
      <PageTitle
        eyebrow="SUPPORT INBOX"
        title="A human on the other side."
        description="Requests are saved here even if the notification email fails."
      />
      <Panel title="Learner requests">
        <div className="toolbar">
          <select
            aria-label="Ticket status"
            value={params.get("status") || ""}
            onChange={(e) => change({ status: e.target.value, page: 1 })}
          >
            <option value="">All tickets</option>
            {["open", "in-progress", "closed"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <Load resource={r}>
          {(d) => (
            <>
              <Table
                items={d.items}
                columns={[
                  {
                    label: "Topic",
                    render: (x) =>
                      user.role === "viewer" ? (
                        x.topic
                      ) : (
                        <Link to={"/support/" + x._id}>
                          <strong>{x.topic}</strong>
                        </Link>
                      ),
                  },
                  {
                    label: "From",
                    render: (x) => (
                      <>
                        <strong>{x.name}</strong>
                        <small>{x.email}</small>
                      </>
                    ),
                  },
                  { label: "Status", render: (x) => <Badge>{x.status}</Badge> },
                  { label: "Received", render: (x) => date(x.createdAt) },
                ]}
              />
              <Pagination
                data={d}
                page={page}
                change={(v) => change({ page: v })}
              />
            </>
          )}
        </Load>
      </Panel>
    </>
  );
}
function Ticket({ notify }) {
  const { id } = useParams(),
    r = useData("/support/" + id),
    [action, setAction] = useState(null);
  return (
    <>
      <Link className="back" to="/support">
        ← Support inbox
      </Link>
      <Load resource={r}>
        {(d) => (
          <>
            <PageTitle
              title={d.topic}
              description={`${d.name} · ${d.email}`}
              eyebrow="SUPPORT REQUEST"
            >
              <Badge>{d.status}</Badge>
            </PageTitle>
            <div className="two-col">
              <Panel title="Original message" description={date(d.createdAt)}>
                <p className="message">{d.message}</p>
              </Panel>
              <Panel title="Follow up">
                <div className="action-list">
                  <button
                    className="primary"
                    onClick={() => setAction("reply")}
                  >
                    Reply by email
                  </button>
                  <button onClick={() => setAction("status")}>
                    Update status & add note
                  </button>
                </div>
              </Panel>
            </div>
            <Panel title="Replies & internal notes">
              {[
                ...(d.replies || []).map((x) => ({
                  ...x,
                  type: "Email reply",
                })),
                ...(d.notes || []).map((x) => ({
                  ...x,
                  type: "Internal note",
                })),
              ]
                .sort((a, b) => new Date(b.at) - new Date(a.at))
                .map((x, i) => (
                  <div className="thread" key={i}>
                    <strong>
                      {x.type} · {x.actor}
                    </strong>
                    <small>{date(x.at)}</small>
                    <p className="message">{x.text || "Status updated."}</p>
                  </div>
                ))}
              {!d.replies?.length && !d.notes?.length && (
                <Empty title="No follow-ups yet" />
              )}
            </Panel>
            {action && (
              <Confirm
                title={
                  action === "reply"
                    ? "Reply to " + d.name
                    : "Update support ticket"
                }
                description={
                  action === "reply"
                    ? "Your message will be emailed to the address on this ticket."
                    : "Notes are visible only to authorized admin team members."
                }
                onClose={() => setAction(null)}
                onConfirm={async (fields) => {
                  const result = await api(
                    "/support/" + id + (action === "reply" ? "/reply" : ""),
                    action === "reply" ? "POST" : "PATCH",
                    fields,
                  );
                  notify(result.message);
                  r.reload();
                }}
              >
                {action === "reply" ? (
                  <label>
                    Reply
                    <textarea
                      name="message"
                      required
                      rows="7"
                      maxLength="10000"
                    />
                  </label>
                ) : (
                  <>
                    <label>
                      Status
                      <select name="status" defaultValue={d.status}>
                        {["open", "in-progress", "closed"].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Internal note
                      <textarea name="note" rows="4" maxLength="2000" />
                    </label>
                  </>
                )}
              </Confirm>
            )}
          </>
        )}
      </Load>
    </>
  );
}

export { Support, Ticket };
