import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';

import { PlanesRoutingModule } from './plan-mejoramiento-routing.module';
import { SharedModule } from '../../shared/shared.module';

import { ModalAsignacionAuditoresComponent } from './components/formulacion-planes/vista-auditor/modal-asignacion-auditores/modal-asignacion-auditores.component';
import { RegistrarPlanComponent } from './components/plan-de-mejoramiento/ tabla-plan-mejoramiento/registrar-plan/registrar-plan.component';
import { TablaHallazgosComponent } from './components/plan-de-mejoramiento/ tabla-plan-mejoramiento/registrar-plan/tabla-hallazgos/tabla-hallazgos.component';
import { ModalRegistrarAccionComponent } from './components/plan-de-mejoramiento/ tabla-plan-mejoramiento/registrar-plan/modal-registrar-accion/modal-registrar-accion.component';
import { ModalObservacionAccionComponent } from './components/plan-de-mejoramiento/ tabla-plan-mejoramiento/registrar-plan/modal-observacion-accion/modal-observacion-accion.component';
import { ModalHistorialObservacionesAccionComponent } from './components/plan-de-mejoramiento/ tabla-plan-mejoramiento/registrar-plan/modal-historial-observaciones-accion/modal-historial-observaciones-accion.component';
import { ModalRemitirHallazgoComponent } from './components/plan-de-mejoramiento/ tabla-plan-mejoramiento/registrar-plan/modal-remitir-hallazgo/modal-remitir-hallazgo.component';
import { ModalResponderRemisionComponent } from './components/plan-de-mejoramiento/ tabla-plan-mejoramiento/registrar-plan/modal-responder-remision/modal-responder-remision.component';
import { ModalRechazoPlanComponent } from './components/plan-de-mejoramiento/ver-plan/modal-rechazo-plan/modal-rechazo-plan.component';
import { VerPlanComponent } from './components/plan-de-mejoramiento/ver-plan/ver-plan.component';
import { ModalAprobacionPlanComponent } from './components/plan-de-mejoramiento/ver-plan/modal-aprobacion-plan/modal-aprobacion-plan.component';
import { ModalFechaInicioPlanComponent } from './components/plan-de-mejoramiento/ver-plan/modal-fecha-inicio-plan/modal-fecha-inicio-plan.component';
import { ModalAsignarEjecutoresPlanComponent } from './components/plan-de-mejoramiento/ver-plan/modal-asignar-ejecutores-plan/modal-asignar-ejecutores-plan.component';
import { GestionAccionesComponent } from './components/gestion-acciones/gestion-acciones.component';
import { MaterialModule } from 'src/app/shared/modules/material.module';
import { RegistroAvancesComponent } from './components/gestion-acciones/registro-avances/registro-avances.component';
import { FormularioCalificacionComponent } from './components/gestion-acciones/registro-avances/formulario-calificacion/formulario-calificacion.component';
import { PanelFichaAccionComponent } from './components/gestion-acciones/registro-avances/panel-ficha-accion/panel-ficha-accion.component';
import { PanelHistorialCalificacionesComponent } from './components/gestion-acciones/registro-avances/panel-historial-calificaciones/panel-historial-calificaciones.component';
import { ProgresoCargueEvidenciasComponent } from './components/gestion-acciones/registro-avances/progreso-cargue-evidencias/progreso-cargue-evidencias.component';
import { PanelForoAccionComponent } from './components/gestion-acciones/registro-avances/panel-foro-accion/panel-foro-accion.component';
import { FormulacionPlanesComponent } from './components/formulacion-planes/formulacion-planes.component';
import { VistaAuditadoComponent } from './components/formulacion-planes/vista-auditado/vista-auditado.component';
import { VistaAuditorComponent } from './components/formulacion-planes/vista-auditor/vista-auditor.component';
import { VistaAuditadoAccionesComponent } from './components/gestion-acciones/vista-auditado/vista-auditado-acciones.component';
import { VistaAuditorAccionesComponent } from './components/gestion-acciones/vista-auditor/vista-auditor-acciones.component';
import { ConsultaEjecutoresComponent } from './components/ejecutor-dependencia/consulta-ejecutores/consulta-ejecutores.component';
import { AsignarEjecutorComponent } from './components/ejecutor-dependencia/asignar-ejecutor/asignar-ejecutor.component';
import { DetallePlanesDependenciaComponent } from './components/ejecutor-dependencia/detalle-planes-dependencia/detalle-planes-dependencia.component';
import { AsignarPlanesComponent } from './components/asignar-planes/asignar-planes.component';
import { PanelFirmaPlanComponent } from './components/plan-de-mejoramiento/panel-firma-plan/panel-firma-plan.component';
import { TableroControlComponent } from './components/tablero-control/tablero-control.component';
import { PanelTableroComponent } from './components/tablero-control/panel-tablero/panel-tablero.component';

@NgModule({
  declarations: [
    ModalAsignacionAuditoresComponent,
    RegistrarPlanComponent,
    TablaHallazgosComponent,
    ModalRegistrarAccionComponent,
    ModalRemitirHallazgoComponent,
    ModalResponderRemisionComponent,
    RegistroAvancesComponent,
    FormularioCalificacionComponent,
    PanelFichaAccionComponent,
    PanelHistorialCalificacionesComponent,
    PanelForoAccionComponent,
    ProgresoCargueEvidenciasComponent,
    ModalObservacionAccionComponent,
    ModalHistorialObservacionesAccionComponent,
    ModalRechazoPlanComponent,
    VerPlanComponent,
    ModalAprobacionPlanComponent,
    ModalFechaInicioPlanComponent,
    ModalAsignarEjecutoresPlanComponent,
    GestionAccionesComponent,
    FormulacionPlanesComponent,
    VistaAuditadoComponent,
    VistaAuditorComponent,
    VistaAuditadoAccionesComponent,
    VistaAuditorAccionesComponent,
    ConsultaEjecutoresComponent,
    AsignarEjecutorComponent,
    DetallePlanesDependenciaComponent,
    AsignarPlanesComponent,
    PanelFirmaPlanComponent,
    TableroControlComponent,
    PanelTableroComponent,
  ],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    SharedModule,
    PlanesRoutingModule,
    MaterialModule,
  ],
})
export class PlanesModule { }