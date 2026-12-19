import { FiArrowRight } from "react-icons/fi";
import { Link } from "react-router-dom";

function HeroMetric({ label, value, to }) {
  return (
    <Link className="dashboard-hero-metric" to={to}>
      <strong>{value}</strong><span>{label}</span><FiArrowRight aria-hidden="true" />
    </Link>
  );
}

export default HeroMetric;
