import { NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  CalendarDays,
  CirclePlus,
  Building2,
  SquareCheckBig,
  User,
  ShieldCheck,
  Users,
} from "lucide-react";
import "./Layout.css";

// Temporary user until login is connected to the backend.
// Change role to "employee" to see the sidebar without the Admin links.
const currentUser = { name: "Eylül Yerli", role: "admin" };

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

// "Eylül Yerli" -> "EY"
function getInitials(name) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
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
  const isAdmin = currentUser.role === "admin";

  return (
    <div className="layout">
      <header className="topbar">
        <div className="logo">
          <div className="logo-mark">G</div>
          <span className="logo-text">GetMeet</span>
        </div>

        <div className="user">
          <div className="avatar">{getInitials(currentUser.name)}</div>
          <div>
            <div className="user-name">{currentUser.name}</div>
            <div className="user-role">{isAdmin ? "Admin" : "Employee"}</div>
          </div>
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