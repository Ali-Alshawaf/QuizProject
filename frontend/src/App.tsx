import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LangProvider } from './context/LangContext';
import { Navbar }         from './components/Navbar';
import LoginPage          from './pages/LoginPage';
import RegisterPage       from './pages/RegisterPage';
import ChatPage           from './pages/ChatPage';
import QuizzesPage        from './pages/QuizzesPage';
import QuizPage           from './pages/QuizPage';
import QuizEditorPage     from './pages/QuizEditorPage';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

function AppRoutes() {
  return (
    <div className="app-shell">
      <Navbar />
      <div className="main-content">
        <Routes>
          {/* Public routes */}
          <Route path="/"          element={<ChatPage />} />
          <Route path="/login"     element={<LoginPage />} />
          <Route path="/register"  element={<RegisterPage />} />

          {/* Alias /chat → same ChatPage */}
          <Route path="/chat"      element={<ChatPage />} />

          {/* Private routes */}
          <Route path="/quizzes"   element={<PrivateRoute><QuizzesPage /></PrivateRoute>} />
          <Route path="/quiz/edit/:id" element={<PrivateRoute><QuizEditorPage /></PrivateRoute>} />
          <Route path="/quiz/:id"  element={<PrivateRoute><QuizPage /></PrivateRoute>} />

          {/* Catch all */}
          <Route path="*"          element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <LangProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </LangProvider>
    </BrowserRouter>
  );
}
