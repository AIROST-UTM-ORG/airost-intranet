import { FiArrowRight } from "react-icons/fi";
import { Link } from "react-router-dom";

function DashboardSection({ title, description, to, linkLabel, children, className = "", badge, linkDisabled = false }) {
  return (
    <section className={`dashboard-panel ${className}`} aria-label={title}>
      <div className="dashboard-panel-heading">
        <div>
          <h2>{title}{badge && <span className="dashboard-panel-badge">{badge}</span>}</h2>
          <p>{description}</p>
        </div>
        {linkDisabled ? (
          <button className="dashboard-panel-link" type="button" disabled>{linkLabel}</button>
        ) : (
          <Link className="dashboard-panel-link" to={to}>{linkLabel} <FiArrowRight aria-hidden="true" /></Link>
        )}
      </div>
      {children}
    </section>
  );
}

export default DashboardSection;
