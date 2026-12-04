import { useNavigate } from "react-router-dom";
import MeetingForm from "../components/MeetingForm.jsx";
import { apiRequest } from "../api";

const EMPTY_MEETING = {
  title: "",
  description: "",
  briefing: "",
  date: "",
  start: "",
  end: "",
  type: "online",
  platform: "",
  meetingLink: "",
  roomId: "",
};

function NewMeetingPage() {
  const navigate = useNavigate();

  // Called by the form with clean values; errors are shown by the form itself
  async function createMeeting(meeting) {
    const data = await apiRequest("/api/meetings", { method: "POST", body: meeting });
    navigate("/meetings/" + data.meeting.id);
  }

  return (
    <section>
      <h1>New Meeting</h1>
      <p>Plan a meeting and book a free room if you need one.</p>

      <MeetingForm
        initial={EMPTY_MEETING}
        submitLabel="Create meeting"
        onSubmit={createMeeting}
        onCancel={() => navigate("/meetings")}
      />
    </section>
  );
}

export default NewMeetingPage;