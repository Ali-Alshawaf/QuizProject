import Swal from 'sweetalert2';

const BASE = {
  customClass: {
    popup:         'swal-popup',
    title:         'swal-title',
    htmlContainer: 'swal-html',
    confirmButton: 'swal-btn-confirm',
    cancelButton:  'swal-btn-cancel',
    actions:       'swal-actions',
  },
  buttonsStyling: false,
  showClass: { popup: 'swal-show' },
  hideClass: { popup: 'swal-hide' },
};

/* ── Confirmation dialog ── */
export async function swalConfirm(opts: {
  title: string;
  text?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  target?: HTMLElement | null;
}): Promise<boolean> {
  const result = await Swal.fire({
    ...BASE,
    ...(opts.target ? { target: opts.target } : {}),
    title: opts.title,
    text: opts.text,
    icon: opts.danger ? 'warning' : 'question',
    showCancelButton: true,
    confirmButtonText: opts.confirmText ?? 'OK',
    cancelButtonText: opts.cancelText ?? 'Cancel',
    reverseButtons: false,
    focusCancel: true,
  });
  return result.isConfirmed;
}

/* ── Error alert ── */
export async function swalError(text: string, title?: string, target?: HTMLElement | null): Promise<void> {
  await Swal.fire({
    ...BASE,
    ...(target ? { target } : {}),
    title: title ?? 'Error',
    text,
    icon: 'error',
    confirmButtonText: 'OK',
  });
}

/* ── Success toast (auto-close) ── */
export function swalSuccess(title: string): void {
  Swal.fire({
    ...BASE,
    title,
    icon: 'success',
    timer: 2000,
    timerProgressBar: true,
    showConfirmButton: false,
    toast: true,
    position: 'top-end',
  });
}
