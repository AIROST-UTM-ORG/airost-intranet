import Modal from "../shared/components/Dialog/Modal";
import { IoWarningOutline } from "react-icons/io5";

const CloseConfirmationModal = ({ isOpen, onKeepEditing, onDiscard }) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onKeepEditing}
      closeOnBackdrop={false}
      closeOnEsc={false}
      showCloseButton={false}
      title="Discard unsaved changes?"
      size="sm"
    >
      <div className="mt-4 flex items-start gap-3 rounded-lg   text-amber-950" role="alert">
        {/* <IoWarningOutline className="h-6 w-6 shrink-0" aria-hidden="true" /> */}
        <div>
          {/* <p className="text-sm font-semibold">Your edits haven't been saved.</p> */}
          <p className="mt-1 text-sm leading-5 text-amber-900">
            Discarding now will permanently lose these changes.
          </p>
        </div>
      </div>
      <div className="modal-action mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn btn-sm btn-primary w-full sm:w-auto" onClick={onKeepEditing}>
          Keep editing
        </button>
        <button type="button" className="btn btn-sm btn-error btn-outline w-full sm:w-auto" onClick={onDiscard}>
          Discard changes
        </button>
      </div>
    </Modal>
  );
};

export default CloseConfirmationModal;