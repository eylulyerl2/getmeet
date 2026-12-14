import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { apiRequest } from "../../api";
import { useAuth } from "../../context/auth-context";
import "./ManageUsersPage.css";

// Manage Users (proposal 4.4): admins see every user and change their role and department.
// A change is saved as soon as a new value is chosen.
function ManageUsersPage() {
  const { user: me } = useAuth();

  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState(null);
  const [savedId, setSavedId] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    Promise.all([apiRequest("/api/admin/users"), apiRequest("/api/departments")])
      .then(([userData, departmentData]) => {
        setUsers(userData.users);
        setDepartments(departmentData.departments);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function saveUser(person, changes) {
    setSavingId(person.id);
    setSavedId(null);
    setError("");
    try {
      const data = await apiRequest("/api/admin/users/" + person.id, {
        method: "PUT",
        body: { role: person.role, departmentId: person.departmentId, ...changes },
      });
      setUsers((prev) => prev.map((item) => (item.id === person.id ? data.user : item)));
      setSavedId(person.id);
    } catch (err) {
      setError(person.name + ": " + err.message);
    } finally {
      setSavingId(null);
    }
  }

  // Filter by name or email
  const text = search.trim().toLowerCase();
  const shown = users.filter(
    (person) => !text || person.name.toLowerCase().includes(text) || person.email.toLowerCase().includes(text)
  );

  return (
    <section>
      <div className="mu-head">
        <div>
          <h1>Manage Users</h1>
          <p>Change a user's role or department. Changes are saved right away.</p>
        </div>
        <input
          className="mu-search"
          placeholder="Search by name or email"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {error && <p className="mu-error">{error}</p>}
      {loading && <p className="mu-empty">Loading...</p>}

      {!loading && (
        <div className="mu-card">
          <table className="mu-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Department</th>
                <th>Role</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((person) => {
                const isMe = person.id === me.id;
                return (
                  <tr key={person.id}>
                    <td className="mu-name">
                      {person.name}
                      {isMe && <span className="mu-you">you</span>}
                    </td>
                    <td className="mu-email">{person.email}</td>
                    <td>
                      <select
                        value={person.departmentId || ""}
                        disabled={savingId === person.id}
                        onChange={(event) =>
                          saveUser(person, { departmentId: Number(event.target.value) })
                        }
                        aria-label={"Department of " + person.name}
                      >
                        {!person.departmentId && <option value="">No department</option>}
                        {departments.map((department) => (
                          <option key={department.id} value={department.id}>
                            {department.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {/* An admin cannot remove their own admin role */}
                      <select
                        value={person.role}
                        disabled={isMe || savingId === person.id}
                        onChange={(event) => saveUser(person, { role: event.target.value })}
                        aria-label={"Role of " + person.name}
                      >
                        <option value="employee">Employee</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="mu-status">
                      {savedId === person.id && (
                        <span className="mu-saved">
                          <Check size={14} /> Saved
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 && <p className="mu-empty">No users found.</p>}
        </div>
      )}
    </section>
  );
}

export default ManageUsersPage;