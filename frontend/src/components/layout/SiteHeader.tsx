import "./../../styles/header.css";

function SiteHeader() {
  return (
    <header className="site-header">
      <div className="header-container">
        <a href="/" className="site-logo">
          BALANCE
        </a>

        <nav className="header-nav" aria-label="Main navigation">
          <a href="/">Home</a>
          <a href="#how-it-works">How It Works</a>
          <a href="#features">Features</a>
          <a href="#interactive-demo">AI Assistant</a>
        </nav>

        <div className="header-actions">
          <a href="/login" className="header-login">
            Login
          </a>

          <a href="/signup" className="header-cta">
            Get Started
          </a>
        </div>
      </div>
    </header>
  );
}

export default SiteHeader;
