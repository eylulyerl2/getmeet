import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { ACTION_STATUSES } from "../utils/meetings";
import ActionItemList from "../components/ActionItemList.jsx";
import "./ActionItemsPage.css";

// My Action Items (proposal 4.4): tasks assigned to me across all meetings, grouped by status
function ActionItemsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    apiRequest("/api/action-items")
      .then((data) => setItems(data.actionItems))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // These are my own tasks, so I can always change their status
  async function changeStatus(item, status) {
    setBusyId(item.id);
    setError("");
    try {
      await apiRequest("/api/meetings/" + item.meeting.id + "/actions/" + item.id, {
        method: "PUT",
        body: { status },
      });
      // The task moves to its new group
      setItems((prev) => prev.map((task) => (task.id === item.id ? { ...task, status } : task)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section>
      <div className="ap-head">
        <h1>My Action Items</h1>
        <p>Tasks assigned to you in your meetings. Change the status as you work on them.</p>
      </div>

      {error && <p className="ap-error">{error}</p>}
      {loading && <p className="ap-empty">Loading...</p>}

      {!loading && items.length === 0 && !error && (
        <p className="ap-empty">You have no action items. Tasks assigned to you in a meeting will appear here.</p>
      )}

      {!loading && items.length > 0 && (
        <div className="ap-groups">
          {ACTION_STATUSES.map((status) => {
            const group = items.filter((item) => item.status === status.value);
            return (
              <div key={status.value} className="ap-card">
                <h2>
                  {status.label} <span className="ap-count">{group.length}</span>
                </h2>
                <ActionItemList
                  items={group}
                  canChangeStatus={() => true}
                  onStatusChange={changeStatus}
                  showMeeting
                  busyId={busyId}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default ActionItemsPage;