import { useState } from "react";
import { FiMail, FiRefreshCw } from "react-icons/fi";
import EmailComposer from "./EmailComposer";
import EmailCampaigns from "./EmailCampaigns";
import {
  useData,
  useList,
  PageTitle,
  Load,
  Panel,
  Table,
  Badge,
  Pagination,
  date,
} from "./ui";
function Emails({ user, notify }) {
  const { params, page, change } = useList(),
    r = useData(
      "/emails?" +
        new URLSearchParams({ page, status: params.get("status") || "" }),
    ),
    [compose, setCompose] = useState(false),
    [campaignVersion, setCampaignVersion] = useState(0);
  return (
    <>
      <PageTitle
        eyebrow="COMMUNICATION"
        title="Make every email count."
        description="Send branded messages to an account, your learners, your staff, or everyone."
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
      {user.role === "owner" && (
        <EmailCampaigns notify={notify} refreshKey={campaignVersion} />
      )}
      {compose && (
        <EmailComposer
          user={user}
          userId={params.get("userId")}
          onClose={() => setCompose(false)}
          onSent={(result) => {
            notify(result.message);
            r.reload();
            setCampaignVersion((value) => value + 1);
          }}
        />
      )}
    </>
  );
}

export { Emails };
