import { Component, OnInit, inject, input, signal, computed, effect, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, forkJoin } from 'rxjs';
import { RolesService } from '../../core/services/roles.service';
import { UsuariosService } from '../../core/services/usuarios.service';
import { SesionService } from '../../core/services/sesion.service';
import { Rol, Permiso, RespuestaCambioRol } from '../../core/models/rol.model';
import { Aplicacion } from '../../core/models/usuario.model';
import { RegistroBitacora } from '../../core/models/bitacora.model';
import { leerErrores } from '../../core/utils/errores';
import { formatearFechaHora } from '../../core/utils/fechas';

// Cuántos cambios recientes del rol se muestran
const CAMBIOS_RECIENTES = 10;

// Los permisos de un grupo ('pases', 'usuarios', ...)
interface GrupoPermisos {
  nombre: string;
  permisos: Permiso[];
}

// Dónde se muestra el aviso: en la lista, en los datos del rol o en sus permisos
type ZonaAviso = 'lista' | 'datos' | 'permisos';

interface Aviso {
  tipo: 'exito' | 'error' | 'info';
  texto: string;
  zona: ZonaAviso;
}

interface Confirmacion {
  titulo: string;
  texto: string;
  boton: string;
  accion: () => void;
}

// Roles y permisos de cada aplicación.
// La aplicación y el rol elegidos van en la URL: /roles?app=5&rol=12
@Component({
  selector: 'app-roles',
  imports: [FormsModule],
  templateUrl: './roles.html',
  styleUrls: ['../compartido.css', './roles.css']
})
export class Roles implements OnInit {
  private rolesService = inject(RolesService);
  private usuariosService = inject(UsuariosService);
  private sesion = inject(SesionService);
  private router = inject(Router);

  // Los llena el router con ?app= y ?rol= (withComponentInputBinding)
  readonly app = input<string>();
  readonly rol = input<string>();

  // --- Permisos ---
  protected puedeEditar = computed(() => this.sesion.tienePermiso('roles.editar'));
  protected puedeEditarPermisos = computed(() => this.sesion.tienePermiso('roles.editar_permisos'));
  protected puedeVerBitacora = computed(() => this.sesion.tienePermiso('bitacora.ver'));

  // --- Datos ---
  protected aplicaciones = signal<Aplicacion[]>([]);
  protected roles = signal<Rol[]>([]);
  protected permisos = signal<Permiso[]>([]);
  protected cambios = signal<RegistroBitacora[]>([]);
  protected cargando = signal(false);
  protected errorCarga = signal('');

  protected idAplicacion = computed(() => leerNumero(this.app()));
  protected idRol = computed(() => leerNumero(this.rol()));

  protected rolSeleccionado = computed(() => {
    return this.roles().find(rol => rol.id === this.idRol()) ?? null;
  });

  // Permisos agrupados por la parte antes del punto
  protected grupos = computed<GrupoPermisos[]>(() => {
    const grupos: GrupoPermisos[] = [];
    for (const permiso of this.permisos()) {
      let grupo = grupos.find(g => g.nombre === permiso.grupo);
      if (grupo === undefined) {
        grupo = { nombre: permiso.grupo, permisos: [] };
        grupos.push(grupo);
      }
      grupo.permisos.push(permiso);
    }
    return grupos;
  });

  // --- Lo que se va cambiando en pantalla ---
  protected nombreEditado = '';          // enlazados con [(ngModel)]
  protected descripcionEditada = '';
  protected marcados = signal<number[] | null>(null);   // null = sin cambios (los del rol)
  protected guardando = signal(false);
  protected aviso = signal<Aviso | null>(null);
  protected confirmacion = signal<Confirmacion | null>(null);

  // Los permisos marcados ahora mismo
  protected permisosMarcados = computed(() => {
    const marcados = this.marcados();
    if (marcados !== null) {
      return marcados;
    }
    const rol = this.rolSeleccionado();
    return rol ? rol.permisos : [];
  });

  protected hayCambiosEnPermisos = computed(() => {
    const rol = this.rolSeleccionado();
    return rol !== null && !mismaLista(rol.permisos, this.permisosMarcados());
  });

  // --- Ventana "Nuevo rol" ---
  protected nuevoAbierto = signal(false);
  protected nuevoNombre = '';
  protected nuevaDescripcion = '';
  protected erroresNuevo = signal<string[]>([]);

  // --- Ventana "Descripción del permiso" ---
  protected permisoEnEdicion = signal<Permiso | null>(null);
  protected descripcionPermiso = '';
  protected erroresPermiso = signal<string[]>([]);

  constructor() {
    // Cada vez que cambia la aplicación de la URL, se cargan sus roles y permisos
    effect(() => {
      const idAplicacion = this.idAplicacion();
      untracked(() => this.cargarAplicacion(idAplicacion));
    });

    // Cada vez que cambia el rol elegido, se llenan sus campos y sus últimos cambios
    effect(() => {
      const rol = this.rolSeleccionado();
      untracked(() => this.prepararRol(rol));
    });
  }

  ngOnInit(): void {
    this.usuariosService.listarAplicaciones().subscribe({
      next: (aplicaciones) => {
        this.aplicaciones.set(aplicaciones);
        // Sin aplicación en la URL: se abre la primera
        if (this.idAplicacion() === null && aplicaciones.length > 0) {
          this.irA(aplicaciones[0].id, null, true);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.errorCarga.set(leerErrores(error, 'No se pudieron cargar las aplicaciones.')[0]);
      }
    });
  }

  // ---------------------------------------------------------------------
  // Navegación (todo pasa por la URL)
  // ---------------------------------------------------------------------

  // reemplazar = true: no deja la página anterior en el historial del navegador
  protected irA(idAplicacion: number | null, idRol: number | null, reemplazar = false): void {
    this.router.navigate(['/roles'], {
      queryParams: { app: idAplicacion, rol: idRol },
      replaceUrl: reemplazar
    });
  }

  protected cambiarAplicacion(valor: string): void {
    this.aviso.set(null);
    this.irA(Number(valor), null);
  }

  protected elegirRol(rol: Rol): void {
    this.aviso.set(null);
    this.irA(this.idAplicacion(), rol.id);
  }

  protected volverALista(): void {
    this.irA(this.idAplicacion(), null);
  }

  // ---------------------------------------------------------------------
  // Carga
  // ---------------------------------------------------------------------

  protected cargarAplicacion(idAplicacion: number | null): void {
    this.roles.set([]);
    this.permisos.set([]);
    if (idAplicacion === null) {
      return;
    }

    this.cargando.set(true);
    this.errorCarga.set('');

    forkJoin({
      roles: this.rolesService.listarRoles(idAplicacion),
      permisos: this.rolesService.listarPermisos(idAplicacion)
    }).subscribe({
      next: (respuesta) => {
        this.roles.set(respuesta.roles.roles);
        this.permisos.set(respuesta.permisos);
        this.cargando.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorCarga.set(leerErrores(error, 'No se pudieron cargar los roles. Intente de nuevo.')[0]);
        this.cargando.set(false);
      }
    });
  }

  // Vuelve a pedir los roles (después de guardar), sin perder el rol elegido
  private recargarRoles(): void {
    const idAplicacion = this.idAplicacion();
    if (idAplicacion === null) {
      return;
    }
    this.rolesService.listarRoles(idAplicacion).subscribe({
      next: (respuesta) => this.roles.set(respuesta.roles)
    });
  }

  private recargarPermisos(): void {
    const idAplicacion = this.idAplicacion();
    if (idAplicacion === null) {
      return;
    }
    this.rolesService.listarPermisos(idAplicacion).subscribe({
      next: (permisos) => this.permisos.set(permisos)
    });
  }

  private prepararRol(rol: Rol | null): void {
    this.marcados.set(null);
    this.cambios.set([]);
    if (rol === null) {
      return;
    }
    this.nombreEditado = rol.nombre;
    this.descripcionEditada = rol.descripcion ?? '';
    this.cargarCambios(rol.id);
  }

  private cargarCambios(idRol: number): void {
    if (!this.puedeVerBitacora()) {
      return;
    }
    this.rolesService.ultimosCambios(idRol, CAMBIOS_RECIENTES).subscribe({
      next: (pagina) => this.cambios.set(pagina.registros)
    });
  }

  // ---------------------------------------------------------------------
  // Nuevo rol
  // ---------------------------------------------------------------------

  protected abrirNuevo(): void {
    this.nuevoNombre = '';
    this.nuevaDescripcion = '';
    this.erroresNuevo.set([]);
    this.nuevoAbierto.set(true);
  }

  protected cerrarNuevo(): void {
    if (!this.guardando()) {
      this.nuevoAbierto.set(false);
    }
  }

  protected crearRol(): void {
    const idAplicacion = this.idAplicacion()!;
    this.guardando.set(true);
    this.erroresNuevo.set([]);

    this.rolesService.crear(idAplicacion, { nombre: this.nuevoNombre, descripcion: this.nuevaDescripcion }).subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        this.nuevoAbierto.set(false);
        this.mostrarAviso('exito', 'Rol creado. Ahora márquele sus permisos.', 'permisos');
        this.recargarRoles();
        this.irA(idAplicacion, respuesta.id);
      },
      error: (error: HttpErrorResponse) => {
        this.erroresNuevo.set(leerErrores(error, 'No se pudo crear el rol. Intente de nuevo.'));
        this.guardando.set(false);
      }
    });
  }

  // ---------------------------------------------------------------------
  // Datos y estado del rol
  // ---------------------------------------------------------------------

  protected hayDatosNuevos(): boolean {
    const rol = this.rolSeleccionado();
    if (rol === null) {
      return false;
    }
    return this.nombreEditado.trim() !== rol.nombre
      || this.descripcionEditada.trim() !== (rol.descripcion ?? '');
  }

  protected guardarDatos(): void {
    const rol = this.rolSeleccionado()!;
    const datos = { nombre: this.nombreEditado, descripcion: this.descripcionEditada };
    this.ejecutar(this.rolesService.editar(rol.id, datos), 'datos');
  }

  protected pedirCambioDeEstado(): void {
    const rol = this.rolSeleccionado()!;

    if (rol.activo) {
      let texto = 'Nadie más podrá recibir este rol.';
      if (rol.usuarios > 0) {
        texto = 'Lo tienen ' + rol.usuarios + ' usuario(s) activo(s): conservan el rol, pero pierden sus permisos. ' + texto;
      }
      this.confirmacion.set({
        titulo: 'Desactivar el rol ' + rol.nombre,
        texto: texto,
        boton: 'Desactivar',
        accion: () => this.ejecutar(this.rolesService.cambiarEstado(rol.id, false), 'datos')
      });
    } else {
      this.confirmacion.set({
        titulo: 'Activar el rol ' + rol.nombre,
        texto: 'Quienes lo tienen recuperan sus permisos y se podrá asignar de nuevo.',
        boton: 'Activar',
        accion: () => this.ejecutar(this.rolesService.cambiarEstado(rol.id, true), 'datos')
      });
    }
  }

  // ---------------------------------------------------------------------
  // Permisos del rol
  // ---------------------------------------------------------------------

  protected alternarPermiso(idPermiso: number): void {
    const actuales = this.permisosMarcados();
    if (actuales.includes(idPermiso)) {
      this.marcados.set(actuales.filter(id => id !== idPermiso));
    } else {
      this.marcados.set([...actuales, idPermiso]);
    }
  }

  // Marca (todos = true) o desmarca todos los permisos de un grupo
  protected marcarGrupo(grupo: GrupoPermisos, todos: boolean): void {
    const idsGrupo = grupo.permisos.map(permiso => permiso.id);
    const sinElGrupo = this.permisosMarcados().filter(id => !idsGrupo.includes(id));
    this.marcados.set(todos ? [...sinElGrupo, ...idsGrupo] : sinElGrupo);
  }

  protected marcadosEnGrupo(grupo: GrupoPermisos): number {
    return grupo.permisos.filter(permiso => this.permisosMarcados().includes(permiso.id)).length;
  }

  // Qué tanto del grupo tiene marcado el rol (para la barrita), de 0 a 100
  protected porcentaje(grupo: GrupoPermisos): number {
    if (grupo.permisos.length === 0) {
      return 0;
    }
    return Math.round(this.marcadosEnGrupo(grupo) / grupo.permisos.length * 100);
  }

  protected deshacerPermisos(): void {
    this.marcados.set(null);
  }

  protected pedirGuardarPermisos(): void {
    const rol = this.rolSeleccionado()!;
    const idsPermisos = this.permisosMarcados();
    const guardar = () => this.ejecutar(this.rolesService.cambiarPermisos(rol.id, idsPermisos), 'permisos');

    // Sin usuarios no hay a quién afectar: se guarda sin preguntar
    if (rol.usuarios === 0) {
      guardar();
      return;
    }
    this.confirmacion.set({
      titulo: 'Cambiar los permisos de ' + rol.nombre,
      texto: 'Este cambio afecta a ' + rol.usuarios + ' usuario(s) activo(s) desde su próxima acción.',
      boton: 'Guardar permisos',
      accion: guardar
    });
  }

  // ---------------------------------------------------------------------
  // Descripción de un permiso
  // ---------------------------------------------------------------------

  protected abrirDescripcion(permiso: Permiso): void {
    this.descripcionPermiso = permiso.descripcion ?? '';
    this.erroresPermiso.set([]);
    this.permisoEnEdicion.set(permiso);
  }

  protected cerrarDescripcion(): void {
    if (!this.guardando()) {
      this.permisoEnEdicion.set(null);
    }
  }

  protected guardarDescripcion(): void {
    const permiso = this.permisoEnEdicion()!;
    this.guardando.set(true);
    this.erroresPermiso.set([]);

    this.rolesService.cambiarDescripcionPermiso(permiso.id, this.descripcionPermiso).subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        this.permisoEnEdicion.set(null);
        this.mostrarAviso(respuesta.mensaje === 'Sin cambios' ? 'info' : 'exito',
          respuesta.mensaje + ' (' + permiso.nombre + ')', 'permisos');
        this.recargarPermisos();
        if (this.rolSeleccionado() !== null) {
          this.cargarCambios(this.rolSeleccionado()!.id);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.erroresPermiso.set(leerErrores(error, 'No se pudo guardar la descripción. Intente de nuevo.'));
        this.guardando.set(false);
      }
    });
  }

  // ---------------------------------------------------------------------
  // Ayudantes
  // ---------------------------------------------------------------------

  protected confirmar(): void {
    const confirmacion = this.confirmacion();
    this.confirmacion.set(null);
    if (confirmacion !== null) {
      confirmacion.accion();
    }
  }

  // Manda un cambio del rol al back, muestra el resultado y recarga los roles.
  // Al recargar, el rol elegido cambia y prepararRol vuelve a llenar sus campos y sus cambios.
  private ejecutar(peticion: Observable<RespuestaCambioRol>, zona: ZonaAviso): void {
    this.guardando.set(true);
    this.aviso.set(null);

    peticion.subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        this.mostrarAviso(respuesta.mensaje === 'Sin cambios' ? 'info' : 'exito', respuesta.mensaje, zona);
        this.recargarRoles();
      },
      error: (error: HttpErrorResponse) => {
        this.guardando.set(false);
        this.mostrarAviso('error', leerErrores(error, 'No se pudo guardar. Intente de nuevo.').join(' '), zona);
      }
    });
  }

  private mostrarAviso(tipo: Aviso['tipo'], texto: string, zona: ZonaAviso): void {
    this.aviso.set({ tipo: tipo, texto: texto, zona: zona });
  }

  protected avisoDe(zona: ZonaAviso): Aviso | null {
    const aviso = this.aviso();
    return aviso !== null && aviso.zona === zona ? aviso : null;
  }

  protected fecha(texto: string): string {
    return formatearFechaHora(texto);
  }
}

// '5' → 5; vacío o no numérico → null
function leerNumero(valor: string | undefined): number | null {
  if (valor === undefined || valor === '') {
    return null;
  }
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

// true si las dos listas tienen los mismos ids (sin importar el orden)
function mismaLista(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every(id => b.includes(id));
}
