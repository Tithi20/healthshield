import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PmSupport } from './pm-support';

describe('PmSupport', () => {
  let component: PmSupport;
  let fixture: ComponentFixture<PmSupport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PmSupport],
    }).compileComponents();

    fixture = TestBed.createComponent(PmSupport);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
