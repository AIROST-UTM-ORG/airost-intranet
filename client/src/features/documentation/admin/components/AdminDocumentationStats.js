import React from "react";
import { FiDatabase, FiFileText, FiArchive, FiFolder } from "react-icons/fi";

const AdminDocumentationStats = ({ spaces = [], total = 0 }) => {
  const activeDocs = spaces.reduce(
    (sum, space) => sum + (space.documentCount ?? 0),
    0
  );
  const archivedDocs = spaces.reduce(
    (sum, space) => sum + (space.archivedCount ?? 0),
    0
  );
  const projectLinkedCount = spaces.filter((s) => Boolean(s.project)).length;

  const statItems = [
    {
      id: "total-spaces",
      label: "Total Spaces",
      value: total,
      subtext: `${projectLinkedCount} project-linked`,
      icon: <FiDatabase className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600" />,
      bg: "bg-indigo-50",
    },
    {
      id: "active-docs",
      label: "Active Documents",
      value: activeDocs,
      subtext: "Visible across spaces",
      icon: <FiFileText className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />,
      bg: "bg-emerald-50",
    },
    {
      id: "archived-docs",
      label: "Archived Documents",
      value: archivedDocs,
      subtext: "Soft-deleted links",
      icon: <FiArchive className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600" />,
      bg: "bg-amber-50",
    },
    {
      id: "storage-breakdown",
      label: "Metadata Footprint",
      value: `${spaces.length} cached`,
      subtext: "Link-only storage",
      icon: <FiFolder className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />,
      bg: "bg-blue-50",
    },
  ];

  return (
    <div
      className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-6"
      data-testid="admin-doc-stats"
    >
      {statItems.map((item) => (
        <div
          key={item.id}
          className="bg-white border border-gray-200 rounded-lg p-3 sm:p-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 sm:gap-x-3 shadow-sm min-w-0"
          data-testid={`stat-card-${item.id}`}
        >
          <div className="col-span-2 sm:col-span-1 sm:col-start-1 sm:row-start-1 text-[10px] sm:text-xs leading-tight break-words font-medium text-gray-500 uppercase tracking-normal sm:tracking-wider">
            {item.label}
          </div>
          <div className="col-start-1 row-start-2 min-w-0 text-lg sm:text-2xl font-bold text-gray-800 leading-tight whitespace-nowrap mt-1">
            {item.value}
          </div>
          <div className="col-span-2 sm:col-span-1 sm:col-start-1 row-start-3 min-w-0 text-[11px] sm:text-xs leading-tight text-gray-400 mt-1 sm:mt-0.5">
            {item.subtext}
          </div>
          <div
            className={`col-start-2 row-start-2 sm:row-start-1 sm:row-span-3 self-center mt-1 sm:mt-0 p-1.5 sm:p-3 rounded-lg flex-shrink-0 ${item.bg}`}
          >
            {item.icon}
          </div>
        </div>
      ))}
    </div>
  );
};

export default AdminDocumentationStats;
