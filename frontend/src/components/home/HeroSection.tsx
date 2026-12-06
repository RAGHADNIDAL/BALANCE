
import "../../styles/hero.css";

function HeroSection() {
  return (
    <section className="hero-section">
      <div className="hero-container">

        <div className="hero-content">
          <span className="hero-label">
            ● Intelligent Culinary Health
          </span>

          <h1>
            Eat Smarter.
            <br />
            Live Better.
            <br />
            <em>Find Your Balance.</em>
          </h1>

          <p className="hero-description">
            Your conversational nutrition companion.
            Discover personalized meal suggestions,
            customize your choices, and explore
            food through an intelligent AI assistant.
          </p>

          <div className="hero-buttons">
            <a href="/signup" className="btn-primary">
              Get Started →
            </a>

            <a href="#interactive-demo" className="btn-secondary">
              ✨ Explore AI Assistant
            </a>
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-image-ring">
            <img
              src="/images/hero-meal.jpg"
              alt="A colorful healthy meal bowl"
              className="hero-image"
            />
          </div>

          <div className="hero-floating-card hero-card-top">
            🌿 Personalized Meal Ideas
          </div>

          <div className="hero-floating-card hero-card-right">
            Nutrition Details
          </div>

          <div className="hero-floating-card hero-card-bottom">
            ✨ Customize Your Meal
          </div>
        </div>

      </div>
    </section>
  );
}

export default HeroSection;
