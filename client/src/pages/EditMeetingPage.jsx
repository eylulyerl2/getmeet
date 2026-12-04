import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import MeetingForm from "../components/MeetingForm.jsx";
import { apiRequest } from "../api";
import { useAuth } from "../context/auth-context";
import { toDateInput, toTimeInput } from "../utils/dates";

// Meeting from the API -> starting values for the form
function toFormValues(meeting) {
  return {
    title: meeting.title,
    description: meeting.description || "",
    briefing: meeting.briefing || "",
    date: toDateInput(meeting.startTime),
    start: toTimeInput(meeting.startTime),
    end: toTimeInput(meeting.endTime),
    type: meeting.type,
    platform: meeting.platform || "",
    meetingLink: meeting.meetingLink || "",
    roomId: meeting.room ? String(meeting.room.id) : "",
  };
}

function EditMeetingPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [meeting, setMeeting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/api/meetings/" + id)
      .then((data) => setMeeting(data.meeting))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function saveMeeting(values) {
    await apiRequest("/api/meetings/" + id, { method: "PUT", body: values });
    navigate("/meetings/" + id);
  }

  if (loading) {
    return <p>Loading...</p>;
  }

  // The server also checks this; here we only avoid showing a form that cannot be saved
  let problem = error;
  if (!problem && meeting.organizer.id !== user.id) problem = "Only the organizer can edit this meeting.";
  if (!problem && meeting.status === "cancelled") problem = "A cancelled meeting cannot be edited.";

  if (problem) {
    return (
      <section>
        <h1>Edit Meeting</h1>
        <p className="mf-message error" style={{ margin: "16px 0" }}>
          {problem}
        </p>
        <Link to={"/meetings/" + id}>Back to the meeting</Link>
      </section>
    );
  }

  return (
    <section>
      <h1>Edit Meeting</h1>
      <p>Change the details, the time or the room of this meeting.</p>

      <MeetingForm
        initial={toFormValues(meeting)}
        meetingId={meeting.id}
        submitLabel="Save changes"
        onSubmit={saveMeeting}
        onCancel={() => navigate("/meetings/" + id)}
      />
    </section>
  );
}

export default EditMeetingPage;