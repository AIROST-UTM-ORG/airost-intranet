function HeroMetric({ label, value }) {
  return (
    <div className="dashboard-hero-metric">
      <strong>{value}</strong><span>{label}</span>
    </div>
  );
}

export default HeroMetric;
