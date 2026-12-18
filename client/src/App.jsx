import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoadingState from './components/ui/LoadingState';
import AuthModal from './components/AuthModal';
import EmailVerificationModal from './components/EmailVerificationModal';
import EventPopupModal from './components/EventPopupModal';

const HomeLandingPage = lazy(() => import('./pages/HomeLandingPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const StudioPage = lazy(() => import('./pages/StudioPage'));
const ImportQuizPage = lazy(() => import('./pages/ImportQuizPage'));
const PrimaryExamStudioPage = lazy(() => import('./pages/PrimaryExamStudioPage'));
const SecondaryExamStudioPage = lazy(() => import('./pages/SecondaryExamStudioPage'));
const HighSchoolExamStudioPage = lazy(() => import('./pages/HighSchoolExamStudioPage'));
const QuizEditorPage = lazy(() => import('./pages/QuizEditorPage'));
const HostRoomPage = lazy(() => import('./pages/HostRoomPage'));
const PlayRoomPage = lazy(() => import('./pages/PlayRoomPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <LoadingState label="Đang tải AI Quiz Studio Pro..." className="min-h-screen" />;
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/?auth=login&next=${next}`} replace />;
  }
  return children;
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <LoadingState label="Đang xác thực quyền Quản trị..." className="min-h-screen" />;
  }
  if (!user) return <Navigate to="/?auth=login&next=%2Fadmin" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<LoadingState label="Đang mở AI Quiz Studio Pro..." className="min-h-screen" />}>
          <Routes>
            <Route path="/" element={<HomeLandingPage />} />
            <Route path="/home" element={<Navigate to="/" replace />} />
            <Route path="/login" element={<Navigate to="/?auth=login" replace />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/studio"
              element={
                <ProtectedRoute>
                  <StudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/import"
              element={
                <ProtectedRoute>
                  <ImportQuizPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/primary-studio"
              element={
                <ProtectedRoute>
                  <PrimaryExamStudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/primary-studio/:id"
              element={
                <ProtectedRoute>
                  <PrimaryExamStudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/secondary-studio"
              element={
                <ProtectedRoute>
                  <SecondaryExamStudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/secondary-studio/:id"
              element={
                <ProtectedRoute>
                  <SecondaryExamStudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/highschool-studio"
              element={
                <ProtectedRoute>
                  <HighSchoolExamStudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/highschool-studio/:id"
              element={
                <ProtectedRoute>
                  <HighSchoolExamStudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/quizzes/:id/edit"
              element={
                <ProtectedRoute>
                  <QuizEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/host/:roomCode"
              element={
                <ProtectedRoute>
                  <HostRoomPage />
                </ProtectedRoute>
              }
            />
            <Route path="/play/:roomCode" element={<PlayRoomPage />} />
            <Route
              path="/account"
              element={
                <ProtectedRoute>
                  <AccountPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <AdminDashboardPage />
                </AdminRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <AuthModal />
        <EmailVerificationModal />
        <EventPopupModal />
      </BrowserRouter>
    </AuthProvider>
  );
}
