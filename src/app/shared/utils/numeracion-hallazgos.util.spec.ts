import { numerarHallazgos, numeroTema } from './numeracion-hallazgos.util';

describe('numeracion-hallazgos.util', () => {
  const temas = [
    {
      activo: true,
      subtema: [
        { _id: 's1', activo: true },
        { _id: 's2', activo: false },
        { _id: 's3', activo: true },
      ],
    },
    { activo: false, subtema: [{ _id: 's9', activo: true }] },
    { activo: true, subtema: [{ _id: 's4', activo: true }] },
  ];

  const numeros = (hallazgos: any[]) =>
    numerarHallazgos(temas, hallazgos).map((h) => [h.hallazgoId, h.numero]);

  it('numera los temas dentro de la sección 2', () => {
    expect([0, 1].map(numeroTema)).toEqual(['2.1', '2.2']);
  });

  it('usa un consecutivo por tema que no se reinicia en cada eje temático', () => {
    expect(
      numeros([
        { _id: 'h1', subtema_id: 's1' },
        { _id: 'h2', subtema_id: 's1' },
        { _id: 'h3', subtema_id: 's3' },
        { _id: 'h4', subtema_id: 's4' },
      ]),
    ).toEqual([['h1', '2.1.1'], ['h2', '2.1.2'], ['h3', '2.1.3'], ['h4', '2.2.1']]);
  });

  it('omite rechazados, inactivos y los de ejes o temas inactivos', () => {
    expect(
      numeros([
        { _id: 'h1', subtema_id: 's1', rechazado: true },
        { _id: 'h2', subtema_id: 's1', activo: false },
        { _id: 'h3', subtema_id: 's2' },
        { _id: 'h4', subtema_id: 's9' },
        { _id: 'h5', subtema_id: 's3' },
      ]),
    ).toEqual([['h5', '2.1.1']]);
  });

  it('tolera datos nulos', () => {
    expect(numerarHallazgos(null as any, null as any)).toEqual([]);
  });
});
