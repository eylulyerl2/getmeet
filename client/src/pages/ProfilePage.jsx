import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { useAuth } from "../context/auth-context";
import "./ProfilePage.css";

const MIN_PASSWORD_LENGTH = 8;
const EMPTY_PASSWORDS = { currentPassword: "", newPassword: "", confirmPassword: "" };

// Turns the server's field errors into { field: message }
function fieldErrorsOf(error) {
  const result = {};
  (error.fields || []).forEach((item) => {
    result[item.field] = item.message;
  });
  return result;
}

// Profile (proposal 3.1 and 4.4): change name and department, and change the password
function ProfilePage() {
  const { user, updateUser } = useAuth();

  // ---------- Name and department ----------
  const [departments, setDepartments] = useState([]);
  const [profile, setProfile] = useState({ name: user.name, departmentId: String(user.departmentId || "") });
  const [profileErrors, setProfileErrors] = useState({});
  const [profileMessage, setProfileMessage] = useState(null); // { type: "ok" | "error", text }
  const [savingProfile, setSavingProfile] = useState(false);

  // ---------- Password ----------
  const [passwords, setPasswords] = useState(EMPTY_PASSWORDS);
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordMessage, setPasswordMessage] = useState(null);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    apiRequest("/api/departments")
      .then((data) => setDepartments(data.departments))
      .catch(() => setDepartments([]));
  }, []);

  function changeProfile(event) {
    const { name, value } = event.target;
    setProfile((prev) => ({ ...prev, [name]: value }));
    setProfileErrors((prev) => ({ ...prev, [name]: undefined }));
    setProfileMessage(null);
  }

  function changePassword(event) {
    const { name, value } = event.target;
    setPasswords((prev) => ({ ...prev, [name]: value }));
    setPasswordErrors((prev) => ({ ...prev, [name]: undefined }));
    setPasswordMessage(null);
  }

  async function saveProfile(event) {
    event.preventDefault();
    const errors = {};
    if (!profile.name.trim()) errors.name = "Full name is required.";
    if (!profile.departmentId) errors.departmentId = "Choose your department.";
    setProfileErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSavingProfile(true);
    try {
      const data = await apiRequest("/api/auth/me", {
        method: "PUT",
        body: { name: profile.name.trim(), departmentId: Number(profile.departmentId) },
      });
      updateUser(data.user); // the header shows the new name right away
      setProfile({ name: data.user.name, departmentId: String(data.user.departmentId) });
      setProfileMessage({ type: "ok", text: "Your profile has been saved." });
    } catch (error) {
      // Field errors are shown under their fields; other errors at the bottom
      const fields = fieldErrorsOf(error);
      setProfileErrors(fields);
      setProfileMessage(Object.keys(fields).length > 0 ? null : { type: "error", text: error.message });
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    const errors = {};
    if (!passwords.currentPassword) errors.currentPassword = "Enter your current password.";
    if (passwords.newPassword.length < MIN_PASSWORD_LENGTH) {
      errors.newPassword = "The new password must be at least " + MIN_PASSWORD_LENGTH + " characters.";
    }
    if (passwords.confirmPassword !== passwords.newPassword) {
      errors.confirmPassword = "The passwords do not match.";
    }
    setPasswordErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSavingPassword(true);
    try {
      const data = await apiRequest("/api/auth/password", {
        method: "PUT",
        body: { currentPassword: passwords.currentPassword, newPassword: passwords.newPassword },
      });
      setPasswords(EMPTY_PASSWORDS);
      setPasswordMessage({ type: "ok", text: data.message });
    } catch (error) {
      const fields = fieldErrorsOf(error);
      setPasswordErrors(fields);
      setPasswordMessage(Object.keys(fields).length > 0 ? null : { type: "error", text: error.message });
    } finally {
      setSavingPassword(false);
    }
  }

  function fieldClass(errors, name) {
    return errors[name] ? "pf-field has-error" : "pf-field";
  }

  return (
    <section>
      <div className="pf-head">
        <h1>Profile</h1>
        <p>Your account details and password.</p>
      </div>

      <div className="pf-grid">
        {/* ---------- Account ---------- */}
        <form className="pf-card" onSubmit={saveProfile} noValidate>
          <h2>Account</h2>

          <div className={fieldClass(profileErrors, "name")}>
            <label htmlFor="name">Full name</label>
            <input id="name" name="name" value={profile.name} onChange={changeProfile} />
            {profileErrors.name && <p className="pf-error">{profileErrors.name}</p>}
          </div>

          <div className={fieldClass(profileErrors, "departmentId")}>
            <label htmlFor="departmentId">Department</label>
            <select id="departmentId" name="departmentId" value={profile.departmentId} onChange={changeProfile}>
              <option value="">Choose your department</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
            {profileErrors.departmentId && <p className="pf-error">{profileErrors.departmentId}</p>}
          </div>

          {/* Email and role are shown but cannot be changed here */}
          <div className="pf-field">
            <label>Email</label>
            <p className="pf-readonly">{user.email}</p>
          </div>
          <div className="pf-field">
            <label>Role</label>
            <p className="pf-readonly">{user.role === "admin" ? "Admin" : "Employee"}</p>
          </div>

          {profileMessage && <p className={"pf-message " + profileMessage.type}>{profileMessage.text}</p>}
          <button type="submit" className="pf-button" disabled={savingProfile}>
            {savingProfile ? "Saving..." : "Save changes"}
          </button>
        </form>

        {/* ---------- Password ---------- */}
        <form className="pf-card" onSubmit={savePassword} noValidate>
          <h2>Change password</h2>

          <div className={fieldClass(passwordErrors, "currentPassword")}>
            <label htmlFor="currentPassword">Current password</label>
            <input
              id="currentPassword"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              value={passwords.currentPassword}
              onChange={changePassword}
            />
            {passwordErrors.currentPassword && <p className="pf-error">{passwordErrors.currentPassword}</p>}
          </div>

          <div className={fieldClass(passwordErrors, "newPassword")}>
            <label htmlFor="newPassword">New password</label>
            <input
              id="newPassword"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              value={passwords.newPassword}
              onChange={changePassword}
            />
            {passwordErrors.newPassword ? (
              <p className="pf-error">{passwordErrors.newPassword}</p>
            ) : (
              <p className="pf-hint">At least {MIN_PASSWORD_LENGTH} characters.</p>
            )}
          </div>

          <div className={fieldClass(passwordErrors, "confirmPassword")}>
            <label htmlFor="confirmPassword">Repeat the new password</label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={passwords.confirmPassword}
              onChange={changePassword}
            />
            {passwordErrors.confirmPassword && <p className="pf-error">{passwordErrors.confirmPassword}</p>}
          </div>

          {passwordMessage && <p className={"pf-message " + passwordMessage.type}>{passwordMessage.text}</p>}
          <button type="submit" className="pf-button" disabled={savingPassword}>
            {savingPassword ? "Saving..." : "Change password"}
          </button>
        </form>
      </div>
    </section>
  );
}

export default ProfilePage;