import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SkeletonModule } from 'primeng/skeleton';
import { MmService } from '../../../core/services/mm.service';
import { MmFaqItem } from '../../../shared/models/mm.model';

@Component({
  selector: 'app-mm-support',
  standalone: true,
  imports: [CommonModule, SkeletonModule],
  templateUrl: './mm-support.html',
  styleUrl: './mm-support.scss',
})
export class MmSupport implements OnInit {
  faq: MmFaqItem[] = [];
  isLoading = true;
  loadError = '';

  // Tracks which accordion item(s) are expanded, by index.
  // Using a Set so multiple items can be open at once.
  openIndexes = new Set<number>();

  constructor(
    private mmService: MmService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.loadFaq();
  }

  // Calls the backend once — the backend itself makes ONE LLM call that
  // returns all 15 answers together, so this is a single request from
  // the frontend's perspective even though it may take a few seconds
  // for the AI generation to complete server-side.
  loadFaq() {
    this.isLoading = true;
    this.loadError = '';

    this.mmService.getFaq().subscribe({
      next: (res) => {
        this.faq = res.faq;
        this.isLoading = false;
        // Open the first question by default so the screen doesn't look empty
        if (this.faq.length > 0) this.openIndexes.add(0);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoading = false;
        this.loadError = err?.message ?? 'Failed to load FAQ content.';
        this.cdr.detectChanges();
      },
    });
  }

  toggleItem(index: number) {
    if (this.openIndexes.has(index)) {
      this.openIndexes.delete(index);
    } else {
      this.openIndexes.add(index);
    }
  }

  isOpen(index: number): boolean {
    return this.openIndexes.has(index);
  }
}