import { useState } from "react";
import { FiMail, FiRefreshCw } from "react-icons/fi";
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
  date,
} from "./ui";
function Emails({ user, notify }) {
  const { params, page, change } = useList(),
    r = useData(
      "/emails?" +
        new URLSearchParams({ page, status: params.get("status") || "" }),
    ),
    [compose, setCompose] = useState(false);
  return (
    <>
      <PageTitle
        eyebrow="COMMUNICATION"
        title="Make every email count."
        description="Monitor delivery attempts and send individual service messages."
      >
        {user.role !== "viewer" && (
          <button className="primary" onClick={() => setCompose(true)}>
            <FiMail />
            Compose email
          </button>
        )}
      </PageTitle>
      <Load resource={r}>
        {(d) => (
          <>
            <div className={"notice " + (!d.configured ? "error" : "")}>
              <FiMail />
              {d.configured
                ? `Mail provider configured · ${d.sender}`
                : "Set EMAIL_USER and EMAIL_PASS in the backend to enable sending."}
            </div>
            <Panel
              title="Email activity"
              description="30-day metadata history. Accepted means the provider accepted the message, not confirmed inbox delivery."
            >
              <div className="toolbar">
                <select
                  aria-label="Delivery status"
                  value={params.get("status") || ""}
                  onChange={(e) => change({ status: e.target.value, page: 1 })}
                >
                  <option value="">All delivery attempts</option>
                  <option value="failed">Failed only</option>
                </select>
                <button onClick={r.reload}>
                  <FiRefreshCw />
                  Refresh
                </button>
              </div>
              <Table
                items={d.items}
                columns={[
                  { label: "Recipient", render: (x) => x.to },
                  { label: "Subject", render: (x) => x.subject },
                  { label: "Status", render: (x) => <Badge>{x.status}</Badge> },
                  { label: "Error", render: (x) => x.code || "—" },
                  { label: "Sent", render: (x) => date(x.createdAt) },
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
      {compose && (
        <Confirm
          title="Send a service email"
          description="Send to one existing learner, or send a test to yourself. This is not a marketing campaign tool."
          onClose={() => setCompose(false)}
          onConfirm={async (fields) => {
            const d = await api("/emails", "POST", {
              ...fields,
              test: fields.recipient === "test",
              userId: fields.userId || undefined,
            });
            notify(d.message);
            r.reload();
          }}
        >
          <label>
            Recipient
            <select
              name="recipient"
              defaultValue={params.get("userId") ? "user" : "test"}
            >
              <option value="test">My admin email · Test</option>
              <option value="user">Existing learner · User ID below</option>
            </select>
          </label>
          <label>
            Learner user ID
            <input
              name="userId"
              defaultValue={params.get("userId") || ""}
              maxLength="24"
              placeholder="Copy from the user profile"
            />
          </label>
          <label>
            Subject
            <input name="subject" required maxLength="160" />
          </label>
          <label>
            Message
            <textarea name="message" required maxLength="10000" rows="6" />
          </label>
        </Confirm>
      )}
    </>
  );
}

export { Emails };
