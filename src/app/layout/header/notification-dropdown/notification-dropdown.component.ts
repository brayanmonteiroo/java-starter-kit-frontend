import { CommonModule } from '@angular/common';
import { Component, ElementRef, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { Subscription, interval, switchMap, startWith, catchError, of } from 'rxjs';
import { DropdownComponent } from '../../../shared/components/ui/dropdown/dropdown.component';
import { DropdownItemComponent } from '../../../shared/components/ui/dropdown/dropdown-item/dropdown-item.component';
import { DropdownService } from '../../../core/services/dropdown.service';
import { ButtonComponent } from '../../../shared/components/ui/button/button.component';
import { AdminApiService } from '../../../core/api/admin-api.service';
import { ActivityFeedItem } from '../../../core/api/api-types';
import { userInitials } from '../../../shared/utils/user-initials';

@Component({
  selector: 'app-notification-dropdown',
  templateUrl: './notification-dropdown.component.html',
  imports: [ButtonComponent, CommonModule, RouterModule, DropdownComponent, DropdownItemComponent],
})
export class NotificationDropdownComponent implements OnInit, OnDestroy {
  readonly dropdownId = 'notification-dropdown';
  isOpen = false;

  readonly items = signal<ActivityFeedItem[]>([]);
  readonly unreadCount = signal(0);
  readonly loadError = signal(false);

  private dropdownSub?: Subscription;
  private pollSub?: Subscription;
  private readonly api = inject(AdminApiService);

  constructor(
    private elementRef: ElementRef,
    private dropdownService: DropdownService
  ) {}

  ngOnInit(): void {
    this.dropdownSub = this.dropdownService.activeDropdown$.subscribe((activeId) => {
      this.isOpen = activeId === this.dropdownId;
    });
    this.pollSub = interval(45_000)
      .pipe(
        startWith(0),
        switchMap(() =>
          this.api.activityFeed(20).pipe(
            catchError(() => {
              this.loadError.set(true);
              return of(null);
            })
          )
        )
      )
      .subscribe((page) => {
        if (!page) return;
        this.loadError.set(false);
        this.items.set(page.items);
        this.unreadCount.set(page.unreadCount);
      });
  }

  ngOnDestroy(): void {
    this.dropdownSub?.unsubscribe();
    this.pollSub?.unsubscribe();
  }

  toggleDropdown(event?: Event): void {
    event?.stopPropagation();
    this.dropdownService.toggle(this.dropdownId);
    if (!this.isOpen && this.unreadCount() > 0) {
      this.api.markActivityFeedRead().subscribe({
        next: () => this.unreadCount.set(0),
      });
    }
  }

  closeDropdown(): void {
    this.dropdownService.close(this.dropdownId);
  }

  initials(actor: string | null): string {
    if (!actor) return '?';
    const local = actor.split('@')[0] ?? actor;
    return userInitials(local.replace(/[._-]/g, ' '));
  }

  relativeTime(iso: string): string {
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - then) / 1000));
    if (diffSec < 60) return 'agora';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} h`;
    return `${Math.floor(diffSec / 86400)} d`;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.isOpen && !this.elementRef.nativeElement.contains(event.target)) {
      this.closeDropdown();
    }
  }
}
