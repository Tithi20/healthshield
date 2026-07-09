import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PmShell } from './pm-shell';

describe('PmShell', () => {
  let component: PmShell;
  let fixture: ComponentFixture<PmShell>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PmShell],
    }).compileComponents();

    fixture = TestBed.createComponent(PmShell);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
