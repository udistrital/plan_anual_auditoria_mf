import { UntypedFormBuilder } from '@angular/forms';
import { of, throwError } from 'rxjs';

import { AspectosEvaluadosSeguimientoComponent } from './aspectos-evaluados-seguimiento.component';

// Descripción del eje temático (subtema) con imagen, como la guarda Nuxeo (HTML en base64)
const HTML_CON_IMAGEN = '<p>Eje con evidencia</p><p><img src="data:image/png;base64,iVBORw0KGgo=" style="width: 300px;"></p>';
const base64 = (texto: string) => btoa(String.fromCharCode(...new TextEncoder().encode(texto)));

const subtema = (id: string, titulo: string, descripcion?: string) => ({ _id: id, titulo, activo: true, descripcion });
const tema = (id: string, subtemas: any[]) => ({
  _id: id, titulo: 'Tema', activo: true, descripcion_titulo: '<p>Texto</p>', subtema: subtemas,
});

describe('AspectosEvaluadosSeguimientoComponent - descripción del eje temático (subtema)', () => {
  let component: AspectosEvaluadosSeguimientoComponent;
  let planService: { get: jest.Mock; post: jest.Mock; put: jest.Mock; delete: jest.Mock };
  let alertService: { showAlert: jest.Mock; showConfirmAlert: jest.Mock; showErrorListAlert: jest.Mock };
  let nuxeoService: { obtenerPorUUID: jest.Mock; fileABase64: jest.Mock; guardarArchivos: jest.Mock };

  beforeEach(() => {
    planService = {
      get: jest.fn(),
      post: jest.fn((coleccion: string) =>
        of(coleccion === 'tema' ? { Data: { _id: 'tema-nuevo' } } : { Data: { subtema: [{ _id: 'subtema-nuevo' }] } })),
      put: jest.fn(() => of({})),
      delete: jest.fn(),
    };
    alertService = { showAlert: jest.fn(), showConfirmAlert: jest.fn(), showErrorListAlert: jest.fn() };
    nuxeoService = {
      obtenerPorUUID: jest.fn((uuid: string) =>
        uuid === 'uuid-caido' ? Promise.reject(new Error('404 del gestor')) : Promise.resolve(base64(HTML_CON_IMAGEN))),
      fileABase64: jest.fn(() => Promise.resolve('aHRtbA==')),
      guardarArchivos: jest.fn(() => of([{ res: { Enlace: 'uuid-subido' } }])),
    };
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    component = new AspectosEvaluadosSeguimientoComponent(
      new UntypedFormBuilder(), planService as any, alertService as any, nuxeoService as any);
    component.informeId = 'informe-1';
  });

  afterEach(() => jest.restoreAllMocks());

  it('un subtema nuevo con texto se crea con su descripción; vacía (<p><br></p>) se guarda como cadena vacía', async () => {
    component.temasData = [tema('t1', [])] as any;
    await component.construirFormulario();
    component.agregarSubtema(0);
    component.getSubtemas(0).at(0).patchValue({ nombre: 'Con texto', descripcion: '<p>Detalle</p>' });
    component.agregarSubtema(0);
    component.getSubtemas(0).at(1).patchValue({ nombre: 'Vacío', descripcion: '<p><br></p>' });

    await component.guardarAspectos();

    expect(nuxeoService.guardarArchivos).not.toHaveBeenCalled();
    expect(planService.post).toHaveBeenCalledWith('subtema', { tema_id: 't1', titulo: 'Con texto', descripcion: '<p>Detalle</p>' });
    expect(planService.post).toHaveBeenCalledWith('subtema', { tema_id: 't1', titulo: 'Vacío', descripcion: '' });
  });

  it('un subtema nuevo con imagen se crea con la descripción subida a Nuxeo', async () => {
    component.temasData = [tema('t1', [])] as any;
    await component.construirFormulario();
    component.agregarSubtema(0);
    component.getSubtemas(0).at(0).patchValue({ nombre: 'Con imagen', descripcion: HTML_CON_IMAGEN });

    await component.guardarAspectos();

    expect(nuxeoService.guardarArchivos).toHaveBeenCalledTimes(1);
    expect(planService.post).toHaveBeenCalledWith('subtema', {
      tema_id: 't1', titulo: 'Con imagen', descripcion: 'NuxeoEnlace:uuid-subido',
    });
  });

  it('carga la descripción guardada en Nuxeo y, sin cambios, guarda el mismo enlace sin volver a subirla', async () => {
    component.temasData = [tema('t1', [subtema('s1', 'Eje', 'NuxeoEnlace:uuid-ok')])] as any;
    await component.construirFormulario();

    expect(component.getSubtemas(0).at(0).get('descripcion')?.value).toContain('<img');
    await component.guardarAspectos();

    expect(nuxeoService.guardarArchivos).not.toHaveBeenCalled();
    expect(planService.put).toHaveBeenCalledWith('subtema/s1', { titulo: 'Eje', descripcion: 'NuxeoEnlace:uuid-ok' });
  });

  it('si el gestor falla al cargar, avisa, marca el subtema y conserva su enlace al guardar', async () => {
    component.temasData = [tema('t1', [subtema('s1', 'Eje caído', 'NuxeoEnlace:uuid-caido')])] as any;
    await component.construirFormulario();

    expect(component.descripcionSubtemaNoDisponible(component.getSubtemas(0).at(0))).toBe(true);
    expect(alertService.showAlert).toHaveBeenCalledWith('Descripción no disponible', expect.stringContaining('1 eje(s) temático(s)'));

    await component.guardarAspectos();
    expect(planService.put).toHaveBeenCalledWith('subtema/s1', { titulo: 'Eje caído', descripcion: 'NuxeoEnlace:uuid-caido' });
  });

  it('si falla la subida de la imagen de un subtema existente, no lo actualiza y lo informa', async () => {
    component.temasData = [tema('t1', [subtema('s1', 'Eje', '<p>Texto</p>')])] as any;
    await component.construirFormulario();
    nuxeoService.guardarArchivos.mockReturnValue(throwError(() => new Error('gateway')));
    component.getSubtemas(0).at(0).patchValue({ descripcion: HTML_CON_IMAGEN });

    const ok = await component.guardarAspectos();

    expect(ok).toBe(false);
    expect(planService.put).not.toHaveBeenCalledWith('subtema/s1', expect.anything());
    const [, , detalles] = alertService.showErrorListAlert.mock.calls[0];
    expect(detalles).toEqual([expect.stringMatching(/Eje temático "Eje": no se pudo guardar la imagen .* Conserva su versión anterior/)]);
  });
});
