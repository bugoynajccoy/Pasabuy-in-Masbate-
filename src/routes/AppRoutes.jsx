import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './ProtectedRoute.jsx'
import AdminRoute from './AdminRoute.jsx'
import MainLayout from '../layouts/MainLayout.jsx'
import AdminLayout from '../layouts/AdminLayout.jsx'
import Home from '../pages/user/Home.jsx'
import MobileHome from '../pages/user/MobileHome.jsx'
import Profile from '../pages/user/Profile.jsx'
import Messages from '../pages/user/Messages.jsx'
import Conversation from '../pages/user/Conversation.jsx'
import Notifications from '../pages/user/Notifications.jsx'
import Login from '../pages/auth/Login.jsx'
import Register from '../pages/auth/Register.jsx'
import ForgotPassword from '../pages/auth/ForgotPassword.jsx'
import Terms from '../pages/auth/Terms.jsx'
import AdminDashboard from '../pages/admin/AdminDashboard.jsx'
import * as Local from '../pages/admin/ManagementPages.jsx'
import * as Remote from '../pages/admin/ManagementPagesApi.jsx'
import Payments from '../pages/admin/Payments.jsx'
import Verifications from '../pages/admin/Verifications.jsx'
import AdminHome from '../pages/admin/AdminHome.jsx'
import AdminUsers from '../pages/admin/AdminUsers.jsx'
import AdminPayments from '../pages/admin/AdminPayments.jsx'
import LocalSettings from '../pages/admin/AdminSettings.jsx'
import RemoteSettings from '../pages/admin/AdminSettingsApi.jsx'
import { USE_API } from '../services/config.js'

// With VITE_API_BASE_URL set, the admin tables read and write MongoDB through the API; otherwise they use the localStorage demo data.
const { UserManagement, PostManagement, TransactionManagement, Reports, ActivityLogs } = USE_API ? Remote : Local
const AdminSettings = USE_API ? RemoteSettings : LocalSettings

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/admin/login" element={<Login adminMode />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/terms" element={<Terms />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/mobile" element={<MobileHome />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/messages/chat" element={<Conversation />} />
          <Route path="/notifications" element={<Notifications />} />
        </Route>
      </Route>
      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          {USE_API ? (
            <>
              {/* Real API: three compact tabs. Old addresses still work and land on the right view. */}
              <Route index element={<AdminHome />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="payments" element={<AdminPayments />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="posts" element={<Navigate to="/admin/users?view=posts" replace />} />
              <Route path="reports" element={<Navigate to="/admin/users?view=reported" replace />} />
              <Route path="verifications" element={<Navigate to="/admin/users?view=unverified" replace />} />
              <Route path="transactions" element={<Navigate to="/admin/payments" replace />} />
              <Route path="logs" element={<Navigate to="/admin" replace />} />
            </>
          ) : (
            <>
            <Route index element={<AdminDashboard />} />
            <Route path="users" element={<UserManagement />} />
            <Route path="posts" element={<PostManagement />} />
            <Route path="transactions" element={<TransactionManagement />} />
            <Route path="payments" element={<Payments />} />
            <Route path="verifications" element={<Verifications />} />
            <Route path="reports" element={<Reports />} />
            <Route path="logs" element={<ActivityLogs />} />
            <Route path="settings" element={<AdminSettings />} />
            </>
          )}
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
