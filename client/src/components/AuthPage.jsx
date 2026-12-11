import { BookOpen } from "lucide-react";

export default function AuthPage({ children }) {
  return (
    <main className="auth-page">
      <section className="auth-art">
        <a className="brand" href="/">
          <span className="brand-mark"><BookOpen size={19} /></span>
          <span>Between Pages</span>
        </a>
        <div className="auth-quote">
          <h1>A little more room for the stories you love.</h1>
          <p>Keep your reading life in one thoughtful place. Find your next favorite, pick up where you left off, and celebrate every finished page.</p>
        </div>
        <div className="auth-art-footer">A home for every book in your life.</div>
      </section>
      <section className="auth-panel">{children}</section>
    </main>
  );
}
