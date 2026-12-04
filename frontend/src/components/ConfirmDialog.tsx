import { Modal } from "./Modal";
import { Button } from "./Button";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  isLoading?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export const ConfirmDialog = ({
  open,
  title,
  description,
  isLoading = false,
  error,
  onClose,
  onConfirm,
}: ConfirmDialogProps) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    description={description}
    footer={
      <>
        <Button variant="secondary" onClick={onClose} disabled={isLoading}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm} isLoading={isLoading}>Delete meeting</Button>
      </>
    }
  >
    {error && <p className="mb-3 text-sm text-rose-600">{error}</p>}
    <p className="text-sm leading-6 text-slate-600">This removes the saved transcript, notes and share link permanently.</p>
  </Modal>
);
