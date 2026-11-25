import { of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { NotificacionesService } from './notificaciones.service';

describe('NotificacionesService · destinatarios de prueba', () => {
  const original = { habilitadas: environment['NOTIFICACIONES_HABILITADAS'], prueba: environment['NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA'] };
  const reales = { ToAddresses: ['tercero@udistrital.edu.co'], CcAddresses: ['cc@udistrital.edu.co'], BccAddresses: ['bcc@udistrital.edu.co'] };

  afterEach(() => {
    environment['NOTIFICACIONES_HABILITADAS'] = original.habilitadas;
    environment['NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA'] = original.prueba;
  });

  function crear(prueba: string[]) {
    environment['NOTIFICACIONES_HABILITADAS'] = true;
    environment['NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA'] = prueba;
    const mid = { post: jest.fn(() => of({ Status: 200 })) };
    return { servicio: new NotificacionesService(mid as any), mid };
  }

  it('sin destinatarios de prueba envía a los reales', () => {
    const { servicio, mid } = crear([]);
    servicio.enviarNotificacionPlantilla(reales, 'SISIFO_PM_X', { a: '1' }).subscribe();
    expect((mid.post.mock.calls as any[][])[0][1].Destinations[0].Destination).toEqual(reales);
  });

  it('con destinatarios de prueba reemplaza To, CC y BCC y conserva las variables', () => {
    const { servicio, mid } = crear(['buzon@yopmail.com']);
    servicio.enviarNotificacionPlantilla(reales, 'SISIFO_PM_X', { a: '1' }).subscribe();
    const destino = (mid.post.mock.calls as any[][])[0][1].Destinations[0];
    expect(destino.Destination).toEqual({ ToAddresses: ['buzon@yopmail.com'], CcAddresses: [], BccAddresses: [] });
    expect(destino.ReplacementTemplateData).toEqual({ a: '1' });
  });

  it('ignora valores que no son correos y, si no queda ninguno, no cambia los destinatarios', () => {
    const { servicio, mid } = crear(['', 'sin-arroba']);
    servicio.enviarNotificacionPlantilla(reales, 'SISIFO_PM_X', {}).subscribe();
    expect((mid.post.mock.calls as any[][])[0][1].Destinations[0].Destination).toEqual(reales);
  });
});
