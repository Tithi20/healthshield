import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MmDashboard } from './mm-dashboard';

describe('MmDashboard', () => {
  let component: MmDashboard;
  let fixture: ComponentFixture<MmDashboard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MmDashboard],
    }).compileComponents();

    fixture = TestBed.createComponent(MmDashboard);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
