import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { UsuariosService } from '../../../core/services/usuarios.service';
import { SesionService } from '../../../core/services/sesion.service';
import { UsuarioEnLista, Aplicacion } from '../../../core/models/usuario.model';
import { leerErrores } from '../../../core/utils/errores';
import { iniciales, claseColor } from '../../../core/utils/avatar';

// Cuántas aplicaciones se muestran por persona antes del "+N"
const APLICACIONES_VISIBLES = 3;

// Lista de usuarios del Portal: números de resumen, buscar, filtrar por aplicación
// y estado, y crear usuarios nuevos. Los accesos se cambian en la ficha de cada uno.
@Component({
  selector: 'app-lista-usuarios',
  imports: [FormsModule, RouterLink],
  templateUrl: './lista-usuarios.html',
  styleUrls: ['../../compartido.css', './lista-usuarios.css']
})
export class ListaUsuarios implements OnInit {
  private usuariosService = inject(UsuariosService);
  private sesion = inject(SesionService);
  private router = inject(Router);

  protected puedeCrear = computed(() => this.sesion.tienePermiso('usuarios.crear'));

  // --- Datos ---
  protected usuarios = signal<UsuarioEnLista[]>([]);
  protected aplicaciones = signal<Aplicacion[]>([]);
  protected cargando = signal(false);
  protected errorCarga = signal('');

  // --- Filtros ---
  // La aplicación y el estado se piden al back; el texto se filtra aquí mismo
  protected filtroAplicacion = signal<number | null>(null);
  protected filtroActivo = signal<boolean | null>(true);   // al entrar: solo activos
  protected busqueda = signal('');

  protected usuariosFiltrados = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    if (texto === '') {
      return this.usuarios();
    }
    return this.usuarios().filter(usuario =>
      usuario.nombre.toLowerCase().includes(texto) || usuario.correo.toLowerCase().includes(texto)
    );
  });

  // --- Números de resumen ---
  // Todos los usuarios (activos e inactivos), solo para contar
  private todos = signal<UsuarioEnLista[]>([]);

  // true = solo los activos que no tienen acceso a ninguna aplicación
  protected soloSinAcceso = signal(false);

  protected totalActivos = computed(() => this.todos().filter(u => u.activo).length);
  protected totalInactivos = computed(() => this.todos().filter(u => !u.activo).length);
  protected totalSinAcceso = computed(() => this.todos().filter(u => u.activo && u.aplicaciones.length === 0).length);

  // Lo que se ve en la lista: la búsqueda y, si se pide, solo los sin acceso
  protected usuariosVisibles = computed(() => {
    const usuarios = this.usuariosFiltrados();
    if (!this.soloSinAcceso()) {
      return usuarios;
    }
    return usuarios.filter(u => u.aplicaciones.length === 0);
  });

  // --- Ventana "Nuevo usuario" ---
  protected formularioAbierto = signal(false);
  protected nombre = '';     // enlazados con [(ngModel)]
  protected correo = '';
  protected erroresFormulario = signal<string[]>([]);
  protected guardando = signal(false);

  ngOnInit(): void {
    this.cargarAplicaciones();
    this.cargarUsuarios();
    this.cargarTotales();
  }

  // ---------------------------------------------------------------------
  // Carga
  // ---------------------------------------------------------------------

  protected cargarUsuarios(): void {
    this.cargando.set(true);
    this.errorCarga.set('');

    const filtros = { aplicacionId: this.filtroAplicacion(), activo: this.filtroActivo() };

    this.usuariosService.listar(filtros).subscribe({
      next: (usuarios) => {
        this.usuarios.set(usuarios);
        this.cargando.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorCarga.set(leerErrores(error, 'No se pudieron cargar los usuarios. Intente de nuevo.')[0]);
        this.cargando.set(false);
      }
    });
  }

  // Solo para el filtro; si falla, la lista se puede usar igual
  private cargarAplicaciones(): void {
    this.usuariosService.listarAplicaciones().subscribe({
      next: (aplicaciones) => this.aplicaciones.set(aplicaciones)
    });
  }

  // Para los números de resumen; si falla, la lista se puede usar igual
  private cargarTotales(): void {
    this.usuariosService.listar({ aplicacionId: null, activo: null }).subscribe({
      next: (usuarios) => this.todos.set(usuarios)
    });
  }

  protected cambiarAplicacion(idAplicacion: number | null): void {
    this.filtroAplicacion.set(idAplicacion);
    this.cargarUsuarios();
  }

  protected cambiarEstado(activo: boolean | null): void {
    this.filtroActivo.set(activo);
    this.cargarUsuarios();
  }

  // Clic en un número de resumen
  protected verActivos(): void {
    this.soloSinAcceso.set(false);
    this.cambiarEstado(true);
  }

  protected verInactivos(): void {
    this.soloSinAcceso.set(false);
    this.cambiarEstado(false);
  }

  protected verSinAcceso(): void {
    this.soloSinAcceso.set(true);
    this.cambiarEstado(true);
  }

  protected verTodos(): void {
    this.soloSinAcceso.set(false);
    this.cambiarEstado(null);
  }

  // ---------------------------------------------------------------------
  // Nuevo usuario
  // ---------------------------------------------------------------------

  protected abrirNuevo(): void {
    this.nombre = '';
    this.correo = '';
    this.erroresFormulario.set([]);
    this.formularioAbierto.set(true);
  }

  protected cerrarFormulario(): void {
    if (this.guardando()) {
      return;
    }
    this.formularioAbierto.set(false);
  }

  protected crearUsuario(): void {
    this.guardando.set(true);
    this.erroresFormulario.set([]);

    this.usuariosService.crear(this.nombre, this.correo).subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        this.formularioAbierto.set(false);
        // A su ficha, para darle acceso a las aplicaciones
        this.router.navigate(['/usuarios', respuesta.id]);
      },
      error: (error: HttpErrorResponse) => {
        this.erroresFormulario.set(leerErrores(error, 'No se pudo crear el usuario. Intente de nuevo.'));
        this.guardando.set(false);
      }
    });
  }

  // ---------------------------------------------------------------------
  // Para mostrar
  // ---------------------------------------------------------------------

  protected iniciales(nombre: string): string {
    return iniciales(nombre);
  }

  protected color(id: number): string {
    return claseColor(id);
  }

  protected primerasAplicaciones(usuario: UsuarioEnLista) {
    return usuario.aplicaciones.slice(0, APLICACIONES_VISIBLES);
  }

  protected aplicacionesDeMas(usuario: UsuarioEnLista): number {
    return Math.max(0, usuario.aplicaciones.length - APLICACIONES_VISIBLES);
  }

  // Nombres de todas sus aplicaciones (aparece al pasar el mouse sobre "+N")
  protected nombresAplicaciones(usuario: UsuarioEnLista): string {
    return usuario.aplicaciones.map(app => app.nombre).join(', ');
  }
}
