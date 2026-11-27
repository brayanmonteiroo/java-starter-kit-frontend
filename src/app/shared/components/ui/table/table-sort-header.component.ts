import { CommonModule } from '@angular/common';
import { booleanAttribute, Component, EventEmitter, Input, Output } from '@angular/core';

export type TableSortDirection = 'asc' | 'desc';

/**
 * Cabeçalho clicável com setas de ordenação — usar dentro de {@code th[app-table-cell]}.
 *
 * @example
 * ```html
 * <th app-table-cell class="...">
 *   <button
 *     type="button"
 *     app-table-sort-header
 *     [active]="sortKey() === 'id'"
 *     [direction]="sortKey() === 'id' ? sortDir() : null"
 *     (sortChange)="onSort('id', $event)"
 *   >
 *     ID
 *   </button>
 * </th>
 * ```
 */
@Component({
  selector: 'button[app-table-sort-header]',
  standalone: true,
  imports: [CommonModule],
  host: {
    type: 'button',
    class:
      'inline-flex items-center gap-1.5 text-inherit font-inherit cursor-pointer select-none hover:text-gray-800 dark:hover:text-white/90',
    '[attr.aria-sort]': 'ariaSort',
    '(click)': 'onClick()',
  },
  template: `
    <span><ng-content></ng-content></span>
    <span class="inline-flex flex-col gap-0.5" aria-hidden="true">
      <svg
        class="size-2.5"
        [ngClass]="upActive ? 'text-brand-500 dark:text-brand-400' : 'text-gray-300 dark:text-gray-600'"
        viewBox="0 0 10 6"
        fill="none"
      >
        <path
          d="M1 5L5 1L9 5"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <svg
        class="size-2.5"
        [ngClass]="downActive ? 'text-brand-500 dark:text-brand-400' : 'text-gray-300 dark:text-gray-600'"
        viewBox="0 0 10 6"
        fill="none"
      >
        <path
          d="M1 1L5 5L9 1"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
  `,
})
export class TableSortHeaderComponent {
  @Input({ transform: booleanAttribute }) active = false;
  @Input() direction: TableSortDirection | null = null;

  @Output() readonly sortChange = new EventEmitter<TableSortDirection>();

  get upActive(): boolean {
    return this.active && this.direction === 'asc';
  }

  get downActive(): boolean {
    return this.active && this.direction === 'desc';
  }

  get ariaSort(): 'ascending' | 'descending' | 'none' {
    if (!this.active || !this.direction) return 'none';
    return this.direction === 'asc' ? 'ascending' : 'descending';
  }

  onClick(): void {
    const next: TableSortDirection =
      this.active && this.direction === 'asc' ? 'desc' : 'asc';
    this.sortChange.emit(next);
  }
}

/** Compara valores para sort client-side (números, datas ISO, strings). */
export function compareSortValues(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  direction: TableSortDirection
): number {
  const empty = direction === 'asc' ? 1 : -1;
  if (a == null && b == null) return 0;
  if (a == null) return empty;
  if (b == null) return -empty;

  let result: number;
  if (typeof a === 'number' && typeof b === 'number') {
    result = a - b;
  } else {
    result = String(a).localeCompare(String(b), 'pt-BR', {
      numeric: true,
      sensitivity: 'base',
    });
  }
  return direction === 'asc' ? result : -result;
}
