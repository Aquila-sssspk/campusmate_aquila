import { Navigate, Route, Routes } from "react-router-dom";

import AppLayout from "./components/layout/AppLayout";
import ProtectedRoute from "./components/routing/ProtectedRoute";
import RoleRoute from "./components/routing/RoleRoute";
import { ROLES } from "./constants/options";
import { useAuth } from "./context/AuthContext";

import LoginPage from "./pages/auth/LoginPage";
import NotFoundPage from "./pages/shared/NotFoundPage";
import ProfilePage from "./pages/shared/ProfilePage";

import AnnouncementDetailPage from "./pages/student/AnnouncementDetailPage";
import AnnouncementsPage from "./pages/student/AnnouncementsPage";
import DashboardPage from "./pages/student/DashboardPage";
import HelpPage from "./pages/student/HelpPage";
import InquiryDetailPage from "./pages/student/InquiryDetailPage";
import MyInquiriesPage from "./pages/student/MyInquiriesPage";
import SubmitInquiryPage from "./pages/student/SubmitInquiryPage";

import AnnouncementFormPage from "./pages/staff/AnnouncementFormPage";
import ManageAnnouncementsPage from "./pages/staff/ManageAnnouncementsPage";
import ManageInquiriesPage from "./pages/staff/ManageInquiriesPage";
import StaffDashboardPage from "./pages/staff/StaffDashboardPage";
import StaffInquiryDetailPage from "./pages/staff/StaffInquiryDetailPage";

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user?.role === ROLES.STAFF ? "/staff" : "/dashboard"} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<HomeRedirect />} />
          <Route path="profile" element={<ProfilePage />} />

          {/* Student portal */}
          <Route element={<RoleRoute role={ROLES.STUDENT} />}>
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="announcements" element={<AnnouncementsPage />} />
            <Route path="announcements/:id" element={<AnnouncementDetailPage />} />
            <Route path="inquiries" element={<MyInquiriesPage />} />
            <Route path="inquiries/new" element={<SubmitInquiryPage />} />
            <Route path="inquiries/:id" element={<InquiryDetailPage />} />
            <Route path="help" element={<HelpPage />} />
          </Route>

          {/* Staff portal */}
          <Route path="staff" element={<RoleRoute role={ROLES.STAFF} />}>
            <Route index element={<StaffDashboardPage />} />
            <Route path="announcements" element={<ManageAnnouncementsPage />} />
            <Route path="announcements/new" element={<AnnouncementFormPage />} />
            <Route path="announcements/:id/edit" element={<AnnouncementFormPage />} />
            <Route path="inquiries" element={<ManageInquiriesPage />} />
            <Route path="inquiries/:id" element={<StaffInquiryDetailPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
