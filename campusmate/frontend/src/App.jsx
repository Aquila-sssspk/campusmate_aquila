import { Navigate, Route, Routes } from "react-router-dom";

import AppLayout from "./components/layout/AppLayout";
import ProtectedRoute from "./components/routing/ProtectedRoute";
import RoleRoute from "./components/routing/RoleRoute";
import { homePathFor } from "./constants/options";
import { useAuth } from "./context/AuthContext";
import { UnreadProvider } from "./context/UnreadContext";

import LoginPage from "./pages/auth/LoginPage";
import SignupPage from "./pages/auth/SignupPage";
import NotFoundPage from "./pages/shared/NotFoundPage";
import FaqPage from "./pages/shared/FaqPage";
import ProfilePage from "./pages/shared/ProfilePage";

import AnnouncementDetailPage from "./pages/student/AnnouncementDetailPage";
import FeedPage from "./pages/student/FeedPage";
import NoticesPage from "./pages/student/NoticesPage";
import NotificationsPage from "./pages/student/NotificationsPage";
import SavedPage from "./pages/student/SavedPage";

import AnnouncementFormPage from "./pages/staff/AnnouncementFormPage";
import ModerationPage from "./pages/staff/ModerationPage";
import ResponsesPage from "./pages/staff/ResponsesPage";
import SendNoticePage from "./pages/staff/SendNoticePage";
import StaffDashboardPage from "./pages/staff/StaffDashboardPage";

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={homePathFor(user)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      <Route element={<ProtectedRoute />}>
        <Route
          element={
            <UnreadProvider>
              <AppLayout />
            </UnreadProvider>
          }
        >
          <Route index element={<HomeRedirect />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="faq" element={<FaqPage />} />
          {/* Detail page is shared: students read it, staff use it as preview. */}
          <Route path="announcements/:id" element={<AnnouncementDetailPage />} />

          {/* Student */}
          <Route element={<RoleRoute role="student" />}>
            <Route path="feed" element={<FeedPage />} />
            <Route path="saved" element={<SavedPage />} />
            <Route path="notices" element={<NoticesPage />} />
          </Route>

          {/* Staff and admin */}
          <Route path="staff" element={<RoleRoute role="publisher" />}>
            <Route index element={<StaffDashboardPage />} />
            <Route path="announcements/new" element={<AnnouncementFormPage />} />
            <Route path="announcements/:id/edit" element={<AnnouncementFormPage />} />
            <Route path="announcements/:id/responses" element={<ResponsesPage />} />
            <Route path="notices" element={<SendNoticePage />} />
            <Route element={<RoleRoute role="admin" />}>
              <Route path="moderation" element={<ModerationPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
