import { useState, useEffect } from "react";
import { api } from "./api";
import { useData, PageTitle, Load, Panel, Confirm } from "./ui";
function Settings({ user, notify }) {
  const r = useData("/settings"),
    [draft, setDraft] = useState(null),
    [pending, setPending] = useState(null);
  useEffect(() => {
    if (r.data) setDraft(r.data);
  }, [r.data]);
  const writable = user.role === "owner";
  return (
    <>
      <PageTitle
        eyebrow="OPERATIONS"
        title="Set the guardrails."
        description="Changes apply to new requests across backend instances. Your beta remains free."
      />
      <Load resource={r}>
        {() =>
          draft && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPending({ ...draft });
              }}
            >
              <Panel
                title="Availability"
                description="Pausing study generation preserves saved work, sign-in, support, and account access."
              >
                <fieldset disabled={!writable}>
                  {[
                    [
                      "aiEnabled",
                      "Study generation",
                      "Allow checked solves and AI-powered generation.",
                    ],
                    [
                      "signupEnabled",
                      "New accounts",
                      "Allow learners to create accounts.",
                    ],
                    [
                      "maintenanceEnabled",
                      "Maintenance pause",
                      "Pause generation and new signups while you maintain the app.",
                    ],
                  ].map(([key, label, desc]) => (
                    <label className="toggle-row" key={key}>
                      <span>
                        <strong>{label}</strong>
                        <small>{desc}</small>
                      </span>
                      <input
                        type="checkbox"
                        checked={draft[key]}
                        onChange={(e) =>
                          setDraft({ ...draft, [key]: e.target.checked })
                        }
                      />
                    </label>
                  ))}
                  <label>
                    Maintenance message
                    <textarea
                      required
                      maxLength="300"
                      rows="2"
                      value={draft.maintenanceMessage}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          maintenanceMessage: e.target.value,
                        })
                      }
                    />
                  </label>
                </fieldset>
              </Panel>
              <Panel
                title="AI model & daily quotas"
                description="Daily limits reset at midnight UTC. Provider metrics and provider billing can differ."
              >
                <fieldset disabled={!writable}>
                  <label>
                    Provider model
                    <input
                      value={draft.aiModel}
                      maxLength="120"
                      pattern="[a-zA-Z0-9./_\-]*"
                      onChange={(e) =>
                        setDraft({ ...draft, aiModel: e.target.value })
                      }
                    />
                    <small>
                      Blank uses AI_MODEL from backend environment. Confirm
                      model access in your provider console.
                    </small>
                  </label>
                  <div className="three-col">
                    {[
                      ["globalDailyLimit", "Global requests / day", 1, 100000],
                      ["userDailyLimit", "Per learner / day", 1, 10000],
                      ["guestDailyLimit", "Per guest / day", 0, 100],
                    ].map(([key, label, min, max]) => (
                      <label key={key}>
                        {label}
                        <input
                          type="number"
                          min={min}
                          max={max}
                          required
                          value={draft[key]}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              [key]: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <p className="help-text">
                    Provider API keys and SMTP passwords stay in backend
                    environment variables. Never enter secrets here.
                  </p>
                </fieldset>
              </Panel>
              <div className="form-actions">
                <span className="muted">
                  {writable
                    ? "A reason and your password are required to save."
                    : "Only an owner can change these settings."}
                </span>
                {writable && (
                  <button className="primary">Review & save settings</button>
                )}
              </div>
            </form>
          )
        }
      </Load>
      {pending && (
        <Confirm
          title="Apply operational settings?"
          description="These changes affect all learners and new generation requests immediately."
          password
          onClose={() => setPending(null)}
          onConfirm={async (fields) => {
            const result = await api("/settings", "PATCH", {
              ...fields,
              settings: pending,
            });
            notify(result.message);
            r.reload();
          }}
        >
          <dl>
            <dt>Generation</dt>
            <dd>{pending.aiEnabled ? "Enabled" : "Paused"}</dd>
            <dt>Maintenance</dt>
            <dd>{pending.maintenanceEnabled ? "On" : "Off"}</dd>
            <dt>New accounts</dt>
            <dd>{pending.signupEnabled ? "Enabled" : "Paused"}</dd>
            <dt>Daily quotas</dt>
            <dd>
              {pending.globalDailyLimit} global / {pending.userDailyLimit} per
              learner / {pending.guestDailyLimit} per guest
            </dd>
          </dl>
        </Confirm>
      )}
    </>
  );
}

export { Settings };
