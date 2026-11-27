import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ButtonComponent } from '../button/button.component';

export type ConfirmModalVariant = 'danger' | 'default';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  imports: [CommonModule, ButtonComponent],
  template: `
    @if (open) {
      <div class="fixed inset-0 z-[200] flex items-center justify-center p-4" role="presentation">
        <div
          class="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
          (click)="onCancel()"
        ></div>

        <div
          role="dialog"
          aria-modal="true"
          [attr.aria-labelledby]="titleId"
          class="relative w-full max-w-md rounded-3xl border border-gray-200 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-[#1E2635] sm:p-8"
          (click)="$event.stopPropagation()"
        >
          <button
            app-button
            variant="unstyled"
            type="button"
            (click)="onCancel()"
            aria-label="Fechar"
            class="absolute end-3 top-3 z-10 flex size-9 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-white"
          >
            <svg class="size-5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M15 5L5 15M5 5L15 15"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>

          <div class="mb-6 flex flex-col gap-2 pe-8 text-start">
            <h3
              [id]="titleId"
              class="text-xl font-semibold text-gray-800 dark:text-white/90"
            >
              {{ title }}
            </h3>
            @if (message) {
              <p class="text-sm text-gray-500 dark:text-gray-400">{{ message }}</p>
            }
          </div>

          <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              app-button
              variant="unstyled"
              type="button"
              class="inline-flex h-11 items-center justify-center rounded-lg border border-gray-300 px-5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
              (click)="onCancel()"
            >
              {{ cancelLabel }}
            </button>
            <button
              app-button
              variant="unstyled"
              type="button"
              class="inline-flex h-11 items-center justify-center rounded-lg px-5 text-sm font-medium text-white transition"
              [ngClass]="
                variant === 'danger'
                  ? 'bg-error-500 hover:bg-error-600'
                  : 'bg-brand-500 hover:bg-brand-600'
              "
              (click)="onConfirm()"
            >
              {{ confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmModalComponent {
  private static nextId = 0;
  readonly titleId = `confirm-modal-title-${ConfirmModalComponent.nextId++}`;

  @Input() open = false;
  @Input() title = 'Confirmar';
  @Input() message = '';
  @Input() confirmLabel = 'Confirmar';
  @Input() cancelLabel = 'Cancelar';
  @Input() variant: ConfirmModalVariant = 'danger';

  @Output() readonly confirm = new EventEmitter<void>();
  @Output() readonly cancel = new EventEmitter<void>();

  onConfirm(): void {
    this.confirm.emit();
  }

  onCancel(): void {
    this.cancel.emit();
  }
}
