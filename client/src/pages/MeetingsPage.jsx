import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Plus } from "lucide-react";
import { apiRequest } from "../api";
import { formatDate, formatTimeRange } from "../utils/dates";
import { TYPE_LABELS, describeLocation } from "../utils/meetings";
import "./MeetingsPage.css";

const TABS = [
  { key: "invitations", label: "Invitations" },
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
  { key: "cancelled", label: "Cancelled" },
];

// My answer, shown on meetings I was invited to (not on my own meetings)
const RESPONSE_LABELS = {
  pending: "Not answered",
  maybe: "Maybe",
  declined: "Declined",
};

// Which tab does a meeting belong to? (invitations come from their own list)
function tabOf(meeting, now) {
  if (meeting.status === "cancelled") return "cancelled";
  return new Date(meeting.endTime) < now ? "past" : "upcoming";
}

function MeetingsPage() {
  const [meetings, setMeetings] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("upcoming");
  const [answering, setAnswering] = useState(null); // id of the invitation being answered
  const [reloadCount, setReloadCount] = useState(0);

  // Load my meetings and my open invitations together
  useEffect(() => {
    Promise.all([apiRequest("/api/meetings"), apiRequest("/api/invitations")])
      .then(([meetingData, invitationData]) => {
        setMeetings(meetingData.meetings);
        setInvitations(invitationData.invitations);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [reloadCount]);

  async function answer(meeting, response) {
    setAnswering(meeting.id);
    setError("");
    try {
      await apiRequest("/api/meetings/" + meeting.id + "/response", {
        method: "PATCH",
        body: { response },
      });
      setReloadCount((count) => count + 1);
    } catch (err) {
      // For example 409: I already accepted another meeting at this time
      setError(meeting.title + ": " + err.message);
    } finally {
      setAnswering(null);
    }
  }

  if (loading) {
    return <p>Loading...</p>;
  }

  const now = new Date();
  let shown =
    tab === "invitations" ? invitations : meetings.filter((meeting) => tabOf(meeting, now) === tab);
  // Past meetings: newest first. The other tabs: soonest first (the API order).
  if (tab === "past") shown = [...shown].reverse();

  function countOf(key) {
    if (key === "invitations") return invitations.length;
    return meetings.filter((meeting) => tabOf(meeting, now) === key).length;
  }

  return (
    <section>
      <div className="meetings-head">
        <div>
          <h1>My Meetings</h1>
          <p>Meetings you organize or are invited to.</p>
        </div>
        <Link to="/meetings/new" className="meetings-new">
          <Plus size={16} /> New meeting
        </Link>
      </div>

      {error && <p className="meetings-error">{error}</p>}

      <div className="meetings-tabs">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={tab === item.key ? "meetings-tab active" : "meetings-tab"}
            onClick={() => setTab(item.key)}
          >
            {item.label}
            <span
              className={
                item.key === "invitations" && invitations.length > 0
                  ? "meetings-count highlight"
                  : "meetings-count"
              }
            >
              {countOf(item.key)}
            </span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="meetings-empty">
          {tab === "invitations" ? "No open invitations." : "No meetings here."}
        </p>
      ) : (
        <div className="meetings-list">
          {shown.map((meeting) =>
            tab === "invitations" ? (
              // An invitation row is not one big link, because it has its own buttons
              <div key={meeting.id} className="meeting-row">
                <div>
                  <div className="meeting-when-date">{formatDate(meeting.startTime)}</div>
                  <div className="meeting-when-time">
                    {formatTimeRange(meeting.startTime, meeting.endTime)}
                  </div>
                </div>

                <div>
                  <Link to={"/meetings/" + meeting.id} className="meeting-title meeting-title-link">
                    {meeting.title}
                  </Link>
                  <div className="meeting-where">
                    <MapPin size={14} /> {describeLocation(meeting)}
                  </div>
                </div>

                <div className="invite-actions">
                  <button
                    type="button"
                    className="invite-button accept"
                    disabled={answering === meeting.id}
                    onClick={() => answer(meeting, "accepted")}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="invite-button"
                    disabled={answering === meeting.id}
                    onClick={() => answer(meeting, "maybe")}
                  >
                    Maybe
                  </button>
                  <button
                    type="button"
                    className="invite-button decline"
                    disabled={answering === meeting.id}
                    onClick={() => answer(meeting, "declined")}
                  >
                    Decline
                  </button>
                </div>
              </div>
            ) : (
              <Link
                key={meeting.id}
                to={"/meetings/" + meeting.id}
                className={meeting.status === "cancelled" ? "meeting-row cancelled" : "meeting-row"}
              >
                <div>
                  <div className="meeting-when-date">{formatDate(meeting.startTime)}</div>
                  <div className="meeting-when-time">
                    {formatTimeRange(meeting.startTime, meeting.endTime)}
                  </div>
                </div>

                <div>
                  <div className="meeting-title">{meeting.title}</div>
                  <div className="meeting-where">
                    <MapPin size={14} /> {describeLocation(meeting)}
                  </div>
                </div>

                <div className="meeting-badges">
                  {meeting.status === "cancelled" && <span className="badge badge-cancelled">Cancelled</span>}
                  {meeting.isOrganizer && <span className="badge badge-organizer">Organizer</span>}
                  {!meeting.isOrganizer && RESPONSE_LABELS[meeting.myResponse] && (
                    <span className={"badge badge-" + meeting.myResponse}>
                      {RESPONSE_LABELS[meeting.myResponse]}
                    </span>
                  )}
                  <span className={"badge badge-" + meeting.type}>{TYPE_LABELS[meeting.type]}</span>
                </div>
              </Link>
            )
          )}
        </div>
      )}
    </section>
  );
}

export default MeetingsPage;