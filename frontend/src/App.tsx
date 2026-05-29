import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LangProvider }          from './context/LangContext';
import { ThemeProvider }         from './context/ThemeContext';
import { Navbar }                from './components/Navbar';
import { Footer }                from './components/Footer';
import LoginModal                from './components/LoginModal';
import RegisterModal             from './components/RegisterModal';
import ChatPage                  from './pages/ChatPage';
import AboutPage                 from './pages/AboutPage';
import ContactPage               from './pages/ContactPage';
import QuizzesPage               from './pages/QuizzesPage';
import QuizPage                  from './pages/QuizPage';
import QuizEditorPage            from './pages/QuizEditorPage';
import QuizDetailsPage           from './pages/QuizDetailsPage';
import PdfSplitPage              from './pages/PdfSplitPage';
import StepModeLandingPage       from './pages/StepModeLandingPage';
import StepExamSetupPage         from './pages/StepExamSetupPage';
import StepExamPage              from './pages/StepExamPage';
import StepResultsPage           from './pages/StepResultsPage';
import CommunityPage             from './pages/CommunityPage';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <>{children}</>;
  window.dispatchEvent(new CustomEvent('open-login'));
  return <Navigate to="/" replace />;
}

// Pages that take the full viewport height (no footer, no scroll chrome)
const FULLSCREEN_ROUTES = ['/quiz/'];

function AppRoutes() {
  const location = useLocation();
  // Only hide header/footer for quiz taking (/quiz/:id or /step/exam/:id), not for edit/details/results pages
  const isFullscreen = !!(
    location.pathname.match(/^\/quiz\/\d+$/) ||
    location.pathname.match(/^\/step\/exam\/\d+$/)
  );

  const [showLogin, setShowLogin] = useState(false);
  const [showRegister, setShowRegister] = useState(false);

  useEffect(() => {
    const openLogin = () => setShowLogin(true);
    const openRegister = () => setShowRegister(true);
    window.addEventListener('open-login', openLogin as any);
    window.addEventListener('open-register', openRegister as any);
    return () => {
      window.removeEventListener('open-login', openLogin as any);
      window.removeEventListener('open-register', openRegister as any);
    };
  }, []);

  return (
    <div className="app-shell">
      {/* Navbar only on non-fullscreen pages */}
      {!isFullscreen && <Navbar />}
      <LoginModal isOpen={showLogin} onClose={() => setShowLogin(false)} />
      <RegisterModal isOpen={showRegister} onClose={() => setShowRegister(false)} />

      {/* main-content scrolls; footer sits inside so it's always at bottom of content */}
      <div className="main-content" style={{ minHeight: isFullscreen ? '100vh' : 'calc(100vh - 60px)' }}>
        <div className="page-body">
          <Routes>
            <Route path="/"                       element={<ChatPage />} />
            <Route path="/about"                  element={<AboutPage />} />
            <Route path="/contact"                element={<ContactPage />} />
            <Route path="/pdf-split"              element={<PdfSplitPage />} />
            <Route path="/quizzes"                element={<PrivateRoute><QuizzesPage /></PrivateRoute>} />
            <Route path="/quiz/edit/:id"          element={<PrivateRoute><QuizEditorPage /></PrivateRoute>} />
            <Route path="/quiz/details/:id"       element={<QuizDetailsPage />} />
            <Route path="/quiz/:id"               element={<PrivateRoute><QuizPage /></PrivateRoute>} />
            {/* ── STEP Mode Routes ── */}
            <Route path="/community"              element={<CommunityPage />} />
            <Route path="/step"                   element={<StepModeLandingPage />} />
            <Route path="/step/setup"             element={<PrivateRoute><StepExamSetupPage /></PrivateRoute>} />
            <Route path="/step/exam/:id"          element={<PrivateRoute><StepExamPage /></PrivateRoute>} />
            <Route path="/step/results/:attemptId" element={<PrivateRoute><StepResultsPage /></PrivateRoute>} />
            <Route path="*"                       element={<Navigate to="/" replace />} />
          </Routes>
        </div>

        {/* Footer only on non-fullscreen pages */}
        {!isFullscreen && <Footer />}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <LangProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </LangProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}