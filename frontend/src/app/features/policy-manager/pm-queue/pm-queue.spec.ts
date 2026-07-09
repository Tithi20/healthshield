import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PmQueue } from './pm-queue';

describe('PmQueue', () => {
  let component: PmQueue;
  let fixture: ComponentFixture<PmQueue>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PmQueue],
    }).compileComponents();

    fixture = TestBed.createComponent(PmQueue);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
