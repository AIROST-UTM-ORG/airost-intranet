import { Link } from "react-router-dom";
import useAuth from "../../../hooks/useAuth";

const ProjectList = ({ projects, onDeleteProject }) => {
  const { user } = useAuth();
  const isAdmin =
    user &&
    user.positions &&
    (Array.isArray(user.positions) ? user.positions.includes("admin") : user.positions === "admin");

  const handleDelete = (e, projectId) => {
    e.preventDefault();
    e.stopPropagation();
    if (
      window.confirm(
        "Are you sure you want to delete this project? This action cannot be undone."
      )
    ) {
      onDeleteProject(projectId);
    }
  };

  return (
    <div className="project-list w-10/12">
      {projects.map((project) => (
        <div className="project-preview" key={project.id ?? project.projectId}>
          <Link style={{ textDecoration: "none" }} to={``}>
            <h2>{project.title}</h2>
            {!!project.advisor ? (
              <p>
                Advised by {project.advisor} | Lead by {project.leadDisplay || project.lead} | {project.category}
              </p>
            ) : (
              <p>
                {project.leadDisplay || project.lead ? `Lead by ${project.leadDisplay || project.lead}` : ""}{" "}
                {project.category ? `| ${project.category}` : ""}
              </p>
            )}
          </Link>
          {isAdmin && (
            <button
              className="btn btn-error btn-sm mt-2"
              onClick={(e) => handleDelete(e, project.projectId)}
            >
              Delete Project
            </button>
          )}
        </div>
      ))}
    </div>
  );
};

export default ProjectList;
