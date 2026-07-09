import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MmQueue } from './mm-queue';

describe('MmQueue', () => {
  let component: MmQueue;
  let fixture: ComponentFixture<MmQueue>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MmQueue],
    }).compileComponents();

    fixture = TestBed.createComponent(MmQueue);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
