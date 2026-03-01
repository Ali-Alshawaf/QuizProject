export default function AboutPage() {
  return (
    <div className="chat-wrap" style={{ minHeight: 'calc(100vh - 60px)', padding: '2rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {/* <div className="card" style={{ maxWidth: 600, padding: '2rem' }}> */}
        <h1 style={{ fontWeight: 800, fontSize: '1.5rem', marginBottom: '1rem', letterSpacing: '-.02em' }}>About QuizAI</h1>
        <p style={{ marginBottom: '1rem', color: 'var(--text2)', lineHeight: 1.8 }}>
          QuizAI is an AI-powered quiz generation platform built to help educators and
          learners create interactive multiple-choice quizzes from text, files, or
          images. The system uses advanced language models to automatically parse
          content and generate questions, making quiz creation fast and simple.
        </p>
        <p style={{ color: 'var(--text2)', lineHeight: 1.8 }}>
          Whether you're preparing for exams or testing knowledge across a subject,
          QuizAI streamlines the process so you can focus on learning.
        </p>
      </div>
    // </div>
  );
}