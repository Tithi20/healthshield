import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MmHistory } from './mm-history';

describe('MmHistory', () => {
  let component: MmHistory;
  let fixture: ComponentFixture<MmHistory>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MmHistory],
    }).compileComponents();

    fixture = TestBed.createComponent(MmHistory);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
