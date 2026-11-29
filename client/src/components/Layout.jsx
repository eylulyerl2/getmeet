import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  CalendarDays,
  CirclePlus,
  Building2,
  SquareCheckBig,
  User,
  ShieldCheck,
  Users,
  LogOut,
} from "lucide-react";
import { useAuth } from "../context/auth-context";
import "./Layout.css";

const employeeLinks = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/meetings", label: "My Meetings", icon: CalendarDays, end: true },
  { to: "/meetings/new", label: "New Meeting", icon: CirclePlus },
  { to: "/rooms", label: "Rooms", icon: Building2 },
  { to: "/action-items", label: "My Action Items", icon: SquareCheckBig },
  { to: "/profile", label: "Profile", icon: User },
];

const adminLinks = [
  { to: "/admin/rooms", label: "Manage Rooms", icon: ShieldCheck },
  { to: "/admin/users", label: "Manage Users", icon: Users },
];

// "Eylül Yerli" -> "EY" (at most two letters)
function getInitials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function SidebarLink({ link }) {
  const Icon = link.icon;
  return (
    <NavLink to={link.to} end={link.end} className="nav-item">
      <Icon size={18} />
      {link.label}
    </NavLink>
  );
}

function Layout() {
  // ProtectedRoute only shows this layout when a user is logged in,
  // so "user" is always available here.
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user.role === "admin";

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="layout">
      <header className="topbar">
        <div className="logo">
          <div className="logo-mark">G</div>
          <span className="logo-text">GetMeet</span>
        </div>

        <div className="user">
          <div className="avatar">{getInitials(user.name)}</div>
          <div>
            <div className="user-name">{user.name}</div>
            <div className="user-role">
              {isAdmin ? "Admin" : "Employee"}
              {user.departmentName ? " · " + user.departmentName : ""}
            </div>
          </div>
          <button type="button" className="logout-btn" onClick={handleLogout} title="Log out">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <nav className="sidebar">
        {employeeLinks.map((link) => (
          <SidebarLink key={link.to} link={link} />
        ))}

        {isAdmin && (
          <>
            <div className="nav-section">Admin</div>
            {adminLinks.map((link) => (
              <SidebarLink key={link.to} link={link} />
            ))}
          </>
        )}
      </nav>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}

export default Layout;