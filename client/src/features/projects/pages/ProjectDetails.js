import { projectsData } from '../../../data/project-data';
import { useParams } from "react-router-dom";
import { ProjectDocumentationLink } from "features/documentation";

const ProjectDetails = () => {

    const { id } = useParams();
    const project = projectsData[id-1];
    return ( 
        <div className="px-5 pb-5">
            <h1 className="mt-6 text-[35px] text-[#FF7B7B] underline">{ project.title }</h1>
            <div className="flex flex-col lg:flex-row lg:justify-around lg:gap-6">
            <div className="w-full min-w-0 min-h-[100px] overflow-hidden mt-6 p-5 rounded-[10px] bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] lg:w-auto lg:flex-1 lg:max-w-[800px]">
                <h1 className="text-[28px]">Problem Statement</h1>
                <p className="pt-2.5 pr-2.5 pb-[25px] text-[13px]">{ project.problemStatement }</p>
                <h1 className="text-[28px]">Summary</h1>
                <p className="pt-2.5 pr-2.5 pb-[25px] text-[13px]">{ project.summary }</p>
                <h1 className="text-[28px]">Resources</h1>
                <p className="pt-2.5 pr-2.5 pb-[25px] text-[13px]">
                Project handbook: <ProjectDocumentationLink projectId={project?._id || project?.id || id} project={project} />
                <br />
                Documentation: Google Docs or Notion 
                <br />
                Github Link: blah blah blah
                </p>
            </div>
            <div className="w-full min-h-[150px] mt-6 p-5 rounded-[10px] bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] lg:w-[200px] lg:shrink-0 lg:self-start">
                <h1 className="text-[25px]">Status</h1>
                <p>In progress</p>
            </div>
            </div>
        </div>
     );
}
 
export default ProjectDetails;