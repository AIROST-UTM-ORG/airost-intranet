import Modal from "../shared/components/Dialog/Modal";

const CloseConfirmModal = ({ isOpen, onKeepEditing, onDiscard }) => {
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
      <p className="mt-3 text-sm">Changes will be lost if you leave without saving.</p>
      <div className="modal-action">
        <button type="button" className="btn btn-ghost" onClick={onKeepEditing}>
          Keep editing
        </button>
        <button type="button" className="btn btn-error" onClick={onDiscard}>
          Discard changes
        </button>
      </div>
    </Modal>
  );
};

export default CloseConfirmModal;