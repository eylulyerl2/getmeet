import { useState } from "react";
import { Link } from "react-router-dom";
import "./AuthPages.css";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

// Temporary list until departments come from the server
const DEPARTMENTS = ["Sales", "Marketing", "Finance", "Product", "Human Resources", "IT"];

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

function RegisterPage() {
  const [values, setValues] = useState({
    name: "",
    email: "",
    department: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  function handleSubmit(event) {
    event.preventDefault();

    const newErrors = validate(values);
    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      setMessage("");
      return;
    }

    // TODO: send name, email, department and password to POST /api/auth/register
    // (confirmPassword is only checked here and is not sent to the server)
    setMessage("The form is valid. Registration will work when the server is connected.");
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
              {DEPARTMENTS.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
            {errors.department && <p className="field-error">{errors.department}</p>}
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

          {message && <p className="form-message info">{message}</p>}

          <button type="submit" className="btn-primary">
            Create account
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