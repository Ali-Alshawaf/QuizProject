import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LangProvider } from './context/LangContext';
import { Navbar }         from './components/Navbar';
import ChatPage           from './pages/ChatPage';
import AboutPage          from './pages/AboutPage';
import ContactPage        from './pages/ContactPage';
import QuizzesPage        from './pages/QuizzesPage';
import QuizPage           from './pages/QuizPage';
import QuizEditorPage     from './pages/QuizEditorPage';
import QuizDetailsPage     from './pages/QuizDetailsPage';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <>{children}</>;
  // open login modal and redirect to home
  window.dispatchEvent(new CustomEvent('open-login'));
  return <Navigate to="/" replace />;
}

function AppRoutes() {
  return (
    <div className="app-shell">
      <Navbar />
      <div className="main-content">
        <Routes>
          {/* Public routes */}
          <Route path="/"          element={<ChatPage />} />
          <Route path="/about"     element={<AboutPage />} />
          <Route path="/contact"   element={<ContactPage />} />

          {/* Alias /chat → same ChatPage */}
          {/* <Route path="/chat"      element={<ChatPage />} /> */}

          {/* Private routes */}
          <Route path="/quizzes"   element={<PrivateRoute><QuizzesPage /></PrivateRoute>} />
          <Route path="/quiz/edit/:id" element={<PrivateRoute><QuizEditorPage /></PrivateRoute>} />
          <Route path="/quiz/details/:id" element={<PrivateRoute><QuizDetailsPage /></PrivateRoute>} />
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
