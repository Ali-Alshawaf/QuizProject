export default function ContactPage() {
  return (
    <div className="chat-wrap" style={{ minHeight: 'calc(100vh - 60px)', padding: '2rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {/* <div className="card" style={{ maxWidth: 600, padding: '2rem' }}> */}
        <h1 style={{ fontWeight: 800, fontSize: '1.5rem', marginBottom: '1rem', letterSpacing: '-.02em' }}>Contact Us</h1>
        <p style={{ marginBottom: '1rem', color: 'var(--text2)', lineHeight: 1.8 }}>
          Have questions or need support? Reach out to the QuizAI team via email at
          <a href="mailto:support@quizai.example.com" style={{ fontWeight: 600, color: 'var(--accent2)' }}> support@quizai.example.com</a>.
        </p>
        <p style={{ color: 'var(--text2)', lineHeight: 1.8 }}>
          We're always happy to hear feedback and help you get the most out of the
          platform.
        </p>
      </div>
    // </div>
  );
}