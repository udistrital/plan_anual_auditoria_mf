import { of, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { RegistroAvancesComponent } from './registro-avances.component';

const TERCERO = { PrimerNombre: 'Ana', PrimerApellido: 'Pérez' };
const archivo = (nombre: string) => ({ name: nombre, size: 1000 }) as File;
const documentos = (...nombres: string[]) => nombres.map((nombre) => ({ nombre, archivo: archivo(nombre) }));

function crear(roles: string[], opciones: { tercero?: any; habilitado?: boolean; enRevisionServidor?: boolean } = {}) {
  const dialog = { open: jest.fn().mockReturnValue({ afterClosed: () => of(undefined) }) };
  const alertas = { showErrorAlert: jest.fn(), showSuccessAlert: jest.fn(), showConfirmAlert: jest.fn() };
  const gestor = {
    guardarArchivo: jest.fn((f: any) => of({ Id: `id-${f.nombre}`, Enlace: `enlace-${f.nombre}` })),
  };
  // El servidor: lo que se guarda aparece al volver a pedir la lista (más reciente primero)
  const enServidor: any[] = [];
  const referencias = {
    guardarReferencia: jest.fn((guardado: any, _tipo: string, _id: string, _tipoId: number, metadatos: any, _nuevo?: boolean) => {
      const Data = { _id: `doc-${metadatos.nombre}`, nuxeo_enlace: guardado.Enlace, metadatos };
      enServidor.push(Data);
      return of({ Data });
    }),
    consultarDocumentosPaginados: jest.fn((_id: string, _tipoId: number, consulta: any): any =>
      of(consulta?.nombreExacto ? { documentos: [], total: 0 } : { documentos: [...enServidor].reverse(), total: enServidor.length }),
    ),
  };
  const crud = { get: jest.fn((..._args: any[]): any => of({ Data: [{ en_revision: opciones.enRevisionServidor ?? true }] })) };
  const terceros = { getTerceroById: jest.fn(() => ('tercero' in opciones ? opciones.tercero : of(TERCERO))) };
  const rolService = {
    getRoles: () => roles,
    getRolPrioritario: (prioridad: string[]) => prioridad.find((r) => roles.includes(r)) ?? null,
  };
  const detector = { detectChanges: jest.fn() };
  const componente = new RegistroAvancesComponent(
    {} as any,
    {} as any,
    {} as any,
    crud as any,
    detector as any,
    alertas as any,
    {} as any,
    rolService as any,
    dialog as any,
    referencias as any,
    gestor as any,
    {} as any,
    terceros as any,
    {} as any,
  );
  componente.accionId = 'accion1';
  componente.usuarioId = 77;
  componente.roles = roles;
  componente.habilitado = opciones.habilitado ?? true;
  return { componente, dialog, alertas, gestor, referencias, terceros, crud };
}

const iniciar = (c: RegistroAvancesComponent, docs: { nombre: string; archivo: File }[]) => (c as any).iniciarCargue(docs) as Promise<void>;

describe('RegistroAvancesComponent · cargue de evidencias (#980)', () => {
  describe('quién puede cargar', () => {
    it('el Jefe OCI y el Auditor Experto solo bloquean y habilitan: no suben evidencias', () => {
      for (const rol of [environment.ROL.JEFE, environment.ROL.AUDITOR_EXPERTO]) {
        const { componente } = crear([rol]);
        expect(componente.soloBloqueaCargue).toBe(true);
        expect(componente.puedeCargarEvidencias).toBe(false);
      }
    });

    it('el auditado y el ejecutor sí pueden cargar', () => {
      for (const rol of [environment.ROL.JEFE_DEPENDENCIA, environment.ROL.ASISTENTE_DEPENDENCIA, environment.ROL.EJECUTOR]) {
        const { componente } = crear([rol]);
        expect(componente.puedeCargarEvidencias).toBe(true);
      }
    });

    it('«Añadir documentos» no abre el selector al Jefe OCI ni con el cargue bloqueado', () => {
      const jefe = crear([environment.ROL.JEFE]);
      jefe.componente.agregarDocumento();
      expect(jefe.dialog.open).not.toHaveBeenCalled();
      const bloqueado = crear([environment.ROL.JEFE_DEPENDENCIA], { habilitado: false });
      bloqueado.componente.agregarDocumento();
      expect(bloqueado.dialog.open).not.toHaveBeenCalled();
    });

    it('abre el selector en modo múltiple para el auditado con el cargue habilitado', () => {
      const { componente, dialog } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      componente.agregarDocumento();
      expect(dialog.open).toHaveBeenCalledTimes(1);
      expect(dialog.open.mock.calls[0][1].data).toMatchObject({ multiple: true, soloSeleccionar: true, id: 'accion1' });
    });
  });

  describe('subida al elegir', () => {
    it('sube de a un archivo, en orden, y guarda la referencia de cada uno apenas termina', async () => {
      const { componente, gestor, referencias } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      await iniciar(componente, documentos('a.pdf', 'b.xlsx', 'c.png'));
      expect(gestor.guardarArchivo.mock.calls.map((c: any) => c[0].nombre)).toEqual(['a.pdf', 'b.xlsx', 'c.png']);
      expect(gestor.guardarArchivo.mock.calls[0][0]).toMatchObject({ IdTipoDocumento: environment.TIPO_DOCUMENTO.PLAN_MEJORAMIENTO });
      expect(referencias.guardarReferencia).toHaveBeenCalledTimes(3);
      const primera = referencias.guardarReferencia.mock.calls[0];
      expect(primera[1]).toBe('Accion Mejora');
      expect(primera[2]).toBe('accion1');
      expect(primera[3]).toBe(environment.TIPO_DOCUMENTO_PARAMETROS.SOPORTE_AVANCE_ACCIONES);
      expect(primera[5]).toBe(true); // nuevo: cada archivo es un documento nuevo
      // Los tres archivos llevan la misma carga (id, fecha y cuántos eran) para agruparlos en la lista
      const metadatos = referencias.guardarReferencia.mock.calls.map((c: any[]) => c[4]);
      expect(new Set(metadatos.map((m: any) => m.carga_id)).size).toBe(1);
      expect(metadatos.every((m: any) => m.total_carga === 3 && !!m.fecha_carga)).toBe(true);
      expect(componente.grupos).toHaveLength(1);
      expect(componente.grupos[0].items).toHaveLength(3);
      expect(componente.documentos).toHaveLength(3);
      expect(componente.subiendoEvidencias).toBe(false);
    });

    it('consulta el tercero una sola vez y usa su nombre y el rol prioritario en los metadatos', async () => {
      const { componente, terceros, referencias } = crear([environment.ROL.EJECUTOR, environment.ROL.JEFE_DEPENDENCIA]);
      await iniciar(componente, documentos('a.pdf', 'b.pdf'));
      expect(terceros.getTerceroById).toHaveBeenCalledTimes(1);
      expect(terceros.getTerceroById).toHaveBeenCalledWith(77);
      for (const llamada of referencias.guardarReferencia.mock.calls) {
        expect(llamada[4]).toMatchObject({ creado_por: 'Ana Pérez', rol: environment.ROL.EJECUTOR });
      }
    });

    it('si falla la consulta del tercero no se sube nada y se avisa', async () => {
      const { componente, gestor, dialog, alertas } = crear([environment.ROL.JEFE_DEPENDENCIA], {
        tercero: throwError(() => new Error('sin red')),
      });
      await iniciar(componente, documentos('a.pdf'));
      expect(gestor.guardarArchivo).not.toHaveBeenCalled();
      expect(dialog.open).not.toHaveBeenCalled();
      expect(alertas.showErrorAlert).toHaveBeenCalledWith(expect.stringContaining('No se pudo verificar su usuario'));
    });

    it('un archivo que falla no detiene a los demás: lo ya guardado queda en la lista', async () => {
      const { componente, gestor } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      gestor.guardarArchivo.mockImplementation((f: any) =>
        f.nombre === 'b.pdf' ? throwError(() => ({ status: 504 })) : of({ Id: 'x', Enlace: `enlace-${f.nombre}` }),
      );
      await iniciar(componente, documentos('a.pdf', 'b.pdf', 'c.pdf'));
      expect(componente.documentos.map((d) => d.nombre).sort()).toEqual(['a.pdf', 'c.pdf']);
    });

    it('abre el modal bloqueante con el estado de cada archivo', async () => {
      const { componente, dialog } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      await iniciar(componente, documentos('a.pdf'));
      const [, config] = dialog.open.mock.calls[0];
      expect(config.disableClose).toBe(true);
      expect(config.data.estado.items[0]).toMatchObject({ nombre: 'a.pdf', estado: 'guardado' });
    });
  });

  describe('cargue bloqueado con la pantalla abierta', () => {
    it('relee el cargue antes de cada archivo y, si ya está bloqueado, no sube nada', async () => {
      const { componente, gestor, crud } = crear([environment.ROL.JEFE_DEPENDENCIA], { enRevisionServidor: false });
      await iniciar(componente, documentos('a.pdf', 'b.pdf'));
      expect(crud.get).toHaveBeenCalledWith(expect.stringContaining('accion-mejora?query=_id:accion1'));
      expect(gestor.guardarArchivo).not.toHaveBeenCalled();
      expect(componente.habilitado).toBe(false);
    });

    it('si se bloquea a mitad del cargue, guarda lo anterior y detiene el resto con un mensaje claro', async () => {
      const { componente, gestor, crud, dialog } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      crud.get.mockReturnValueOnce(of({ Data: [{ en_revision: true }] })).mockReturnValue(of({ Data: [{ en_revision: false }] }));
      await iniciar(componente, documentos('a.pdf', 'b.pdf'));
      expect(gestor.guardarArchivo).toHaveBeenCalledTimes(1);
      const estado = dialog.open.mock.calls[0][1].data.estado;
      expect(estado.items.map((i: any) => i.estado)).toEqual(['guardado', 'error']);
      expect(estado.items[1].error).toContain('bloqueado');
      expect(componente.habilitado).toBe(false);
    });

    it('con el cargue habilitado sube normalmente', async () => {
      const { componente, gestor } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      await iniciar(componente, documentos('a.pdf'));
      expect(gestor.guardarArchivo).toHaveBeenCalledTimes(1);
      expect(componente.habilitado).toBe(true);
    });
  });

  describe('reintento', () => {
    it('antes de reintentar compara con los documentos de la acción y no duplica los que sí llegaron', async () => {
      const { componente, gestor, referencias, dialog } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      gestor.guardarArchivo.mockImplementation((f: any) =>
        f.nombre === 'a.pdf' ? throwError(() => ({ status: 0 })) : f.nombre === 'b.pdf' ? throwError(() => ({ status: 0 })) : of({ Id: 'x', Enlace: 'e' }),
      );
      await iniciar(componente, documentos('a.pdf', 'b.pdf', 'c.pdf'));
      const { estado, reintentar } = dialog.open.mock.calls[0][1].data;
      expect(estado.items.map((i: any) => i.estado)).toEqual(['error', 'error', 'guardado']);

      // En el servidor ya estaba a.pdf (la respuesta se perdió); b.pdf no llegó
      referencias.consultarDocumentosPaginados.mockImplementation((_id: string, _tipo: number, consulta: any) =>
        of({ documentos: [], total: consulta?.nombreExacto === 'a.pdf' ? 1 : 0 }),
      );
      gestor.guardarArchivo.mockImplementation((f: any) => of({ Id: 'x', Enlace: `enlace-${f.nombre}` }));
      gestor.guardarArchivo.mockClear();
      reintentar();
      await new Promise((r) => setTimeout(r));
      await new Promise((r) => setTimeout(r));

      // Se pregunta solo por los nombres que no se guardaron (no por c.pdf, ya guardado), de a uno y sin traer la lista
      const porNombre = referencias.consultarDocumentosPaginados.mock.calls.filter((c: any[]) => c[2]?.nombreExacto);
      expect(porNombre.map((c: any[]) => c[2].nombreExacto)).toEqual(['a.pdf', 'b.pdf']);
      expect(porNombre.every((c: any[]) => c[0] === 'accion1' && c[2].limit === 1)).toBe(true);
      expect(gestor.guardarArchivo.mock.calls.map((c: any) => c[0].nombre)).toEqual(['b.pdf']);
      expect(estado.items.map((i: any) => i.estado)).toEqual(['guardado', 'guardado', 'guardado']);
      expect(estado.items[0].yaExistia).toBe(true);
    });

    it('si no puede verificar lo ya guardado, no reintenta', async () => {
      const { componente, gestor, referencias, dialog, alertas } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      gestor.guardarArchivo.mockImplementation(() => throwError(() => ({ status: 0 })));
      await iniciar(componente, documentos('a.pdf'));
      referencias.consultarDocumentosPaginados.mockReturnValue(throwError(() => new Error('sin red')));
      gestor.guardarArchivo.mockClear();
      dialog.open.mock.calls[0][1].data.reintentar();
      await new Promise((r) => setTimeout(r));
      await new Promise((r) => setTimeout(r));
      expect(gestor.guardarArchivo).not.toHaveBeenCalled();
      expect(alertas.showErrorAlert).toHaveBeenCalledWith(expect.stringContaining('no se reintentó'));
    });
  });

  describe('lista paginada de evidencias', () => {
    const pagina = (n: number, total: number) => of({ documentos: Array.from({ length: n }, (_, i) => ({ _id: `d${i}`, nuxeo_enlace: 'e', metadatos: { nombre: `x${i}.pdf` } })), total });

    it('al terminar un cargue recarga la primera página desde el servidor', async () => {
      const { componente, referencias } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      referencias.consultarDocumentosPaginados.mockReturnValue(pagina(3, 3));
      await iniciar(componente, documentos('a.pdf', 'b.pdf'));
      const ultima = referencias.consultarDocumentosPaginados.mock.calls.at(-1)!;
      expect(ultima[0]).toBe('accion1');
      expect(ultima[2]).toEqual(expect.objectContaining({ limit: 10, offset: 0 }));
      expect(componente.documentos).toHaveLength(3);
      expect(componente.totalGuardados).toBe(3);
    });

    it('con filtros activos, un cargue nuevo los limpia para que se vea lo recién guardado', async () => {
      const { componente } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      componente.textoBusqueda = 'acta';
      componente.tipoFiltro = 'pdf';
      componente.pagina = 2;
      await iniciar(componente, documentos('a.pdf'));
      expect(componente.hayFiltros).toBe(false);
      expect(componente.pagina).toBe(0);
    });

    it('cambiar de página pide esa página; buscar vuelve a la primera con el texto', async () => {
      const { componente, referencias } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      referencias.consultarDocumentosPaginados.mockReturnValue(pagina(10, 35));
      componente.alCambiarPagina({ pageIndex: 2, pageSize: 10, length: 35 } as any);
      await new Promise((r) => setTimeout(r));
      expect(referencias.consultarDocumentosPaginados.mock.calls.at(-1)![2]).toEqual(expect.objectContaining({ limit: 10, offset: 20 }));

      componente.textoBusqueda = 'acta';
      componente.aplicarFiltros();
      await new Promise((r) => setTimeout(r));
      expect(componente.pagina).toBe(0);
      expect(referencias.consultarDocumentosPaginados.mock.calls.at(-1)![2]).toEqual(expect.objectContaining({ texto: 'acta', offset: 0 }));
    });

    it('con filtros el total del encabezado no cambia: es el de la acción', async () => {
      const { componente, referencias } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      referencias.consultarDocumentosPaginados.mockReturnValue(pagina(10, 35));
      await componente.cargarEvidencias();
      expect(componente.documentosGuardados).toBe(35);
      referencias.consultarDocumentosPaginados.mockReturnValue(pagina(2, 2));
      componente.textoBusqueda = 'acta';
      await componente.cargarEvidencias();
      expect(componente.totalDocumentos).toBe(2);
      expect(componente.documentosGuardados).toBe(35);
    });

    it('si borra lo último de la página vuelve a la anterior', async () => {
      const { componente, referencias } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      componente.pagina = 3;
      referencias.consultarDocumentosPaginados
        .mockReturnValueOnce(of({ documentos: [], total: 30 }))
        .mockReturnValue(pagina(10, 30));
      await componente.cargarEvidencias();
      expect(componente.pagina).toBe(2);
      expect(componente.documentos).toHaveLength(10);
    });

    it('si la consulta falla conserva lo que se veía y avisa', async () => {
      const { componente, referencias, alertas } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      referencias.consultarDocumentosPaginados.mockReturnValue(pagina(2, 2));
      await componente.cargarEvidencias();
      referencias.consultarDocumentosPaginados.mockReturnValue(throwError(() => new Error('sin red')));
      await componente.cargarEvidencias();
      expect(componente.documentos).toHaveLength(2);
      expect(componente.errorEvidencias).toBe(true);
      expect(alertas.showErrorAlert).toHaveBeenCalled();
    });
  });

  describe('salir de la pantalla', () => {
    it('no deja salir ni recargar mientras hay archivos subiéndose', () => {
      const { componente, alertas } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      expect(componente.puedeSalir()).toBe(true);
      componente.subiendoEvidencias = true;
      expect(componente.puedeSalir()).toBe(false);
      expect(alertas.showErrorAlert).toHaveBeenCalled();
      const evento = { preventDefault: jest.fn(), returnValue: undefined as any } as any;
      componente.avisarAntesDeSalir(evento);
      expect(evento.preventDefault).toHaveBeenCalled();
      expect(evento.returnValue).toBe('');
    });

    it('sin carga en curso no interfiere con la recarga', () => {
      const { componente } = crear([environment.ROL.JEFE_DEPENDENCIA]);
      const evento = { preventDefault: jest.fn() } as any;
      componente.avisarAntesDeSalir(evento);
      expect(evento.preventDefault).not.toHaveBeenCalled();
    });
  });
});
