import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RegistrarPlanComponent } from './components/plan-de-mejoramiento/ tabla-plan-mejoramiento/registrar-plan/registrar-plan.component';
import { VerPlanComponent } from './components/plan-de-mejoramiento/ver-plan/ver-plan.component';
import { GestionAccionesComponent } from './components/gestion-acciones/gestion-acciones.component';
import { RegistroAvancesComponent } from './components/gestion-acciones/registro-avances/registro-avances.component';
import { FormulacionPlanesComponent } from './components/formulacion-planes/formulacion-planes.component';
import { ConsultaEjecutoresComponent } from './components/ejecutor-dependencia/consulta-ejecutores/consulta-ejecutores.component';
import { AsignarEjecutorComponent } from './components/ejecutor-dependencia/asignar-ejecutor/asignar-ejecutor.component';
import { AsignarPlanesComponent } from './components/asignar-planes/asignar-planes.component';

const routes: Routes = [
  {
    // Los enlaces guardados a la raíz del módulo siguen llegando a Formulación de Planes
    path: '',
    redirectTo: 'formulacion-planes',
    pathMatch: 'full',
  },
  {
    // «Asignar Planes» del menú (#978): vista propia para asignar los auditores de cada plan.
    // Los roles que no asignan auditores se redirigen a formulacion-planes (AsignarPlanesComponent).
    path: 'asignar-auditores',
    component: AsignarPlanesComponent,
  },
  {
    path: 'registrar-plan/:id',
    component: RegistrarPlanComponent,
  },
  {
    path: 'ver-plan/:id',
    component: VerPlanComponent,
  },
  {
    path: 'gestion-acciones',
    component: GestionAccionesComponent,
  },
  {
    path: 'gestion-acciones',
    children: [
      {
        path: 'registrar-avances/:id',
        component: RegistroAvancesComponent,
      },
      {
        // Misma vista: el auditor asignado al plan revisa las evidencias y califica
        path: 'revisar/:id',
        component: RegistroAvancesComponent,
      }
    ]
  },
  {
    path: 'formulacion-planes',
    component: FormulacionPlanesComponent,
  },
  {
    path: 'ejecutor-dependencia',
    component: ConsultaEjecutoresComponent,
  },
  {
    path: 'ejecutor-dependencia',
    children: [
      {
        path: 'asignar-ejecutor',
        component: AsignarEjecutorComponent,
      },
    ],
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class PlanesRoutingModule {}