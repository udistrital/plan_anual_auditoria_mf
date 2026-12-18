/**
 * Limpieza de todo lo que cuelga de una auditoría a lo largo de su ciclo (Planeación, Ejecución y el plan de mejoramiento
 * que nace al aprobar el informe final). Borrado LÓGICO por el CRUD (DELETE = activo:false), solo de lo que pertenece a la
 * auditoría indicada. Se registra con `limpieza.registrar` apenas se conoce el id de la auditoría y corre aunque falle el
 * escenario. Nota: no reemplaza al script de limpieza por vigencia del equipo (borrado duro en Mongo), lo complementa.
 */
import { borrarLoDelPlan, type ApiCrud } from '../plan-mejoramiento/semilla-ciclo';

/** Colecciones que cuelgan directamente de la auditoría: [colección, campo que la liga]. */
const DE_LA_AUDITORIA: [string, string][] = [
  ['actividad', 'auditoria_id'],
  ['hallazgo', 'auditoria_id'],
  ['auditoria-estado', 'auditoria_id'],
  ['auditor', 'auditoria_id'],
];

export async function borrarLoDeLaAuditoria(api: ApiCrud, auditoriaId: string): Promise<string> {
  let borrados = 0;
  const quitar = async (coleccion: string, id: string) => {
    await api.borrar(coleccion, id);
    borrados++;
  };

  // Plan de mejoramiento (si el informe final llegó a aprobarse) y todo lo suyo: acciones, estados, auditores, calificaciones
  for (const plan of await api.listar(`plan-mejoramiento?query=auditoria_id:${auditoriaId},activo:true&limit=0`)) {
    for (const accion of await api.listar(`accion-mejora?query=plan_mejoramiento_id:${plan._id},activo:true&limit=0`)) {
      for (const c of await api.listar(`calificacion-accion?query=accion_mejora_id:${accion._id},activo:true&limit=0`)) await quitar('calificacion-accion', c._id);
      for (const d of await api.listar(`documento?query=referencia_id:${accion._id},activo:true&limit=0`)) await quitar('documento', d._id);
    }
    borrados += await borrarLoDelPlan(api, plan._id);
    await quitar('plan-mejoramiento', plan._id);
  }

  // Informe y su árbol de aspectos evaluados
  for (const informe of await api.listar(`informe?query=auditoria_id:${auditoriaId},activo:true&limit=0`)) {
    for (const tema of await api.listar(`tema?query=informe_id:${informe._id},activo:true&limit=0`)) {
      for (const subtema of await api.listar(`subtema?query=tema_id:${tema._id},activo:true&limit=0`)) await quitar('subtema', subtema._id);
      await quitar('tema', tema._id);
    }
    for (const d of await api.listar(`documento?query=referencia_id:${informe._id},activo:true&limit=0`)) await quitar('documento', d._id);
    await quitar('informe', informe._id);
  }

  // Observaciones del auditado sobre cada hallazgo (se borran antes que los hallazgos)
  for (const h of await api.listar(`hallazgo?query=auditoria_id:${auditoriaId},activo:true&limit=0`)) {
    for (const o of await api.listar(`observacion?query=hallazgo_id:${h._id},activo:true&limit=0`)) await quitar('observacion', o._id);
  }

  // Documentos de la propia auditoría (programa de trabajo, oficio, cartas, compromiso ético, informes)
  for (const d of await api.listar(`documento?query=referencia_id:${auditoriaId},activo:true&limit=0`)) await quitar('documento', d._id);
  for (const [coleccion, campo] of DE_LA_AUDITORIA) {
    for (const r of await api.listar(`${coleccion}?query=${campo}:${auditoriaId},activo:true&limit=0`)) await quitar(coleccion, r._id);
  }
  return `${borrados} registros`;
}
