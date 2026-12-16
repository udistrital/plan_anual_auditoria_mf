import type { AccionGestion } from "src/app/shared/data/models/plan-mejoramiento/plan-mejoramiento.models";
import {
  botonAuditado,
  botonAuditor,
  botonesCargueVisibles,
  mensajeErrorCargueMasivo,
  porcentaje,
  textoResultadoCargue,
  textoVencimiento,
  textosCargueMasivo,
} from "./gestion-acciones.utilidades";

const accion = (extra: Partial<AccionGestion> = {}): AccionGestion => ({
  accion_id: "ac1", plan_mejoramiento_id: "p1", auditoria_id: "a1", no_auditoria: "1",
  nombre_auditoria: "Sistemas", tipo_evaluacion_nombre: "Auditoría Interna", no_hallazgo: "1.1.1",
  descripcion_hallazgo: "Hallazgo", no_accion: "2025-1.1", tipo_accion_nombre: "Correctiva",
  descripcion_accion: "Acción", dependencia_lider: "Oficina A", dependencias_apoyo: [],
  auditores_plan: [], fecha_inicio: null, fecha_fin: null, en_revision: false, total_soportes: 0,
  calificacion: null, fecha_calificacion: null, grupo: "PENDIENTE_HABILITAR", eficaz: false,
  en_riesgo: false, dias_para_vencer: null, auditor_plan_asignado: false, ...extra,
});

describe("botonAuditado", () => {
  it("con el cargue abierto ofrece Registrar Avances como botón primario", () => {
    const boton = botonAuditado(accion({ grupo: "CARGUE_ABIERTO" }));
    expect(boton.etiqueta).toBe("Registrar Avances");
    expect(boton.primario).toBe(true);
  });

  it("en una acción calificada ofrece Ver Calificación", () => {
    expect(botonAuditado(accion({ grupo: "CALIFICADAS" })).etiqueta).toBe("Ver Calificación");
  });

  it.each(["EN_REVISION", "PENDIENTE_HABILITAR"] as const)("en %s ofrece Ver Acción", (grupo) => {
    const boton = botonAuditado(accion({ grupo }));
    expect(boton.etiqueta).toBe("Ver Acción");
    expect(boton.primario).toBe(false);
  });
});

describe("botonAuditor", () => {
  it("el auditor del plan puede habilitar el cargue de una acción pendiente", () => {
    const boton = botonAuditor(accion({ grupo: "PENDIENTE_HABILITAR", auditor_plan_asignado: true }));
    expect(boton.etiqueta).toBe("Habilitar Cargue");
    expect(boton.primario).toBe(true);
  });

  it("el auditor del plan puede calificar una acción en revisión", () => {
    expect(botonAuditor(accion({ grupo: "EN_REVISION", auditor_plan_asignado: true })).etiqueta).toBe("Calificar");
  });

  it("quien no es auditor del plan solo ve la acción en revisión", () => {
    expect(botonAuditor(accion({ grupo: "EN_REVISION", auditor_plan_asignado: false })).etiqueta).toBe("Ver Acción");
  });

  it("en una acción calificada ofrece Ver Calificación", () => {
    expect(botonAuditor(accion({ grupo: "CALIFICADAS", auditor_plan_asignado: true })).etiqueta).toBe("Ver Calificación");
  });

  it("con el cargue abierto ofrece Ver Acción", () => {
    expect(botonAuditor(accion({ grupo: "CARGUE_ABIERTO", auditor_plan_asignado: true })).etiqueta).toBe("Ver Acción");
  });
});

describe("textoVencimiento", () => {
  it("es null sin fecha de fin", () => {
    expect(textoVencimiento(accion({ en_riesgo: true, dias_para_vencer: null }))).toBeNull();
  });

  it("indica que vence hoy", () => {
    expect(textoVencimiento(accion({ en_riesgo: true, dias_para_vencer: 0 }))?.texto).toBe("Vence hoy");
  });

  it("indica los días que faltan", () => {
    expect(textoVencimiento(accion({ en_riesgo: true, dias_para_vencer: 5 }))?.texto).toBe("Vence en 5 día(s)");
  });

  it("indica los días de vencida", () => {
    const vencimiento = textoVencimiento(accion({ en_riesgo: true, dias_para_vencer: -3 }));
    expect(vencimiento?.texto).toBe("Vencida hace 3 día(s)");
    expect(vencimiento?.clase).toBe("plazo-vencido");
  });

  it("es null si la acción no está en riesgo", () => {
    expect(textoVencimiento(accion({ en_riesgo: false, dias_para_vencer: 5 }))).toBeNull();
    expect(textoVencimiento(accion({ en_riesgo: false, dias_para_vencer: -3 }))).toBeNull();
  });
});

describe("porcentaje", () => {
  it("redondea a un decimal", () => {
    expect(porcentaje(11, 38)).toBe(28.9);
  });

  it("es 0 sin total", () => {
    expect(porcentaje(0, 0)).toBe(0);
  });
});

describe("cargue masivo de todas las acciones (#980)", () => {
  it("el texto de confirmación aclara que aplica a todas, sin importar plan ni filtros", () => {
    const bloquear = textosCargueMasivo(false);
    expect(bloquear.titulo).toBe("Bloquear cargue de todas las acciones");
    expect(bloquear.mensaje).toContain("todos los planes y vigencias");
    expect(bloquear.mensaje).toContain("sin importar los filtros");
    expect(bloquear.mensaje).toContain("no podrán subir evidencias");

    const habilitar = textosCargueMasivo(true);
    expect(habilitar.titulo).toBe("Habilitar cargue de todas las acciones");
    expect(habilitar.mensaje).toContain("podrán subir evidencias");
  });

  it("el resultado distingue lo que cambió, lo que ya estaba y cuando no hay acciones", () => {
    expect(textoResultadoCargue(false, { total: 5, actualizadas: 3 })).toBe("Se ha bloqueado el cargue de 3 de 5 acción(es).");
    expect(textoResultadoCargue(true, { total: 5, actualizadas: 5 })).toBe("Se ha habilitado el cargue de 5 de 5 acción(es).");
    expect(textoResultadoCargue(false, { total: 4, actualizadas: 0 })).toContain("ya estaba bloqueado");
    expect(textoResultadoCargue(true, { total: 0, actualizadas: 0 })).toContain("No hay acciones");
    expect(textoResultadoCargue(true, undefined)).toContain("No hay acciones");
  });

  it("el mensaje de error depende del estado HTTP", () => {
    expect(mensajeErrorCargueMasivo(403)).toContain("no tiene permiso");
    expect(mensajeErrorCargueMasivo(502)).toContain("se devolvieron las ya cambiadas");
    expect(mensajeErrorCargueMasivo(500)).toBe("No se pudo cambiar el cargue de las acciones.");
    expect(mensajeErrorCargueMasivo()).toBe("No se pudo cambiar el cargue de las acciones.");
  });
});

describe("botones del cargue masivo según el estado global (#980)", () => {
  it("todas bloqueadas: solo «Habilitar»", () => {
    expect(botonesCargueVisibles({ total: 23, habilitadas: 0 })).toEqual({ bloquear: false, habilitar: true });
  });
  it("todas habilitadas: solo «Bloquear»", () => {
    expect(botonesCargueVisibles({ total: 23, habilitadas: 23 })).toEqual({ bloquear: true, habilitar: false });
  });
  it("mezcladas: los dos", () => {
    expect(botonesCargueVisibles({ total: 23, habilitadas: 5 })).toEqual({ bloquear: true, habilitar: true });
  });
  it("sin acciones: ninguno", () => {
    expect(botonesCargueVisibles({ total: 0, habilitadas: 0 })).toEqual({ bloquear: false, habilitar: false });
  });
  it("estado desconocido: los dos", () => {
    expect(botonesCargueVisibles(null)).toEqual({ bloquear: true, habilitar: true });
  });
});
