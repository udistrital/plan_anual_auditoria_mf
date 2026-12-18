import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { ModalVerDocumentoComponent } from './modal-ver-documento.component';

/** El componente está declarado en un módulo (no es standalone): se declara aquí con sus datos de diálogo. */
async function crear(data: any): Promise<ComponentFixture<ModalVerDocumentoComponent>> {
  await TestBed.configureTestingModule({
    declarations: [ModalVerDocumentoComponent],
    providers: [
      { provide: MAT_DIALOG_DATA, useValue: data },
      { provide: MatDialogRef, useValue: { close: jest.fn() } },
    ],
    schemas: [NO_ERRORS_SCHEMA],
  }).compileComponents();
  const fixture = TestBed.createComponent(ModalVerDocumentoComponent);
  fixture.detectChanges();
  return fixture;
}

describe('ModalVerDocumentoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('con un PDF en base64 usa el visor de siempre', async () => {
    const fixture = await crear(btoa('%PDF-1.4'));
    expect(fixture.componentInstance.modoImagen).toBe(false);
    expect(fixture.componentInstance.base64Actual).toBe(btoa('%PDF-1.4'));
  });

  it('con una imagen arma el data URL con su tipo y no usa el visor de PDF', async () => {
    const fixture = await crear({ modoImagen: true, base64: 'AAAA', tipo: 'image/png', titulo: 'foto.png' });
    const componente = fixture.componentInstance;
    expect(componente.modoImagen).toBe(true);
    expect(componente.imagenSrc).toBe('data:image/png;base64,AAAA');
    expect(componente.tituloImagen).toBe('foto.png');
    expect(componente.documentoSrc).toBeUndefined();
  });

  it('rechaza un tipo que no sea jpeg ni png (no arma un data URL arbitrario)', async () => {
    const fixture = await crear({ modoImagen: true, base64: 'AAAA', tipo: 'image/svg+xml', titulo: 'x.svg' });
    expect(fixture.componentInstance.modoImagen).toBe(false);
    expect(fixture.componentInstance.imagenSrc).toBe('');
  });
});
