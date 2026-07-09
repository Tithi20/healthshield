import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MmShell } from './mm-shell';

describe('MmShell', () => {
  let component: MmShell;
  let fixture: ComponentFixture<MmShell>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MmShell],
    }).compileComponents();

    fixture = TestBed.createComponent(MmShell);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
