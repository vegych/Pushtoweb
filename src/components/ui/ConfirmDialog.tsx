import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Подтвердить',
  cancelLabel = 'Отмена',
  destructive = false,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title={title}
    maxWidth="md"
    footer={
      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`px-4 py-2 rounded-lg text-white text-xs font-semibold transition-colors ${
            destructive ? 'bg-rose-600 hover:bg-rose-500' : 'bg-sky-600 hover:bg-sky-500'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    }
  >
    <div className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300">
      <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${destructive ? 'text-rose-500' : 'text-amber-500'}`} aria-hidden="true" />
      <div className="leading-relaxed">{description}</div>
    </div>
  </Modal>
);
