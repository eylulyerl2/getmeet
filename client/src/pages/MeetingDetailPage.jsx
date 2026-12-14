import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, ExternalLink, MapPin, Pencil, XCircle } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/auth-context";
import { formatDate, formatTimeRange } from "../utils/dates";
import { TYPE_LABELS } from "../utils/meetings";
import AgendaSection from "../components/AgendaSection.jsx";
import ParticipantsSection from "../components/ParticipantsSection.jsx";
import NotesAndActions from "../components/NotesAndActions.jsx";
import "./MeetingDetailPage.css";

function MeetingDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [meeting, setMeeting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  // Goes up by one when the participants change, so the agenda reloads its presenters
  const [participantsVersion, setParticipantsVersion] = useState(0);

  // Load the meeting whenever the id in the address changes
  useEffect(() => {
    apiRequest("/api/meetings/" + id)
      .then((data) => setMeeting(data.meeting))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function cancelMeeting() {
    if (!window.confirm("Cancel this meeting? The room will be free again.")) return;
    setCancelling(true);
    setActionError("");
    try {
      const data = await apiRequest("/api/meetings/" + id + "/cancel", { method: "PATCH" });
      setMeeting(data.meeting);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return <p>Loading...</p>;
  }

  // 404 (not found) or 403 (not invited): show the server message
  if (error) {
    return (
      <section>
        <Link to="/meetings" className="md-back">
          <ArrowLeft size={14} /> My Meetings
        </Link>
        <p className="md-error">{error}</p>
      </section>
    );
  }

  const isOrganizer = meeting.organizer.id === user.id;
  const isScheduled = meeting.status === "scheduled";
  const hasRoom = meeting.type !== "online";
  const hasPlatform = meeting.type !== "in_person";

  // Invites and answers are possible until the meeting starts,
  // the agenda can be changed by the organizer until the meeting is over
  const hasStarted = new Date(meeting.startTime) <= new Date();
  const isOver = new Date(meeting.endTime) <= new Date();
  const lengthMin = Math.round((new Date(meeting.endTime) - new Date(meeting.startTime)) / 60000);

  return (
    <section>
      <Link to="/meetings" className="md-back">
        <ArrowLeft size={14} /> My Meetings
      </Link>

      <div className="md-head">
        <div>
          <div className="md-title-row">
            <h1>{meeting.title}</h1>
            <span className={"md-badge " + meeting.status}>
              {isScheduled ? "Scheduled" : "Cancelled"}
            </span>
          </div>
          <p className="md-organizer">
            Organized by {isOrganizer ? "you" : meeting.organizer.name}
          </p>
        </div>

        {/* Only the organizer can edit or cancel, and only while the meeting is scheduled */}
        {isOrganizer && isScheduled && (
          <div className="md-actions">
            <button type="button" className="md-button" onClick={() => navigate("/meetings/" + id + "/edit")}>
              <Pencil size={15} /> Edit
            </button>
            <button type="button" className="md-button danger" onClick={cancelMeeting} disabled={cancelling}>
              <XCircle size={15} /> {cancelling ? "Cancelling..." : "Cancel meeting"}
            </button>
          </div>
        )}
      </div>

      {actionError && <p className="md-error">{actionError}</p>}

      <div className="md-grid">
        <div className="md-card">
          <h2>
            <CalendarDays size={14} /> When
          </h2>
          <p className="md-main">{formatDate(meeting.startTime)}</p>
          <p className="md-sub">{formatTimeRange(meeting.startTime, meeting.endTime)}</p>
        </div>

        <div className="md-card">
          <h2>
            <MapPin size={14} /> Where · {TYPE_LABELS[meeting.type]}
          </h2>

          {hasRoom && meeting.room && (
            <>
              <p className="md-main">{meeting.room.name}</p>
              <p className="md-sub">
                {meeting.room.buildingName} · Floor {meeting.room.floorNumber} · {meeting.room.capacity} people
              </p>
            </>
          )}

          {hasPlatform && (
            <>
              <p className={hasRoom ? "md-sub" : "md-main"}>{meeting.platform}</p>
              {meeting.meetingLink ? (
                <a href={meeting.meetingLink} target="_blank" rel="noreferrer" className="md-link">
                  Join meeting <ExternalLink size={13} />
                </a>
              ) : (
                <span className="md-missing">Link not added yet</span>
              )}
            </>
          )}
        </div>
      </div>

      {meeting.briefing && (
        <div className="md-card md-briefing" style={{ marginBottom: 14 }}>
          <h2>Before the meeting</h2>
          <p className="md-text">{meeting.briefing}</p>
        </div>
      )}

      <ParticipantsSection
        meetingId={meeting.id}
        canChange={isOrganizer && isScheduled && !hasStarted}
        canRespond={isScheduled && !hasStarted}
        roomCapacity={meeting.room ? meeting.room.capacity : null}
        onChange={() => setParticipantsVersion((version) => version + 1)}
      />

      <AgendaSection
        meetingId={meeting.id}
        canEdit={isOrganizer && isScheduled && !isOver}
        lengthMin={lengthMin}
        refreshKey={participantsVersion}
      />

      {meeting.description && (
        <div className="md-card" style={{ marginBottom: 14 }}>
          <h2>Description</h2>
          <p className="md-text">{meeting.description}</p>
        </div>
      )}

      {/* Notes and action items: the organizer adds them once the meeting has started */}
      <NotesAndActions
        meeting={meeting}
        canEdit={isOrganizer && isScheduled && hasStarted}
        hasStarted={hasStarted}
        refreshKey={participantsVersion}
      />
    </section>
  );
}

export default MeetingDetailPage;