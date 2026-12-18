import { useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { FiSearch } from "react-icons/fi";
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
  Stats,
  Confirm,
  date,
} from "./ui";
function Users({ team = false, user }) {
  const { params, page, change } = useList(),
    [query, setQuery] = useState(params.get("q") || "");
  const r = useData(
    "/users?" +
      new URLSearchParams({
        page,
        q: params.get("q") || "",
        status: team ? "admins" : params.get("status") || "",
      }),
  );
  return (
    <>
      <PageTitle
        title={team ? "People with the keys." : "Care for your learners."}
        eyebrow={team ? "TEAM & ACCESS" : "PEOPLE"}
        description={
          team
            ? "Owner, operator, and viewer permissions are checked by the backend."
            : "Find accounts, check activity, and resolve access issues."
        }
      />
      {team && (
        <div className="notice">
          Owners manage access and settings. Operators manage users, support,
          and moderation. Viewers can inspect operational metadata. To add a
          teammate, find their existing account under Users.
        </div>
      )}
      <Panel title={team ? "Your admin team" : "All learners"}>
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            change({ q: query, page: 1 });
          }}
        >
          <label className="search">
            <FiSearch />
            <input
              aria-label="Search users"
              placeholder="Search name or email"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button type="submit">Search</button>
          {!team && (
            <select
              aria-label="Account status"
              value={params.get("status") || ""}
              onChange={(e) => change({ status: e.target.value, page: 1 })}
            >
              <option value="">All accounts</option>
              <option value="suspended">Suspended</option>
              <option value="admins">Admin team</option>
            </select>
          )}
        </form>
        <Load resource={r}>
          {(d) => (
            <>
              <Table
                items={d.items}
                columns={[
                  {
                    label: "Learner",
                    render: (x) => (
                      <Link className="person" to={"/users/" + x._id}>
                        <span className="avatar">
                          {(x.username || x.email || "?")
                            .slice(0, 1)
                            .toUpperCase()}
                        </span>
                        <span>
                          <strong>
                            {x.username || x.firstname || "Learner"}
                          </strong>
                          <small>{x.email}</small>
                        </span>
                      </Link>
                    ),
                  },
                  {
                    label: "Status",
                    render: (x) => (
                      <Badge>
                        {x.deletingAt
                          ? "deleting"
                          : x.suspendedAt
                            ? "suspended"
                            : "active"}
                      </Badge>
                    ),
                  },
                  { label: "Access", render: (x) => x.adminRole || "Learner" },
                  { label: "Joined", render: (x) => date(x.createdAt) },
                  {
                    label: "Email",
                    render: (x) => (x.verifiedAt ? "Verified" : "Unverified"),
                  },
                ]}
              />
              <Pagination
                data={d}
                page={page}
                change={(value) => change({ page: value })}
              />
            </>
          )}
        </Load>
      </Panel>
      {user.role === "viewer" && (
        <p className="help-text">You have read-only access.</p>
      )}
    </>
  );
}
function UserDetail({ user, notify }) {
  const { id } = useParams(),
    r = useData("/users/" + id),
    [action, setAction] = useState(null),
    navigate = useNavigate();
  return (
    <>
      <Link className="back" to="/users">
        ← All users
      </Link>
      <Load resource={r}>
        {(d) => (
          <>
            <PageTitle
              title={d.user.username || d.user.firstname || "Learner"}
              description={d.user.email}
              eyebrow="LEARNER ACCOUNT"
            >
              <Badge>{d.user.suspendedAt ? "suspended" : "active"}</Badge>
            </PageTitle>
            <Stats items={Object.entries(d.counts).map(([k, v]) => [k, v])} />
            <div className="two-col">
              <Panel title="Account details">
                <dl>
                  <dt>User ID</dt>
                  <dd>{d.user._id}</dd>
                  <dt>Joined</dt>
                  <dd>{date(d.user.createdAt)}</dd>
                  <dt>Email verification</dt>
                  <dd>{d.user.verifiedAt ? "Verified" : "Unverified"}</dd>
                  <dt>Admin access</dt>
                  <dd>{d.user.adminRole || "None"}</dd>
                </dl>
                <p className="help-text">
                  Private study text, images, and conversations are not exposed
                  in the admin console.
                </p>
              </Panel>
              <Panel
                title="Account actions"
                description="Every change requires a reason and is recorded."
              >
                <div className="action-list">
                  {user.role !== "viewer" && !d.user.adminRole && (
                    <>
                      <button
                        onClick={() =>
                          setAction(d.user.suspendedAt ? "restore" : "suspend")
                        }
                      >
                        {d.user.suspendedAt
                          ? "Restore account"
                          : "Suspend account"}
                      </button>
                      <button onClick={() => setAction("revoke-sessions")}>
                        Revoke learner sessions
                      </button>
                      <Link className="button" to={"/emails?userId=" + id}>
                        Send service email
                      </Link>
                      {user.role === "owner" && (
                        <button
                          className="danger-quiet"
                          onClick={() => setAction("delete")}
                        >
                          Delete account and study data
                        </button>
                      )}
                    </>
                  )}
                  {user.role === "owner" && (
                    <button onClick={() => setAction("role")}>
                      Change admin access
                    </button>
                  )}
                  {user.role === "viewer" && (
                    <p className="muted">Your role allows viewing only.</p>
                  )}
                  {d.user.adminRole && (
                    <p className="muted">
                      Remove admin access before suspending or deleting this
                      account.
                    </p>
                  )}
                </div>
              </Panel>
            </div>
            {action && (
              <Confirm
                title={
                  action === "role"
                    ? "Change admin access"
                    : action === "delete"
                      ? "Permanently delete account?"
                      : action === "suspend"
                        ? "Suspend this account?"
                        : action === "restore"
                          ? "Restore this account?"
                          : "Revoke active sessions?"
                }
                description={
                  action === "delete"
                    ? "Stored learning records and uploaded images will be permanently removed. Audit records are retained."
                    : "This change applies immediately. Enter your admin password to continue."
                }
                password
                destructive={action === "delete"}
                onClose={() => setAction(null)}
                onConfirm={async (fields) => {
                  const result = await api(
                    "/users/" + id + (action === "role" ? "/role" : "/action"),
                    "POST",
                    { ...fields, action },
                  );
                  notify(result.message);
                  if (action === "delete") navigate("/users");
                  else r.reload();
                }}
              >
                {action === "role" && (
                  <label>
                    Admin role
                    <select
                      name="role"
                      defaultValue={d.user.adminRole || "none"}
                    >
                      <option value="none">None · Learner only</option>
                      <option value="viewer">
                        Viewer · Operational read access
                      </option>
                      <option value="operator">
                        Operator · User and support actions
                      </option>
                      <option value="owner">Owner · Full administration</option>
                    </select>
                  </label>
                )}
              </Confirm>
            )}
          </>
        )}
      </Load>
    </>
  );
}

export { Users, UserDetail };
