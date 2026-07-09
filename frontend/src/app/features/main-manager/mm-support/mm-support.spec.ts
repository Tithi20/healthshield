import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MmSupport } from './mm-support';

describe('MmSupport', () => {
  let component: MmSupport;
  let fixture: ComponentFixture<MmSupport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MmSupport],
    }).compileComponents();

    fixture = TestBed.createComponent(MmSupport);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
