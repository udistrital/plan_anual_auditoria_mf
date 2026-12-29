import { UntypedFormBuilder } from '@angular/forms';

import { AspectosEvaluadosComponent } from './aspectos-evaluados.component';

describe('AspectosEvaluadosComponent - numeración de hallazgos', () => {
  const hallazgo = (_id: string, extra = {}) => ({ _id, titulo: _id, activo: true, ...extra });

  it('sigue el consecutivo entre ejes, omite rechazados y numera los no guardados', async () => {
    const component: any = Object.create(AspectosEvaluadosComponent.prototype);
    const fb = new UntypedFormBuilder();
    Object.assign(component, {
      fb,
      soloLectura: false,
      observadores: [],
      hallazgosRechazados: new Set(),
      documentosNuxeoTema: new Map(),
      descripcionesNoCargadas: new Map(),
      documentosNuxeoSubtema: new Map(),
      descripcionesSubtemaNoCargadas: new Map(),
      descripcionesHallazgo: new Map(),
      descripcionesHallazgoNoCargadas: new Map(),
      aspectosForm: fb.group({ temas: fb.array([]) }),
      temasData: [
        {
          activo: true,
          subtema: [
            { activo: true, hallazgo: [hallazgo('h1'), hallazgo('h2', { rechazado: true })] },
            { activo: true, hallazgo: [hallazgo('h3')] },
          ],
        },
        { activo: true, subtema: [{ activo: true, hallazgo: [hallazgo('h4')] }] },
      ],
    });

    await component.construirFormulario();
    component.agregarHallazgo(0, 1);

    expect(component.numeroHallazgo(0, 0, 0)).toBe('2.1.1');
    expect(component.numeroHallazgo(0, 0, 1)).toBe('');
    expect(component.numeroHallazgo(0, 1, 0)).toBe('2.1.2');
    expect(component.numeroHallazgo(0, 1, 1)).toBe('2.1.3');
    expect(component.numeroHallazgo(1, 0, 0)).toBe('2.2.1');
  });
});
