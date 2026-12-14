import React, { useState, useRef, useEffect } from "react";
import { FiChevronDown, FiSearch } from "react-icons/fi";

/**
 * Member Multi-Select Component
 * Used in Screen 5, 6, 7 under "Selected members"
 */
const MemberPicker = ({ members = [], selectedIds = [], onChange, error = null }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggleMember = (memberId) => {
    if (selectedIds.includes(memberId)) {
      onChange(selectedIds.filter((id) => id !== memberId));
    } else {
      onChange([...selectedIds, memberId]);
    }
  };

  const handleRemovePill = (e, memberId) => {
    e.stopPropagation();
    onChange(selectedIds.filter((id) => id !== memberId));
  };

  const filteredMembers = members.filter((m) =>
    (m.name || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedMembers = selectedIds.map((id) => {
    const found = members.find((m) => m._id === id);
    return found || { _id: id, name: "Member" };
  });

  return (
    <div className="relative w-full" ref={containerRef} data-testid="member-picker">
      {/* Top Input Box with Selected Pills */}
      <div
        className={`w-full min-h-[44px] min-w-0 border ${
          error ? "border-red-400" : isOpen ? "border-[#0DC414]" : "border-[#DEDEDE]"
        } rounded-[6px] px-[12px] py-[6px] bg-white flex items-center justify-between cursor-pointer flex-wrap gap-[6px] transition-colors`}
        onClick={() => setIsOpen(!isOpen)}
        data-testid="member-picker-trigger"
      >
        <div className="flex flex-wrap items-center gap-[6px] flex-1 min-w-0">
          {selectedMembers.length === 0 ? (
            <span className="font-varela text-[13px] text-[#686868]">Select members...</span>
          ) : (
            selectedMembers.map((member) => (
              <span
                key={member._id}
                className="inline-flex items-center gap-[6px] max-w-full min-w-0 bg-[#F5F5F5] rounded-[12px] px-[10px] py-[4px] font-varela text-[13px] text-[#171717]"
              >
                <span className="truncate">{member.name}</span>
                <button
                  type="button"
                  onClick={(e) => handleRemovePill(e, member._id)}
                  className="text-[#686868] hover:text-[#171717] focus:outline-none flex-shrink-0"
                  aria-label={`Remove ${member.name}`}
                  data-testid={`remove-member-${member.name}`}
                >
                  ✕
                </button>
              </span>
            ))
          )}
        </div>
        <FiChevronDown
          className={`w-[14px] h-[14px] text-[#686868] ml-2 flex-shrink-0 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
          strokeWidth={2}
        />
      </div>

      {error && <p className="text-red-500 font-varela text-[12px] mt-1">{error}</p>}

      {/* Expandable Dropdown Box */}
      {isOpen && (
        <div
          className="absolute left-0 right-0 top-[calc(100%+8px)] w-full max-w-full bg-white border border-[#DEDEDE] rounded-[6px] p-[12px] shadow-[0px_4px_16px_rgba(0,0,0,0.15)] z-20 doc-popover-menu"
          data-testid="member-picker-dropdown"
        >
          {/* Search Row */}
          <div className="flex items-center gap-[8px] border-b border-[#F0F0F0] pb-[8px] mb-[10px]">
            <FiSearch className="w-[14px] h-[14px] text-[#686868] flex-shrink-0" strokeWidth={2} />
            <input
              type="text"
              className="w-full font-varela text-[13px] text-[#171717] placeholder-[#686868] outline-none bg-transparent"
              placeholder="Search members"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              data-testid="member-picker-search"
            />
          </div>

          {/* Members Checkbox List */}
          <div className="max-h-[170px] overflow-y-auto doc-scrollbar flex flex-col gap-[10px]">
            {filteredMembers.length === 0 ? (
              <span className="font-varela text-[13px] text-[#686868] py-2 text-center">
                No members found
              </span>
            ) : (
              filteredMembers.map((member) => {
                const isChecked = selectedIds.includes(member._id);
                return (
                  <label
                    key={member._id}
                    className="flex items-center gap-[10px] cursor-pointer select-none group"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      className="doc-checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleMember(member._id)}
                      data-testid={`member-checkbox-${member.name}`}
                    />
                    <span className="font-varela text-[14px] text-[#171717] group-hover:text-black">
                      {member.name}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MemberPicker;
