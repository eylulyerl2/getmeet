import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/auth-context";
import { apiRequest } from "../api";
import "./AuthPages.css";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

function validate(values) {
  const errors = {};

  if (!values.name.trim()) {
    errors.name = "Full name is required.";
  }

  if (!values.email.trim()) {
    errors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(values.email)) {
    errors.email = "Enter a valid email address.";
  }

  if (!values.department) {
    errors.department = "Choose your department.";
  }

  if (values.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

// The server names the field "departmentId", the form names it "department"
function toFormField(serverField) {
  return serverField === "departmentId" ? "department" : serverField;
}

function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();

  const [departments, setDepartments] = useState([]);
  const [departmentsError, setDepartmentsError] = useState("");
  const [values, setValues] = useState({
    name: "",
    email: "",
    department: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Load the department list from the server once, when the page opens
  useEffect(() => {
    apiRequest("/api/departments")
      .then((data) => setDepartments(data.departments))
      .catch(() => setDepartmentsError("Departments could not be loaded. Please refresh the page."));
  }, []);

  // Already logged in: no need to see the register form
  if (user) {
    return <Navigate to="/" replace />;
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setServerError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const newErrors = validate(values);
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSubmitting(true);
    try {
      // confirmPassword is only checked here and is not sent to the server
      await register({
        name: values.name.trim(),
        email: values.email.trim(),
        departmentId: Number(values.department),
        password: values.password,
      });
      navigate("/", { replace: true });
    } catch (error) {
      // Show field errors from the server under the matching inputs
      const fieldErrors = {};
      error.fields.forEach((item) => {
        fieldErrors[toFormField(item.field)] = item.message;
      });
      setErrors(fieldErrors);
      setServerError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="logo-mark">G</div>
          <span className="logo-text">GetMeet</span>
        </div>

        <h1>Create an account</h1>
        <p className="auth-subtitle">Use your company email address</p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className={`field ${errors.name ? "has-error" : ""}`}>
            <label htmlFor="name">Full name</label>
            <input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              value={values.name}
              onChange={handleChange}
            />
            {errors.name && <p className="field-error">{errors.name}</p>}
          </div>

          <div className={`field ${errors.email ? "has-error" : ""}`}>
            <label htmlFor="email">Company email</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={values.email}
              onChange={handleChange}
            />
            {errors.email ? (
              <p className="field-error">{errors.email}</p>
            ) : (
              <p className="field-hint">Only your company's email domain is accepted.</p>
            )}
          </div>

          <div className={`field ${errors.department ? "has-error" : ""}`}>
            <label htmlFor="department">Department</label>
            <select
              id="department"
              name="department"
              value={values.department}
              onChange={handleChange}
            >
              <option value="">Choose a department</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
            {errors.department && <p className="field-error">{errors.department}</p>}
            {departmentsError && <p className="field-error">{departmentsError}</p>}
          </div>

          <div className={`field ${errors.password ? "has-error" : ""}`}>
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              value={values.password}
              onChange={handleChange}
            />
            {errors.password ? (
              <p className="field-error">{errors.password}</p>
            ) : (
              <p className="field-hint">At least {MIN_PASSWORD_LENGTH} characters.</p>
            )}
          </div>

          <div className={`field ${errors.confirmPassword ? "has-error" : ""}`}>
            <label htmlFor="confirmPassword">Confirm password</label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={values.confirmPassword}
              onChange={handleChange}
            />
            {errors.confirmPassword && <p className="field-error">{errors.confirmPassword}</p>}
          </div>

          {serverError && <p className="form-message error">{serverError}</p>}

          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </main>
  );
}

export default RegisterPage;