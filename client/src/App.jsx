import { Routes, Route } from "react-router-dom";

import Layout from "./components/Layout.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";

import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import MeetingsPage from "./pages/MeetingsPage.jsx";
import NewMeetingPage from "./pages/NewMeetingPage.jsx";
import MeetingDetailPage from "./pages/MeetingDetailPage.jsx";
import EditMeetingPage from "./pages/EditMeetingPage.jsx";
import RoomsPage from "./pages/RoomsPage.jsx";
import ActionItemsPage from "./pages/ActionItemsPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import ManageRoomsPage from "./pages/admin/ManageRoomsPage.jsx";
import ManageUsersPage from "./pages/admin/ManageUsersPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";

function App() {
  return (
    <Routes>
      {/* Public pages: shown on their own, without the sidebar */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Everything below needs a logged-in user */}
      <Route element={<ProtectedRoute />}>
        {/* Pages inside the app layout (top bar + sidebar) */}
        <Route element={<Layout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/meetings" element={<MeetingsPage />} />
          <Route path="/meetings/new" element={<NewMeetingPage />} />
          <Route path="/meetings/:id" element={<MeetingDetailPage />} />
          <Route path="/meetings/:id/edit" element={<EditMeetingPage />} />
          <Route path="/rooms" element={<RoomsPage />} />
          <Route path="/action-items" element={<ActionItemsPage />} />
          <Route path="/profile" element={<ProfilePage />} />

          {/* Admin pages: also need the admin role */}
          <Route element={<ProtectedRoute role="admin" />}>
            <Route path="/admin/rooms" element={<ManageRoomsPage />} />
            <Route path="/admin/users" element={<ManageUsersPage />} />
          </Route>
        </Route>
      </Route>

      {/* Any other address */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default App;