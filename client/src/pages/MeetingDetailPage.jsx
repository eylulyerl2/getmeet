import { useParams } from "react-router-dom";

function MeetingDetailPage() {
  // Reads the meeting id from the URL, e.g. /meetings/42 -> id = "42"
  const { id } = useParams();

  return (
    <section>
      <h1>Meeting Detail</h1>
      <p>Details of meeting #{id} will be shown here.</p>
    </section>
  );
}

export default MeetingDetailPage;