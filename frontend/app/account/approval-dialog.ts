import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';

interface Approval {
  title: string;
  detail: string;
  action: string;
  destructive?: boolean;
}

@Component({
  selector: 'app-approval-dialog',
  template: `
    <dialog
      #modal
      class="approval-dialog"
      aria-labelledby="approval-title"
      aria-describedby="approval-detail"
      (close)="finish(modal.returnValue === 'accept')"
    >
      <header>
        <h2 id="approval-title">{{ content()?.title }}</h2>
        <button type="button" class="close" aria-label="Đóng" (click)="modal.close()">×</button>
      </header>
      <p id="approval-detail">{{ content()?.detail }}</p>
      <form method="dialog">
        <button type="submit" class="store-button secondary" value="cancel" #cancel>
          Quay lại
        </button>
        <button
          type="submit"
          class="store-button"
          [class.danger]="content()?.destructive"
          value="accept"
        >
          {{ content()?.action }}
        </button>
      </form>
    </dialog>
  `,
  styleUrl: './approval-dialog.css',
})
export class ApprovalDialog {
  protected readonly content = signal<Approval | null>(null);
  private readonly modal = viewChild.required<ElementRef<HTMLDialogElement>>('modal');
  private readonly cancel = viewChild<ElementRef<HTMLButtonElement>>('cancel');
  private readonly element = inject(ElementRef<HTMLElement>);
  private resolve?: (accepted: boolean) => void;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.resolve?.(false));
  }

  ask(request: Approval): Promise<boolean> {
    const modal = this.modal().nativeElement;
    if (modal.open || this.resolve) return Promise.resolve(false);
    const trigger = this.element.nativeElement.ownerDocument.activeElement;
    this.content.set(request);
    modal.returnValue = '';
    modal.showModal();
    this.cancel()?.nativeElement.focus();
    return new Promise((resolve) => {
      this.resolve = (accepted) => {
        if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
        resolve(accepted);
      };
    });
  }

  protected finish(accepted: boolean) {
    const resolve = this.resolve;
    this.resolve = undefined;
    this.content.set(null);
    resolve?.(accepted);
  }
}
