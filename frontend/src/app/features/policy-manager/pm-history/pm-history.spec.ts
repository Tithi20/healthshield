import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PmHistory } from './pm-history';

describe('PmHistory', () => {
  let component: PmHistory;
  let fixture: ComponentFixture<PmHistory>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PmHistory],
    }).compileComponents();

    fixture = TestBed.createComponent(PmHistory);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
