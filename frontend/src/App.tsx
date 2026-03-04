import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LangProvider }          from './context/LangContext';
import { Navbar }                from './components/Navbar';
// import { Footer }                from './components/Footer';
import ChatPage                  from './pages/ChatPage';
import AboutPage                 from './pages/AboutPage';
import ContactPage               from './pages/ContactPage';
import QuizzesPage               from './pages/QuizzesPage';
import QuizPage                  from './pages/QuizPage';
import QuizEditorPage            from './pages/QuizEditorPage';
import QuizDetailsPage           from './pages/QuizDetailsPage';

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
  const isFullscreen = FULLSCREEN_ROUTES.some(r => location.pathname.startsWith(r));

  return (
    <div className="app-shell">
      <Navbar />

      {/* main-content scrolls; footer sits inside so it's always at bottom of content */}
      <div className="main-content" style={{ minHeight: isFullscreen ? '100vh' : 'calc(100vh - 60px)' }}>
        <div className="page-body">
          <Routes>
            <Route path="/"                  element={<ChatPage />} />
            <Route path="/about"             element={<AboutPage />} />
            <Route path="/contact"           element={<ContactPage />} />
            <Route path="/quizzes"           element={<PrivateRoute><QuizzesPage /></PrivateRoute>} />
            <Route path="/quiz/edit/:id"     element={<PrivateRoute><QuizEditorPage /></PrivateRoute>} />
            <Route path="/quiz/details/:id"  element={<PrivateRoute><QuizDetailsPage /></PrivateRoute>} />
            <Route path="/quiz/:id"          element={<PrivateRoute><QuizPage /></PrivateRoute>} />
            <Route path="*"                  element={<Navigate to="/" replace />} />
          </Routes>
        </div>

        {/* Footer only on non-fullscreen pages */}
        {/* {!isFullscreen && <Footer />} */}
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
