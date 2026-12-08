# Despliegue en el Laboratorio de Robótica (sin internet)

> **Decisión de despliegue (recomendación de revisión de tesis):** la
> plataforma **no depende de GitHub Pages ni de Firebase públicos**.
> El despliegue principal vive en la PC del laboratorio, en la red del
> aula, sin internet. GitHub Pages queda solo como **espejo demostrativo**
> opcional para la sustentación.

## Cómo quedó resuelta la dependencia de servicios externos

| Componente | Antes (CDN público) | Ahora (local) |
|---|---|---|
| Íconos Font Awesome | cdnjs.cloudflare.com | `assets/vendor/fontawesome/` |
| Firebase JS SDK | gstatic.com | `assets/vendor/firebase/` |
| Chart.js / jsPDF | CDN | `assets/vendor/` |
|three.js | (ya local, recortado) | `assets/three/` |
| Datos y cuentas | Firebase (nube) | `servidor-laboratorio.js` + `datos-laboratorio.json` |
| Servidor web | GitHub Pages | Node en la PC del aula (`:8080` + API `:3000`) |

Ver `assets/vendor/NOTICE.txt` con fuentes y licencias. La detección de
modo sigue siendo automática: si el servidor local responde, todo corre
en local; GitHub Pages/Firebase solo se usan en el espejo demostrativo.

## Puesta en marcha (3 pasos, una sola vez)

1. **Copiar el proyecto** a la PC del docente (pendrive o `git clone`).
2. **Instalar Node.js LTS** una vez (https://nodejs.org).
3. **Doble clic en `iniciar-laboratorio.bat`** (Windows) o:

```bash
node servidor-laboratorio.js
```

Salida esperada:

```
==================================================
  PLATAFORMA DIDÁCTICA — MODO LABORATORIO
==================================================
  🌐 En esta PC:            http://localhost:8080
  🌐 En la red del aula:     http://192.168.x.x:8080
  📁 Datos guardados en:    datos-laboratorio.json
```

Los estudiantes abren la dirección de la red del aula desde cualquier PC
del laboratorio. Al arrancar, la plataforma detecta el servidor local y
opera sin internet (verificado: íconos, gráficos y 3D incluidos).

## Datos, respaldo y ciclo académico

- **Base de datos del aula:** `datos-laboratorio.json` (cuentas, notas,
  archivos `.m`, insignias y ruta MATLAB). Es un solo archivo portable.
- **Respaldo con un comando:**

  ```bash
  node respaldar-datos.js
  ```

  Crea `respaldos/datos-<fecha>.json`. Restaurar = detener el servidor,
  reemplazar el archivo y volver a arrancar.
- **Nuevo semestre:** renombrar/borrar `datos-laboratorio.json` y el
  servidor inicia limpio (guardar antes un respaldo del semestre anterior).
- **Actualizar la plataforma:** copiar la carpeta nueva conservando
  `datos-laboratorio.json` y la carpeta `respaldos/`; reiniciar.

## Panel del docente

- `docente.html` muestra el progreso de la clase desde el mismo almacén
  local (colección `clase` del JSON).
- **Ruta MATLAB desbloqueable:** cada estudiante abre las prácticas 2 y 3
  al ejecutar la anterior sin errores; el docente puede desbloquear las 3
  de una vez con el botón por estudiante del panel.
- Cuentas: registro normal desde el login (modo local) o edición directa
  del JSON por el docente.

## Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| La página abre en modo nube (lento o sin login local) | El servidor no está corriendo en esta PC | Ejecutar `iniciar-laboratorio.bat` y recargar |
| "Puerto en uso" al arrancar | Otro proceso en 8080/3000 | Cerrar el otro servidor o cambiar `PUERTO_WEB`/`PUERTO_API` en `servidor-laboratorio.js` |
| Otra PC no abre la dirección IP | Firewall de Windows o redes distintas | Permitir Node.js en el firewall la primera vez; verificar misma red Wi-Fi/LAN |
| Los estudiantes no ven el robot 3D | WebGL desactivado en el navegador | Usar Chrome/Edge actualizados; el resto de la plataforma sigue funcionando |
| Se olvidó la contraseña de un estudiante | — | El docente edita el JSON (campo `password` es hash; mejor: borrar el usuario del JSON y pedirle registrarse de nuevo) |
| "Missing or insufficient permissions" al crear el curso en GitHub Pages | Las reglas de Firestore del proyecto no incluyen la colección `cursos` | Publicar `firestore.rules` del repo: Firebase Console → Firestore Database → Reglas → pegar todo el contenido → Publicar. O usar este servidor local, donde no aplica Firebase |

## Seguridad (ámbito del laboratorio)

- El servidor se sirve **solo en la red del aula**; no exponerlo a internet.
- Contraseñas con hash SHA-256 (didáctico). Mejora futura sugerida:
  `crypto.scrypt` con sal por usuario (sin dependencias, Node lo incluye).
- El control de acceso real en el aula es físico: la PC y la red quedan
  bajo custodia del docente encargado.
