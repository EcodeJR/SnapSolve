import { useState, useEffect, useRef } from "react";
import { FiX } from "react-icons/fi";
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
function Audit() {
  const { page, change } = useList(),
    r = useData("/audit?page=" + page),
    [detail, setDetail] = useState(null);
  return (
    <>
      <PageTitle
        eyebrow="ACCOUNTABILITY"
        title="Every change leaves a trail."
        description="Read-only records of admin access and operations. Pending or failed entries deserve a closer look."
      />
      <Panel title="Admin audit trail">
        <Load resource={r}>
          {(d) => (
            <>
              <Table
                items={d.items}
                columns={[
                  {
                    label: "Action",
                    render: (x) => (
                      <button
                        className="text-button"
                        onClick={() => setDetail(x)}
                      >
                        {x.action}
                      </button>
                    ),
                  },
                  {
                    label: "Team member",
                    render: (x) => x.actorEmail || x.actor,
                  },
                  { label: "Target", render: (x) => <code>{x.target}</code> },
                  { label: "Status", render: (x) => <Badge>{x.status}</Badge> },
                  { label: "When", render: (x) => date(x.createdAt) },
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
      {detail && (
        <AuditDialog detail={detail} onClose={() => setDetail(null)} />
      )}
    </>
  );
}
function AuditDialog({ detail, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current.showModal();
    return () => previous?.focus();
  }, []);
  return (
    <dialog ref={ref} onCancel={onClose} aria-label="Audit record">
      <div className="dialog-heading">
        <h2>{detail.action}</h2>
        <button onClick={onClose} aria-label="Close audit record">
          <FiX />
        </button>
      </div>
      <p>
        {date(detail.createdAt)} · {detail.actorEmail || detail.actor}
      </p>
      <pre>{JSON.stringify(detail, null, 2)}</pre>
    </dialog>
  );
}

export { Audit };
