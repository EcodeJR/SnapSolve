import { useState } from "react";
import { api } from "./api";
import {
  useData,
  useList,
  PageTitle,
  Panel,
  Load,
  Table,
  Pagination,
  Badge,
  Confirm,
  date,
} from "./ui";
export default function Sessions({ notify }) {
  const { page, change } = useList(),
    r = useData("/sessions?page=" + page),
    [selected, setSelected] = useState(null);
  return (
    <>
      <PageTitle
        eyebrow="ACCESS SECURITY"
        title="See who still has access."
        description="Owner-only view of active admin sessions. Revoke access from a lost or shared device."
      />
      <Panel title="Active admin sessions">
        <Load resource={r}>
          {(d) => (
            <>
              <Table
                items={d.items}
                columns={[
                  { label: "Account", render: (x) => x.email },
                  {
                    label: "Session",
                    render: (x) => (
                      <Badge>
                        {x.current ? "This device" : "Other device"}
                      </Badge>
                    ),
                  },
                  { label: "Signed in", render: (x) => date(x.createdAt) },
                  { label: "Expires", render: (x) => date(x.expiresAt) },
                  {
                    label: "Action",
                    render: (x) => (
                      <button onClick={() => setSelected(x)}>
                        Revoke session
                      </button>
                    ),
                  },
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
      {selected && (
        <Confirm
          title="Revoke this admin session?"
          description={
            selected.current
              ? "This will sign you out of this device."
              : "The session will lose access on its next request."
          }
          password
          onClose={() => setSelected(null)}
          onConfirm={async (fields) => {
            const d = await api(
              "/sessions/" + selected._id + "/revoke",
              "POST",
              fields,
            );
            notify(d.message);
            r.reload();
          }}
        />
      )}
    </>
  );
}
