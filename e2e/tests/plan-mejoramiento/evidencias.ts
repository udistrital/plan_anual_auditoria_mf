/**
 * Archivos de prueba para las evidencias de avance (#980). El PDF y el XLSX son reales (`fixtures/`); el resto es
 * sintético: el gestor documental no valida el contenido, solo que el base64 tenga al menos 1000 caracteres.
 */
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

const FIXTURES = path.resolve(__dirname, '../../fixtures');

function sintetico(ruta: string, cabecera: number[], bytes: number) {
  fs.writeFileSync(ruta, Buffer.concat([Buffer.from(cabecera), crypto.randomBytes(bytes)]));
  return ruta;
}

export interface ArchivosDePrueba {
  pdf: string;
  xlsx: string;
  png: string;
  zip: string;
  docx: string;
  /** Formato no permitido (se rechaza en el selector). */
  txt: string;
  exe: string;
}

/** Crea en `carpeta` los archivos de prueba con el marcador E2E en el nombre. */
export function archivosDePrueba(carpeta: string, marcador: string): ArchivosDePrueba {
  fs.mkdirSync(carpeta, { recursive: true });
  const pdf = path.join(carpeta, `${marcador}-acta.pdf`);
  const xlsx = path.join(carpeta, `${marcador}-matriz.xlsx`);
  fs.copyFileSync(path.join(FIXTURES, 'acta-e2e.pdf'), pdf);
  fs.copyFileSync(path.join(FIXTURES, 'cargue-masivo-e2e.xlsx'), xlsx);
  const txt = path.join(carpeta, `${marcador}-nota.txt`);
  fs.writeFileSync(txt, 'no es un formato permitido');
  return {
    pdf,
    xlsx,
    png: sintetico(path.join(carpeta, `${marcador}-foto.png`), [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 4000),
    zip: sintetico(path.join(carpeta, `${marcador}-soportes.zip`), [0x50, 0x4b, 0x03, 0x04], 4000),
    docx: sintetico(path.join(carpeta, `${marcador}-informe.docx`), [0x50, 0x4b, 0x03, 0x04], 4000),
    txt,
    exe: sintetico(path.join(carpeta, `${marcador}-programa.exe`), [0x4d, 0x5a], 3000),
  };
}

/** Archivo sintético de `megas` MB (para el límite de tamaño y la prueba de carga pesada). */
export function archivoPesado(ruta: string, megas: number): string {
  fs.writeFileSync(ruta, crypto.randomBytes(Math.round(megas * 1024 * 1024)));
  return ruta;
}
