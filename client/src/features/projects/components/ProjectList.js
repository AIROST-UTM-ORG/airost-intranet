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
    <div className="w-full lg:w-10/12">
      {projects.map((project) => (
        <div className={`relative mt-6 min-h-[120px] rounded-[10px] bg-white p-5 ${isAdmin ? "pb-12 " : ""}shadow-[0_2px_4px_rgba(0,0,0,0.2)]`} key={project.id ?? project.projectId}>
          <Link style={{ textDecoration: "none" }} to={``}>
            <h2 className="mb-2 text-[30px] text-black">{project.title}</h2>
            {!!project.advisor ? (
              <p className="text-black">
                Advised by {project.advisor} | Lead by {project.leadDisplay || project.lead} | {project.category}
              </p>
            ) : (
              <p className="text-black">
                {project.leadDisplay || project.lead ? `Lead by ${project.leadDisplay || project.lead}` : ""}{" "}
                {project.category ? `| ${project.category}` : ""}
              </p>
            )}
          </Link>
          {isAdmin && (
            <button
              className="btn btn-error btn-sm absolute bottom-2.5 right-2.5 text-xs"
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
