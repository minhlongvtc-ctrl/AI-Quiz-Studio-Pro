import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import StudioPage from './pages/StudioPage';
import ImportQuizPage from './pages/ImportQuizPage';
import PrimaryExamStudioPage from './pages/PrimaryExamStudioPage';
import QuizEditorPage from './pages/QuizEditorPage';
import HostRoomPage from './pages/HostRoomPage';
import PlayRoomPage from './pages/PlayRoomPage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-bold text-slate-500">
        Đang tải AI Quiz Studio...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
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
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
