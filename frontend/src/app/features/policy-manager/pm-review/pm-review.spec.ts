import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PmReview } from './pm-review';

describe('PmReview', () => {
  let component: PmReview;
  let fixture: ComponentFixture<PmReview>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PmReview],
    }).compileComponents();

    fixture = TestBed.createComponent(PmReview);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
