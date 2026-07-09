import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RulesPopup } from './rules-popup';

describe('RulesPopup', () => {
  let component: RulesPopup;
  let fixture: ComponentFixture<RulesPopup>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RulesPopup],
    }).compileComponents();

    fixture = TestBed.createComponent(RulesPopup);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
