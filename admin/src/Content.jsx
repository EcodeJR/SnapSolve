import { useState } from "react";
import { Link } from "react-router-dom";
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
function Content({ classes = false, user, notify }) {
  const { params, page, change } = useList(),
    type = classes ? "classes" : params.get("type") || "artifacts",
    r = useData("/content?" + new URLSearchParams({ page, type })),
    [selected, setSelected] = useState(null);
  return (
    <>
      <PageTitle
        eyebrow={classes ? "CLASSROOM PILOT" : "CONTENT & SHARING"}
        title={
          classes
            ? "Keep classrooms on course."
            : "Learning records, handled with care."
        }
        description={
          classes
            ? "Monitor classroom metadata and pause access when needed."
            : "Inspect metadata without opening private learner content. Revoke public links when necessary."
        }
      />
      <Panel title={classes ? "All classrooms" : "Content inventory"}>
        {!classes && (
          <div className="toolbar">
            <select
              aria-label="Content type"
              value={type}
              onChange={(e) => change({ type: e.target.value, page: 1 })}
            >
              <option value="artifacts">Saved learning artifacts</option>
              <option value="sources">Source notes & PDFs</option>
              <option value="shares">Public share links</option>
            </select>
          </div>
        )}
        <Load resource={r}>
          {(d) => (
            <>
              <Table
                items={d.items}
                columns={[
                  {
                    label: "Record",
                    render: (x) => (
                      <>
                        <strong>{x.title || x.kind || "Public link"}</strong>
                        <small className="mono">{x._id}</small>
                      </>
                    ),
                  },
                  {
                    label: "Owner",
                    render: (x) =>
                      x.owner ? (
                        <Link to={"/users/" + x.owner}>
                          <code>{x.owner}</code>
                        </Link>
                      ) : (
                        "Guest"
                      ),
                  },
                  { label: "Created", render: (x) => date(x.createdAt) },
                  {
                    label: classes ? "Access" : "Details",
                    render: (x) =>
                      classes ? (
                        <Badge>{x.disabledAt ? "disabled" : "active"}</Badge>
                      ) : type === "shares" ? (
                        `Expires ${date(x.expiresAt)}`
                      ) : (
                        x.kind || "Private source"
                      ),
                  },
                  {
                    label: "Actions",
                    render: (x) =>
                      user.role !== "viewer" &&
                      (classes || type === "shares") ? (
                        <button onClick={() => setSelected(x)}>
                          {classes
                            ? x.disabledAt
                              ? "Restore"
                              : "Pause"
                            : "Revoke link"}
                        </button>
                      ) : (
                        "—"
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
          title={
            classes ? "Change classroom access?" : "Revoke this public link?"
          }
          description={
            classes
              ? "Pausing blocks classroom access and new joins. Existing records are retained."
              : "The URL will stop working. The learner’s private original remains saved."
          }
          onClose={() => setSelected(null)}
          onConfirm={async (fields) => {
            const result = await api(
              "/content/" + type + "/" + selected._id + "/action",
              "POST",
              {
                ...fields,
                action: classes && selected.disabledAt ? "restore" : "disable",
              },
            );
            notify(result.message);
            r.reload();
          }}
        />
      )}
    </>
  );
}

export { Content };
