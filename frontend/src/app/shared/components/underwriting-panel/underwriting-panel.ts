import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UnderwritingResult, RuleViolation, ViolationLevel } from '../../models/underwriting.model';

interface CategoryGroup {
  name: string;
  violations: RuleViolation[];
  worstLevel: ViolationLevel;
  expanded: boolean;
}

const CATEGORY_ORDER = [
  'Age',
  'Income',
  'Coverage',
  'Health',
  'Policy Term',
  'Nominee',
  'Data Integrity',
];

@Component({
  selector: 'app-underwriting-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './underwriting-panel.html',
  styleUrl: './underwriting-panel.scss',
})
export class UnderwritingPanel implements OnChanges {
  @Input() result: UnderwritingResult | null = null;

  /**
   * Pass context="mm" from the MM review screen.
   * This changes "Must Escalate" → "Escalation Risk" in labels,
   * because the MM is the final authority and cannot escalate further.
   */
  @Input() context: 'pm' | 'mm' = 'pm';

  groups: CategoryGroup[] = [];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['result']) {
      this.buildGroups();
    }
  }

  private buildGroups(): void {
    if (!this.result || !this.result.violations.length) {
      this.groups = [];
      return;
    }

    const map = new Map<string, RuleViolation[]>();
    for (const v of this.result.violations) {
      if (!map.has(v.category)) map.set(v.category, []);
      map.get(v.category)!.push(v);
    }

    const levelPriority: Record<ViolationLevel, number> = {
      HARD_REJECT: 0,
      ESCALATE: 1,
      FLAG: 2,
    };

    this.groups = CATEGORY_ORDER.filter((cat) => map.has(cat)).map((cat) => {
      const viols = map.get(cat)!;
      const worstLevel = viols.reduce<ViolationLevel>(
        (worst, v) => (levelPriority[v.level] < levelPriority[worst] ? v.level : worst),
        'FLAG',
      );
      return {
        name: cat,
        violations: viols,
        worstLevel,
        expanded: worstLevel !== 'FLAG',
      };
    });

    for (const [cat, viols] of map) {
      if (!CATEGORY_ORDER.includes(cat)) {
        const worstLevel = viols.reduce<ViolationLevel>(
          (worst, v) => (levelPriority[v.level] < levelPriority[worst] ? v.level : worst),
          'FLAG',
        );
        this.groups.push({ name: cat, violations: viols, worstLevel, expanded: true });
      }
    }
  }

  toggleGroup(group: CategoryGroup): void {
    group.expanded = !group.expanded;
  }

  // ── Level helpers ─────────────────────────────────────────────────────────

  getLevelClass(level: ViolationLevel): string {
    if (level === 'HARD_REJECT') return 'level-reject';
    if (level === 'ESCALATE') return 'level-escalate';
    return 'level-flag';
  }

  /**
   * Label for individual violation badges.
   * In MM context, ESCALATE violations show as "Escalation Risk"
   * since MM cannot escalate — they can only approve or reject.
   */
  getLevelLabel(level: ViolationLevel): string {
    if (level === 'HARD_REJECT') return 'Auto-Reject';
    if (level === 'ESCALATE') return this.context === 'mm' ? 'Escalation Risk' : 'Must Escalate';
    return 'Flag';
  }

  getLevelIcon(level: ViolationLevel): string {
    if (level === 'HARD_REJECT') return 'pi pi-times-circle';
    if (level === 'ESCALATE') return 'pi pi-exclamation-triangle';
    return 'pi pi-flag';
  }

  getCategoryClass(level: ViolationLevel): string {
    if (level === 'HARD_REJECT') return 'cat-reject';
    if (level === 'ESCALATE') return 'cat-escalate';
    return 'cat-flag';
  }

  // ── Banner helpers ────────────────────────────────────────────────────────

  get bannerClass(): string {
    if (!this.result) return '';
    if (this.result.mustReject) return 'banner-reject';
    if (this.result.mustEscalate) return 'banner-escalate';
    if (this.result.flagCount > 0) return 'banner-flag';
    return 'banner-ok';
  }

  get bannerIcon(): string {
    if (!this.result) return '';
    if (this.result.mustReject) return 'pi pi-times-circle';
    if (this.result.mustEscalate) return 'pi pi-exclamation-triangle';
    if (this.result.flagCount > 0) return 'pi pi-flag';
    return 'pi pi-check-circle';
  }

  /**
   * Banner summary line — context-aware for MM.
   */
  get bannerText(): string {
    if (!this.result) return '';
    if (this.result.mustReject) {
      return `${this.result.hardRejectCount} hard rejection rule(s) — cannot be approved`;
    }
    if (this.result.mustEscalate) {
      return this.context === 'mm'
        ? `${this.result.escalateCount} escalation risk(s) — review carefully`
        : `${this.result.escalateCount} escalation rule(s) — requires Main Manager`;
    }
    if (this.result.flagCount > 0) {
      return `${this.result.flagCount} flag(s) — review carefully`;
    }
    return 'All policy rules passed';
  }

  get totalViolations(): number {
    return this.result?.violations.length ?? 0;
  }

  // ── Count chip labels (context-aware) ─────────────────────────────────────

  get rejectChipLabel(): string {
    return `${this.result?.hardRejectCount ?? 0} Reject`;
  }

  get escalateChipLabel(): string {
    const count = this.result?.escalateCount ?? 0;
    return this.context === 'mm' ? `${count} Risk` : `${count} Escalate`;
  }

  get flagChipLabel(): string {
    return `${this.result?.flagCount ?? 0} Flag`;
  }
}
