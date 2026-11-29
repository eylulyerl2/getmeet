import { Link } from "react-router-dom";

function NotFoundPage() {
  return (
    <main style={{ padding: 40 }}>
      <h1>Page not found</h1>
      <p>
        The page you are looking for does not exist. <Link to="/">Go to the dashboard</Link>
      </p>
    </main>
  );
}

export default NotFoundPage;