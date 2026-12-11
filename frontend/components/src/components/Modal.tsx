import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './Modal.module.css';

export type ModalProps = {
  isOpen: boolean;
  className?: string;
  children: ReactNode;
  label?: string;
  labelledBy?: string;
  onCancel?: () => void;
};

const Modal = ({ isOpen, className = '', children, label, labelledBy, onCancel }: ModalProps) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!isOpen || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [isOpen]);
  return isOpen && createPortal(
    <dialog ref={ref} aria-label={label} aria-labelledby={labelledBy} className={styles.modal + ' ' + className}
      onCancel={event => { event.preventDefault(); onCancel?.(); }}>
      {children}
    </dialog>, document.body);
};

export default Modal;
