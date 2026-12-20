import { Link } from "react-router-dom";
import useAuth from "../../../hooks/useAuth";

const ProjectList = ({ projects, onDeleteProject, onEditProject }) => {
  const { user } = useAuth();
  const positions = Array.isArray(user?.positions) ? user.positions : [user?.positions];
  const isAdmin = positions.some(
    (position) => typeof position === "string" && position.trim().toLowerCase() === "admin",
  );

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
    <div className="w-full lg:w-10/12">
      {projects.map((project) => (
        <div
          className={`relative mt-6 min-h-[120px] rounded-[10px] bg-white p-5 ${isAdmin ? "pb-14 " : ""}shadow-[0_2px_4px_rgba(0,0,0,0.2)]`}
          key={project.id ?? project.projectId}
        >
          <Link
            className="block text-black no-underline"
            to={`/projects/${project.projectId ?? project.id}`}
          >
            <h2 className="mb-2 text-[30px] text-black">{project.title}</h2>
            {!!project.advisor ? (
              <p>
                Advised by {project.advisor} | Lead by {project.lead} | {project.category}
              </p>
            ) : (
              <p>
                {project.lead ? `Lead by ${project.lead}` : ""}{" "}
                {project.category ? `| ${project.category}` : ""}
              </p>
            )}
          </Link>
          {isAdmin && (
            <div className="absolute bottom-2.5 right-2.5 flex gap-2">
              <Link
                className="btn btn-outline btn-primary btn-sm text-xs"
                to={`/projects/${project.projectId ?? project.id}`}
              >
                View
              </Link>
              {onEditProject && (
                <button
                  className="btn btn-primary btn-sm text-xs"
                  type="button"
                  onClick={() => onEditProject(project)}
                >
                  Edit
                </button>
              )}
              <button
                className="btn btn-error btn-sm text-xs"
                type="button"
                onClick={(event) => handleDelete(event, project.projectId)}
              >
                Delete Project
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default ProjectList;
