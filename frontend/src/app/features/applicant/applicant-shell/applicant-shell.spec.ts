import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicantShell } from './applicant-shell';

describe('ApplicantShell', () => {
  let component: ApplicantShell;
  let fixture: ComponentFixture<ApplicantShell>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ApplicantShell],
    }).compileComponents();

    fixture = TestBed.createComponent(ApplicantShell);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
