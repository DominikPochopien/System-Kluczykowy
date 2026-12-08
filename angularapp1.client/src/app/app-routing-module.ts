import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { adminGuard, authGuard, employeeGuard, guestGuard } from './guards/auth.guard';
import { HomeComponent } from './home/home.component';
import { LoginComponent } from './login/login.component';

// Logowanie i panel pracownika są w paczce startowej (pierwszy ekran po wejściu).
// Panel admina, inwentaryzacja, skaner i szczegóły klucza ładują się dopiero przy wejściu
// na trasę (lazy loading) – razem z ciężkimi bibliotekami (qrcode, jszip, html5-qrcode).
const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', component: LoginComponent, canActivate: [guestGuard] },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./admin/admin.component').then((m) => m.AdminComponent),
  },
  {
    path: 'inventory',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./inventory/inventory.component').then((m) => m.InventoryComponent),
  },
  { path: 'panel', component: HomeComponent, canActivate: [employeeGuard] },
  {
    path: 'scanner',
    canActivate: [authGuard],
    loadComponent: () => import('./scanner/scanner.component').then((m) => m.ScannerComponent),
  },
  {
    path: 'key/:code',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./key-details/key-details.component').then((m) => m.KeyDetailsComponent),
  },
  { path: '**', redirectTo: 'login' },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
