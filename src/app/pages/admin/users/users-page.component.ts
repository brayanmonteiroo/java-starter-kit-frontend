import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, interval, switchMap, takeWhile, catchError, of } from 'rxjs';
import { AdminApiService } from '../../../core/api/admin-api.service';
import { AuthService } from '../../../core/api/auth.service';
import { BulkJob, RoleAdmin, UserAdmin } from '../../../core/api/api-types';
import { profileLabel } from '../../../core/i18n/permission-labels';
import { PageBreadcrumbComponent } from '../../../shared/components/common/page-breadcrumb/page-breadcrumb.component';
import { DataTablePaginationComponent } from '../../../shared/components/admin/data-table-pagination.component';
import { DataTableToolbarComponent } from '../../../shared/components/admin/data-table-toolbar.component';
import {
  TABLE_IMPORTS,
  TableSortDirection,
  compareSortValues,
} from '../../../shared/components/ui/table';
import { ButtonComponent } from '../../../shared/components/ui/button/button.component';
import { ConfirmModalComponent } from '../../../shared/components/ui/confirm-modal/confirm-modal.component';
import { userInitials } from '../../../shared/utils/user-initials';

type EditorMode = 'closed' | 'create' | 'edit';
type SelectionMode = 'page' | 'all';
type ConfirmAction =
  | { kind: 'delete-one'; userId: number }
  | { kind: 'bulk-delete-page'; userIds: number[] }
  | { kind: 'bulk-delete-all'; excludeIds: number[] };
type UserSortKey = 'id' | 'name' | 'roles';

@Component({
  selector: 'app-users-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PageBreadcrumbComponent,
    DataTablePaginationComponent,
    DataTableToolbarComponent,
    ButtonComponent,
    ConfirmModalComponent,
    ...TABLE_IMPORTS,
  ],
  template: `
    <div>
      <app-page-breadcrumb pageTitle="Usuários" />

      <div
        class="w-full overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3"
      >
        <app-data-table-toolbar
          [pageSize]="size()"
          [pageSizeOptions]="[10, 25, 50]"
          (pageSizeChange)="changeSize($event)"
          [showSearch]="true"
          [searchQuery]="searchQuery()"
          (searchQueryChange)="searchQuery.set($event)"
        >
          @if (selectedCount() > 0) {
            <button
              app-button
              variant="unstyled"
              type="button"
              class="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-error-300 px-4 text-sm font-medium text-error-600 transition hover:bg-error-50 dark:border-error-500/40 dark:text-error-400 dark:hover:bg-error-500/10"
              [disabled]="bulkBusy()"
              (click)="bulkDelete()"
            >
              Excluir selecionados ({{ selectedCount() }})
            </button>
          }
          <button
            app-button
            variant="unstyled"
            type="button"
            class="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-brand-500 px-4 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-600"
            (click)="openCreate()"
          >
            <svg class="size-5" viewBox="0 0 20 20" fill="none">
              <path
                d="M10 4.167v11.666M4.167 10h11.666"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
              />
            </svg>
            Novo usuário
          </button>
        </app-data-table-toolbar>

        @if (error()) {
          <p class="px-6 pb-2 text-sm text-error-500">{{ error() }}</p>
        }
        @if (bulkMessage()) {
          <p class="px-6 pb-2 text-sm text-gray-600 dark:text-gray-300">{{ bulkMessage() }}</p>
        }

        @if (showSelectAllBanner()) {
          <div
            class="flex flex-wrap items-center gap-2 border-b border-gray-100 bg-brand-25 px-5 py-2.5 text-sm text-gray-700 sm:px-6 dark:border-gray-800 dark:bg-brand-500/10 dark:text-gray-300"
          >
            @if (selectionMode() === 'all') {
              <span>
                {{ selectedCount() }} usuário(s) selecionado(s) em todas as páginas.
              </span>
              <button
                type="button"
                class="font-medium text-brand-600 hover:underline dark:text-brand-400"
                (click)="clearSelectionState()"
              >
                Limpar seleção
              </button>
            } @else {
              <span>
                Todos os {{ filteredUsers().length }} desta página estão selecionados.
              </span>
              <button
                type="button"
                class="font-medium text-brand-600 hover:underline dark:text-brand-400"
                (click)="selectAllAcrossPages()"
              >
                Selecionar todos os {{ total() }} usuários
              </button>
            }
          </div>
        }

        <div class="w-full overflow-x-auto">
          <table app-table class="min-w-full">
            <thead app-table-header class="border-y border-gray-100 dark:border-gray-800">
              <tr app-table-row>
                <th
                  app-table-cell
                  class="h-11 w-12 px-5 text-start sm:px-6"
                >
                  <input
                    type="checkbox"
                    class="size-4 rounded border-gray-300"
                    [checked]="allVisibleSelected()"
                    [indeterminate]="someVisibleSelected() && !allVisibleSelected()"
                    (change)="toggleAllVisible($event)"
                    aria-label="Selecionar todos nesta página"
                  />
                </th>
                <th
                  app-table-cell
                  class="h-11 w-16 px-3 text-start text-sm font-normal text-gray-500 dark:text-gray-400"
                >
                  <button
                    type="button"
                    app-table-sort-header
                    [active]="sortKey() === 'id'"
                    [direction]="sortKey() === 'id' ? sortDir() : null"
                    (sortChange)="onSort('id', $event)"
                  >
                    ID
                  </button>
                </th>
                <th
                  app-table-cell
                  class="h-11 px-5 text-start text-sm font-normal text-gray-500 sm:px-6 dark:text-gray-400"
                >
                  <button
                    type="button"
                    app-table-sort-header
                    [active]="sortKey() === 'name'"
                    [direction]="sortKey() === 'name' ? sortDir() : null"
                    (sortChange)="onSort('name', $event)"
                  >
                    Usuário
                  </button>
                </th>
                <th
                  app-table-cell
                  class="h-11 px-4 text-start text-sm font-normal text-gray-500 dark:text-gray-400"
                >
                  <button
                    type="button"
                    app-table-sort-header
                    [active]="sortKey() === 'roles'"
                    [direction]="sortKey() === 'roles' ? sortDir() : null"
                    (sortChange)="onSort('roles', $event)"
                  >
                    Perfis
                  </button>
                </th>
                <th
                  app-table-cell
                  class="h-11 px-5 text-end text-sm font-normal text-gray-500 sm:px-6 dark:text-gray-400"
                >
                  Ações
                </th>
              </tr>
            </thead>
            <tbody app-table-body class="divide-y divide-gray-100 dark:divide-gray-800">
              @for (user of filteredUsers(); track user.id) {
                <tr app-table-row class="transition hover:bg-gray-50/50 dark:hover:bg-white/2">
                  <td app-table-cell class="px-5 py-3.5 sm:px-6">
                    <input
                      type="checkbox"
                      class="size-4 rounded border-gray-300"
                      [checked]="isRowSelected(user.id)"
                      (change)="toggleSelected(user.id, $event)"
                      [attr.aria-label]="'Selecionar ' + user.name"
                    />
                  </td>
                  <td
                    app-table-cell
                    class="px-3 py-3.5 text-sm tabular-nums text-gray-500 dark:text-gray-400"
                  >
                    {{ user.id }}
                  </td>
                  <td app-table-cell class="px-5 py-3.5 sm:px-6">
                    <div class="flex items-center gap-3">
                      <span
                        class="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-500 dark:bg-brand-500/15 dark:text-brand-400"
                      >
                        {{ initials(user.name) }}
                      </span>
                      <div class="min-w-0">
                        <p class="truncate text-sm font-medium text-gray-800 dark:text-white/90">
                          {{ user.name }}
                        </p>
                        <p class="truncate text-sm text-gray-500 dark:text-gray-400">
                          {{ user.email }}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td
                    app-table-cell
                    class="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400"
                  >
                    {{ formatPerfis(user.roles) }}
                  </td>
                  <td app-table-cell class="px-5 py-3.5 sm:px-6">
                    <div class="flex items-center justify-end gap-1">
                      <button
                        app-button
                        variant="unstyled"
                        type="button"
                        class="inline-flex size-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-brand-500 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-brand-400"
                        aria-label="Editar usuário"
                        (click)="openEdit(user)"
                      >
                        <svg class="size-5" viewBox="0 0 20 20" fill="none">
                          <path
                            d="M14.1 3.9a1.75 1.75 0 012.47 2.48L7.4 15.55l-3.3.82.82-3.3L14.1 3.9z"
                            stroke="currentColor"
                            stroke-width="1.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                      </button>
                      <button
                        app-button
                        variant="unstyled"
                        type="button"
                        class="inline-flex size-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-error-500 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-error-500"
                        aria-label="Excluir usuário"
                        (click)="remove(user.id)"
                      >
                        <svg class="size-5" viewBox="0 0 20 20" fill="currentColor">
                          <path
                            fill-rule="evenodd"
                            clip-rule="evenodd"
                            d="M6.541 3.792a2.25 2.25 0 012.25-2.25h2.417a2.25 2.25 0 012.25 2.25v.25H16.666a.75.75 0 010 1.5h-.29v10.666a2.25 2.25 0 01-2.25 2.25h-8.25a2.25 2.25 0 01-2.25-2.25V5.541h-.292a.75.75 0 110-1.5H6.54v-.25zm8.334 9.454V5.541h-9.75v10.667c0 .414.336.75.75.75h8.25a.75.75 0 00.75-.75v-2.962zM8.041 4.041h3.917v-.25a.75.75 0 00-.75-.75H8.791a.75.75 0 00-.75.75v.25zM8.334 8a.75.75 0 01.75.75v5a.75.75 0 11-1.5 0v-5a.75.75 0 01.75-.75zm4.083.75a.75.75 0 00-1.5 0v5a.75.75 0 101.5 0v-5z"
                          />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr app-table-row>
                  <td
                    app-table-cell
                    colspan="5"
                    class="px-6 py-12 text-center text-sm text-gray-500 dark:text-gray-400"
                  >
                    Nenhum usuário encontrado.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-data-table-pagination
          [currentPage]="page() + 1"
          [totalPages]="totalPages()"
          [from]="rangeFrom()"
          [to]="rangeTo()"
          [total]="total()"
          (pageChange)="goToPage($event)"
        />
      </div>

      @if (mode() !== 'closed') {
        <div
          class="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
          (click)="closeEditor()"
        >
          <div
            class="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900"
            (click)="$event.stopPropagation()"
          >
            <div class="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
                  {{ mode() === 'create' ? 'Novo usuário' : 'Editar usuário' }}
                </h2>
                <p class="mt-1 text-sm text-gray-500">
                  Preencha os dados e escolha o perfil.
                </p>
              </div>
              <button
                type="button"
                class="text-sm text-gray-500 hover:text-gray-800 dark:hover:text-white"
                (click)="closeEditor()"
              >
                Fechar
              </button>
            </div>

            <form class="space-y-4" (ngSubmit)="save()">
              <div>
                <label class="mb-1.5 block text-sm text-gray-700 dark:text-gray-300">Nome</label>
                <input
                  class="h-11 w-full rounded-lg border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-950"
                  name="name"
                  [(ngModel)]="form.name"
                  required
                />
              </div>
              <div>
                <label class="mb-1.5 block text-sm text-gray-700 dark:text-gray-300">E-mail</label>
                <input
                  class="h-11 w-full rounded-lg border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-950"
                  type="email"
                  name="email"
                  [(ngModel)]="form.email"
                  required
                />
              </div>
              <div>
                <label class="mb-1.5 block text-sm text-gray-700 dark:text-gray-300">
                  Senha
                  @if (mode() === 'edit') {
                    <span class="font-normal text-gray-400">(opcional)</span>
                  }
                </label>
                <input
                  class="h-11 w-full rounded-lg border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-950"
                  type="password"
                  name="password"
                  [(ngModel)]="form.password"
                  [required]="mode() === 'create'"
                />
              </div>
              <div>
                <label class="mb-1.5 block text-sm text-gray-700 dark:text-gray-300">Perfil</label>
                <select
                  class="h-11 w-full rounded-lg border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-950"
                  name="roleId"
                  [(ngModel)]="form.roleId"
                >
                  <option [ngValue]="null">Selecione…</option>
                  @for (perfil of perfis(); track perfil.id) {
                    <option [ngValue]="perfil.id">{{ labelPerfil(perfil.name) }}</option>
                  }
                </select>
              </div>

              <div class="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  class="rounded-lg border border-gray-300 px-4 py-2.5 text-sm dark:border-gray-700"
                  (click)="closeEditor()"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  class="rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-600"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <app-confirm-modal
        [open]="confirmOpen()"
        [title]="confirmTitle()"
        [message]="confirmMessage()"
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        variant="danger"
        (confirm)="onConfirmAccepted()"
        (cancel)="closeConfirm()"
      />
    </div>
  `,
})
export class UsersPageComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminApiService);
  private readonly auth = inject(AuthService);
  private jobPollSub?: Subscription;
  private pendingConfirm: ConfirmAction | null = null;

  readonly users = signal<UserAdmin[]>([]);
  readonly perfis = signal<RoleAdmin[]>([]);
  readonly error = signal<string | null>(null);
  readonly bulkMessage = signal<string | null>(null);
  readonly bulkBusy = signal(false);
  readonly selectionMode = signal<SelectionMode>('page');
  readonly selectedIds = signal<Set<number>>(new Set());
  readonly excludedIds = signal<Set<number>>(new Set());
  readonly mode = signal<EditorMode>('closed');
  readonly editingId = signal<number | null>(null);
  readonly page = signal(0);
  readonly size = signal(10);
  readonly total = signal(0);
  readonly searchQuery = signal('');
  readonly confirmOpen = signal(false);
  readonly confirmTitle = signal('Confirmar exclusão');
  readonly confirmMessage = signal('');
  readonly sortKey = signal<UserSortKey>('id');
  readonly sortDir = signal<TableSortDirection>('asc');

  form: { name: string; email: string; password: string; roleId: number | null } = {
    name: '',
    email: '',
    password: '',
    roleId: null,
  };

  labelPerfil = profileLabel;

  ngOnInit(): void {
    this.reload();
    this.api.listRoles().subscribe({ next: (r) => this.perfis.set(r) });
  }

  ngOnDestroy(): void {
    this.jobPollSub?.unsubscribe();
  }

  onSort(key: UserSortKey, direction: TableSortDirection): void {
    this.sortKey.set(key);
    this.sortDir.set(direction);
  }

  filteredUsers(): UserAdmin[] {
    const q = this.searchQuery().trim().toLowerCase();
    let list = this.users();
    if (q) {
      list = list.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.roles.some(
            (r) => profileLabel(r).toLowerCase().includes(q) || r.toLowerCase().includes(q)
          )
      );
    }

    const key = this.sortKey();
    const dir = this.sortDir();
    return [...list].sort((a, b) => {
      if (key === 'id') return compareSortValues(a.id, b.id, dir);
      if (key === 'name') return compareSortValues(a.name, b.name, dir);
      return compareSortValues(this.formatPerfis(a.roles), this.formatPerfis(b.roles), dir);
    });
  }

  selectedCount(): number {
    if (this.selectionMode() === 'all') {
      const me = this.auth.currentUser()?.id;
      let excluded = this.excludedIds().size;
      if (me != null && !this.excludedIds().has(me)) {
        excluded += 1;
      }
      return Math.max(0, this.total() - excluded);
    }
    return this.selectedIds().size;
  }

  isRowSelected(id: number): boolean {
    if (this.selectionMode() === 'all') {
      return !this.excludedIds().has(id);
    }
    return this.selectedIds().has(id);
  }

  showSelectAllBanner(): boolean {
    if (this.selectionMode() === 'all') {
      return this.selectedCount() > 0;
    }
    return (
      this.total() > this.size() &&
      this.filteredUsers().length > 0 &&
      this.allVisibleSelected()
    );
  }

  selectAllAcrossPages(): void {
    this.selectionMode.set('all');
    this.selectedIds.set(new Set());
    this.excludedIds.set(new Set());
  }

  clearSelectionState(): void {
    this.selectionMode.set('page');
    this.selectedIds.set(new Set());
    this.excludedIds.set(new Set());
  }

  allVisibleSelected(): boolean {
    const visible = this.filteredUsers();
    return visible.length > 0 && visible.every((u) => this.isRowSelected(u.id));
  }

  someVisibleSelected(): boolean {
    return this.filteredUsers().some((u) => this.isRowSelected(u.id));
  }

  toggleSelected(id: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (this.selectionMode() === 'all') {
      const next = new Set(this.excludedIds());
      if (checked) next.delete(id);
      else next.add(id);
      this.excludedIds.set(next);
      return;
    }
    const next = new Set(this.selectedIds());
    if (checked) next.add(id);
    else next.delete(id);
    this.selectedIds.set(next);
  }

  toggleAllVisible(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (this.selectionMode() === 'all') {
      this.selectionMode.set('page');
      this.excludedIds.set(new Set());
      if (!checked) {
        this.selectedIds.set(new Set());
        return;
      }
    }
    const next = new Set(this.selectedIds());
    for (const u of this.filteredUsers()) {
      if (checked) next.add(u.id);
      else next.delete(u.id);
    }
    this.selectedIds.set(next);
  }

  totalPages(): number {
    return Math.max(1, Math.ceil(this.total() / this.size()));
  }

  rangeFrom(): number {
    if (this.total() === 0) return 0;
    return this.page() * this.size() + 1;
  }

  rangeTo(): number {
    return Math.min(this.total(), (this.page() + 1) * this.size());
  }

  changeSize(size: number): void {
    this.size.set(size);
    this.page.set(0);
    this.reload();
  }

  goToPage(page1Based: number): void {
    this.page.set(page1Based - 1);
    this.reload();
  }

  reload(): void {
    this.api.listUsers(this.page(), this.size()).subscribe({
      next: (result) => {
        this.users.set(result.items);
        this.total.set(result.total);
        this.page.set(result.page);
      },
      error: () => this.error.set('Falha ao listar usuários'),
    });
  }

  initials = userInitials;

  openCreate(): void {
    const userRole = this.perfis().find((r) => r.name === 'user');
    this.mode.set('create');
    this.editingId.set(null);
    this.form = {
      name: '',
      email: '',
      password: '',
      roleId: userRole?.id ?? null,
    };
  }

  openEdit(user: UserAdmin): void {
    const match = this.perfis().find((p) => user.roles.includes(p.name));
    this.mode.set('edit');
    this.editingId.set(user.id);
    this.form = {
      name: user.name,
      email: user.email,
      password: '',
      roleId: match?.id ?? null,
    };
  }

  closeEditor(): void {
    this.mode.set('closed');
    this.editingId.set(null);
  }

  save(): void {
    const roleIds = this.form.roleId ? [this.form.roleId] : [];
    if (this.mode() === 'create') {
      this.api
        .createUser({
          name: this.form.name,
          email: this.form.email,
          password: this.form.password,
          roleIds,
        })
        .subscribe({
          next: () => {
            this.closeEditor();
            this.reload();
          },
          error: () => this.error.set('Falha ao criar usuário'),
        });
      return;
    }

    this.api
      .updateUser(this.editingId()!, {
        name: this.form.name,
        email: this.form.email,
        password: this.form.password || undefined,
        roleIds,
      })
      .subscribe({
        next: () => {
          this.closeEditor();
          this.reload();
        },
        error: () => this.error.set('Falha ao atualizar usuário'),
      });
  }

  remove(id: number): void {
    this.openConfirm(
      {
        kind: 'delete-one',
        userId: id,
      },
      'Excluir usuário',
      'Esta ação não pode ser desfeita. Deseja excluir este usuário?'
    );
  }

  bulkDelete(): void {
    const count = this.selectedCount();
    if (count <= 0) return;

    if (this.selectionMode() === 'all') {
      this.openConfirm(
        { kind: 'bulk-delete-all', excludeIds: [...this.excludedIds()] },
        'Excluir selecionados',
        `Excluir ${count} usuário(s) em todas as páginas? A exclusão roda em segundo plano.`
      );
      return;
    }

    const ids = [...this.selectedIds()];
    this.openConfirm(
      { kind: 'bulk-delete-page', userIds: ids },
      'Excluir selecionados',
      `Excluir ${ids.length} usuário(s) selecionado(s)? A exclusão roda em segundo plano.`
    );
  }

  closeConfirm(): void {
    this.confirmOpen.set(false);
    this.pendingConfirm = null;
  }

  onConfirmAccepted(): void {
    const action = this.pendingConfirm;
    this.closeConfirm();
    if (!action) return;

    if (action.kind === 'delete-one') {
      this.api.deleteUser(action.userId).subscribe({
        next: () => {
          this.clearSelection([action.userId]);
          this.reload();
        },
        error: () => this.error.set('Falha ao excluir usuário'),
      });
      return;
    }

    this.bulkBusy.set(true);
    this.bulkMessage.set('Enfileirando exclusão em massa…');
    this.error.set(null);

    const request$ =
      action.kind === 'bulk-delete-all'
        ? this.api.bulkDeleteUsers({
            selectAll: true,
            excludeIds: action.excludeIds,
          })
        : this.api.bulkDeleteUsers({ userIds: action.userIds });

    request$.subscribe({
      next: ({ jobId }) => {
        this.bulkMessage.set(`Job #${jobId} em andamento…`);
        this.pollJob(jobId);
      },
      error: (err: { error?: { detail?: string; title?: string } }) => {
        this.bulkBusy.set(false);
        this.bulkMessage.set(null);
        const detail = err?.error?.detail?.trim();
        this.error.set(
          detail || 'Falha ao enfileirar exclusão em massa'
        );
      },
    });
  }

  private openConfirm(action: ConfirmAction, title: string, message: string): void {
    this.pendingConfirm = action;
    this.confirmTitle.set(title);
    this.confirmMessage.set(message);
    this.confirmOpen.set(true);
  }

  private pollJob(jobId: number): void {
    this.jobPollSub?.unsubscribe();
    this.jobPollSub = interval(1500)
      .pipe(
        switchMap(() =>
          this.api.getJob(jobId).pipe(
            catchError(() => of(null))
          )
        ),
        takeWhile((job) => !!job && !this.isTerminal(job), true)
      )
      .subscribe((job) => {
        if (!job) {
          this.bulkBusy.set(false);
          this.error.set('Falha ao consultar status do job');
          return;
        }
        this.bulkMessage.set(
          `Job #${job.id}: ${job.status} (${job.processed}/${job.total}` +
            (job.failed ? `, falhas: ${job.failed}` : '') +
            ')'
        );
        if (this.isTerminal(job)) {
          this.bulkBusy.set(false);
          this.clearSelectionState();
          this.reload();
          if (job.status === 'COMPLETED') {
            this.bulkMessage.set(`Exclusão concluída: ${job.processed} usuário(s).`);
          } else if (job.status === 'PARTIAL') {
            this.bulkMessage.set(
              `Exclusão parcial: ${job.processed} ok, ${job.failed} falha(s).`
            );
          } else {
            this.error.set(job.errorSummary || 'Exclusão em massa falhou');
            this.bulkMessage.set(null);
          }
        }
      });
  }

  private isTerminal(job: BulkJob): boolean {
    return job.status === 'COMPLETED' || job.status === 'PARTIAL' || job.status === 'FAILED';
  }

  private clearSelection(ids: number[]): void {
    if (this.selectionMode() === 'all') {
      const next = new Set(this.excludedIds());
      for (const id of ids) next.add(id);
      this.excludedIds.set(next);
      return;
    }
    const next = new Set(this.selectedIds());
    for (const id of ids) next.delete(id);
    this.selectedIds.set(next);
  }

  formatPerfis(names: string[]): string {
    return names.map((n) => profileLabel(n)).join(', ') || '—';
  }
}
