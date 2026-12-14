import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api";
import { useAuth } from "../context/auth-context";
import { toDateInput, toTimeInput } from "../utils/dates";
import { ACTION_STATUSES } from "../utils/meetings";
import MeetingCard from "../components/MeetingCard.jsx";
import "./DashboardPage.css";

// "Good morning" / "Good afternoon" / "Good evening" by the user's local time
function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

// "2026-12-20" -> "20 Dec". The due date has no time, so it is read as a local date.
function shortDueDate(text) {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// ISO time -> "Mon 14 Dec"
function shortDay(iso) {
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function statusLabel(value) {
  return ACTION_STATUSES.find((status) => status.value === value).label;
}

// Dashboard (proposal 3.2 and Figure 4): today's and upcoming meetings with readiness
// indicators, invitations waiting for an answer and my open action items
function DashboardPage() {
  const { user } = useAuth();

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    apiRequest("/api/dashboard")
      .then((result) => setData(result))
      .catch((err) => setError(err.message));
  }, [reloadCount]);

  async function answer(invitation, response) {
    setBusyId("inv-" + invitation.id);
    setError("");
    try {
      await apiRequest("/api/meetings/" + invitation.id + "/response", {
        method: "PATCH",
        body: { response },
      });
      // After an answer the meeting can move into "Today" or "Coming up"
      setReloadCount((count) => count + 1);
    } catch (err) {
      // For example: I already accepted another meeting at this time
      setError(invitation.title + ": " + err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function markDone(item) {
    setBusyId("act-" + item.id);
    setError("");
    try {
      await apiRequest("/api/meetings/" + item.meeting.id + "/actions/" + item.id, {
        method: "PUT",
        body: { status: "done" },
      });
      // A done task is no longer open, so it leaves the list
      setData((prev) => ({ ...prev, actionItems: prev.actionItems.filter((task) => task.id !== item.id) }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const firstName = user.name.split(" ")[0];
  const todayText = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  if (!data) {
    return (
      <section>
        <p className="db-date">{todayText}</p>
        <h1 className="db-title">
          {greeting()}, {firstName}
        </h1>
        {error ? <p className="db-error">{error}</p> : <p className="db-empty">Loading...</p>}
      </section>
    );
  }

  // The server sends the next 7 days; "today" is decided in the user's own time zone
  const today = toDateInput(new Date().toISOString());
  const todayMeetings = data.meetings.filter((meeting) => toDateInput(meeting.startTime) === today);
  const laterMeetings = data.meetings.filter((meeting) => toDateInput(meeting.startTime) !== today);

  return (
    <section className="db-page">
      <div className="db-main">
        <p className="db-date">{todayText}</p>
        <h1 className="db-title">
          {greeting()}, {firstName}
        </h1>

        <div className="db-stats">
          <div className="db-stat">
            <span className="db-number">{todayMeetings.length}</span>
            <span>Meetings today</span>
          </div>
          <div className="db-stat">
            <span className="db-number">{data.invitations.length}</span>
            <span>Invitations to answer</span>
          </div>
          <div className="db-stat">
            <span className="db-number">{data.actionItems.length}</span>
            <span>Open action items</span>
          </div>
        </div>

        {error && <p className="db-error">{error}</p>}

        <div className="db-section-head">
          <h2>Today's meetings</h2>
          <span>In time order</span>
        </div>
        {todayMeetings.length === 0 ? (
          <p className="db-empty">No meetings today.</p>
        ) : (
          todayMeetings.map((meeting) => <MeetingCard key={meeting.id} meeting={meeting} />)
        )}

        <div className="db-section-head">
          <h2>Coming up</h2>
          <span>Next 7 days</span>
        </div>
        {laterMeetings.length === 0 ? (
          <p className="db-empty">No other meetings this week.</p>
        ) : (
          laterMeetings.map((meeting) => (
            <div key={meeting.id}>
              <p className="db-day">{shortDay(meeting.startTime)}</p>
              <MeetingCard meeting={meeting} />
            </div>
          ))
        )}
      </div>

      <aside className="db-side">
        {/* ---------- Invitations ---------- */}
        <div className="db-card">
          <div className="db-card-head">
            <h2>Invitations</h2>
            <span>{data.invitations.length} waiting</span>
          </div>
          {data.invitations.length === 0 && <p className="db-empty">No invitations waiting.</p>}
          {data.invitations.map((invitation) => (
            <div key={invitation.id} className="db-invite">
              <Link to={"/meetings/" + invitation.id} className="db-invite-title">
                {invitation.title}
              </Link>
              <p className="db-invite-meta">
                {shortDay(invitation.startTime)} · {toTimeInput(invitation.startTime)}–
                {toTimeInput(invitation.endTime)} ·{" "}
                {invitation.type === "online" ? "Online" : invitation.roomName}
              </p>
              <div className="db-invite-buttons">
                <button
                  type="button"
                  className="db-button accept"
                  disabled={busyId === "inv-" + invitation.id}
                  onClick={() => answer(invitation, "accepted")}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="db-button"
                  disabled={busyId === "inv-" + invitation.id}
                  onClick={() => answer(invitation, "maybe")}
                >
                  Maybe
                </button>
                <button
                  type="button"
                  className="db-button"
                  disabled={busyId === "inv-" + invitation.id}
                  onClick={() => answer(invitation, "declined")}
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* ---------- My open action items ---------- */}
        <div className="db-card">
          <div className="db-card-head">
            <h2>My action items</h2>
            <span>{data.actionItems.length} open</span>
          </div>
          {data.actionItems.length === 0 && <p className="db-empty">No open action items.</p>}
          {data.actionItems.map((item) => (
            <div key={item.id} className="db-task">
              <input
                type="checkbox"
                className="db-check"
                title="Mark as done"
                disabled={busyId === "act-" + item.id}
                onChange={() => markDone(item)}
              />
              <div>
                <p className="db-task-text">
                  {item.description} <span className={"db-status " + item.status}>{statusLabel(item.status)}</span>
                </p>
                <p className="db-task-meta">
                  {item.dueDate ? "Due " + shortDueDate(item.dueDate) + " · " : ""}from{" "}
                  <Link to={"/meetings/" + item.meeting.id}>{item.meeting.title}</Link>
                </p>
              </div>
            </div>
          ))}
          <Link to="/action-items" className="db-all">
            See all my action items
          </Link>
        </div>
      </aside>
    </section>
  );
}

export default DashboardPage;