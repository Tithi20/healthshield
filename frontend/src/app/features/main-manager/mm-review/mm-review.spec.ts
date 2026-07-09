import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MmReview } from './mm-review';

describe('MmReview', () => {
  let component: MmReview;
  let fixture: ComponentFixture<MmReview>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MmReview],
    }).compileComponents();

    fixture = TestBed.createComponent(MmReview);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
