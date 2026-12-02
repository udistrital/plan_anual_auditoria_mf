import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ParametrosService } from 'src/app/core/services/parametros.service';

import { FormularioDinamicoComponent } from './formulario-dinamico.component';

describe('FormularioDinamicoComponent', () => {
  let component: FormularioDinamicoComponent;
  let fixture: ComponentFixture<FormularioDinamicoComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [FormularioDinamicoComponent],
      providers: [{ provide: ParametrosService, useValue: { get: jest.fn() } }],
    });
    fixture = TestBed.createComponent(FormularioDinamicoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('uses the dependent date as a minimum without changing the configured disabled state', () => {
    const formComponent = new FormularioDinamicoComponent(
      new FormBuilder(),
      { get: jest.fn() } as any,
    );
    formComponent.formulario = {
      campos: [
        {
          nombre: 'fecha_emision',
          etiqueta: 'Fecha preliminar',
          tipo: 'date',
          deshabilitado: false,
          valor: new Date(2025, 2, 10),
        },
        {
          nombre: 'fecha_emision_final',
          etiqueta: 'Fecha final',
          tipo: 'date',
          deshabilitado: true,
          valor: new Date(2025, 2, 11),
          parametros: {
            fecha_minima_dependiente: 'fecha_emision',
            solo_validar_minimo_dependiente: true,
          },
        },
      ],
    };

    formComponent.ngOnInit();
    const fechaPreliminar = formComponent.form.get('fecha_emision')!;
    const fechaFinal = formComponent.form.get('fecha_emision_final')!;

    expect(fechaFinal.disabled).toBe(true);
    expect(
      formComponent.getFechaMinima(formComponent.formulario.campos![1]),
    ).toEqual(new Date(2025, 2, 10));

    fechaPreliminar.setValue(new Date(2025, 2, 12));

    expect(fechaFinal.value).toBeNull();
    expect(fechaFinal.disabled).toBe(true);
  });
});
