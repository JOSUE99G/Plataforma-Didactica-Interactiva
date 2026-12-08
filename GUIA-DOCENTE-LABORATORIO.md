# Guía Docente — Laboratorio de Robótica (UCE)

Plataforma Didáctica Interactiva + Dobot Magician Lite: material listo para
donación al laboratorio. Esta guía conecta cada módulo con **competencias
laborales** y deja evidencias evaluables, pensado como respaldo de la tesis
de Pedagogía Técnica de la Mecatrónica.

## 1. Problema que resuelve

Los prototipos disponibles en el laboratorio desde 2019 no bastan para
enseñar competencias acordes a la demanda laboral actual (programación,
validación geométrica, seguridad). La mayoría de los estudiantes llega al
robot físico sin haber practicado: el primer contacto es lento, con riesgo
y con poco margen de error. Esta plataforma digitaliza el Magician Lite
(4 GDL, cinemática y trayectorias reales) para que el estudiante **llegue
al laboratorio sabiendo exactamente qué ejecutar y qué esperar**.

## 2. Alineación con competencias laborales

| Competencia laboral | Dónde se desarrolla en la plataforma | Evidencia evaluable |
|---|---|---|
| Pensamiento computacional y programación (estructuras de control, variables, funciones) | Laboratorio MATLAB: prácticas guiadas 1–3, paso a paso, consola y workspace | Script `.m` guardado + insignia de práctica en el perfil |
| Matemáticas aplicadas a robótica (trigonometría, geometría planar, vectores) | Lección de cinemática + Quiz 2: ley de cosenos, FK/IK con L1=L2=150 mm | Quiz 2 aprobado (≥70) y ejemplo X200/Z150 reproducido en el visor |
| Modelado y simulación de sistemas | Visor 3D: solvers FK/IK idénticos a la lección, topes mecánicos oficiales, velocidades máximas del Lite | Captura/registro de pose; sliders en los límites reales |
| Programación de robots industriales (PTP, pick & place, herramientas) | MATLAB + rutina automática de cubos (ventosa/garra) + traspaso a DobotLab en el robot físico | Secuencia pick & place validada en simulación y replicada en físico |
| Seguridad industrial y validación previa | Quiz 1 (seguridad), Quiz 3 Q10 y Evaluación Final Q7: validar espacio de trabajo antes de ejecutar | Checklist de validación firmado en la práctica física |
| Documentación técnica y trabajo en laboratorio | Panel docente, insignias, progreso por estudiante; esta guía y `DESPLEGE-LABORATORIO.md` | Historial de progreso exportable por el docente |

## 3. Plan de sesiones sugerido (8 sesiones)

| # | Sesión | Plataforma | Producto del estudiante |
|---|---|---|---|
| 1 | Fundamentos y seguridad | Módulos + Quiz 1 | Quiz 1 aprobado |
| 2 | Coordenadas y lenguaje articular/cartesiano | Lección 1–2 | Ejercicios resueltos |
| 3 | Cinemática directa en el visor | Visualizador 3D (sliders J1–J4) | Tabla ángulo→pose verificada |
| 4 | Cinemática inversa (ley de cosenos) | Lección 3 + Quiz 2 | Cálculo manual validado en el visor |
| 5 | Programación básica en MATLAB | Prácticas guiadas 1–2 | Script guardado en su cuenta |
| 6 | Estructuras de control y rutinas | Práctica 3 + demostración de cubos | Rutina derecha→izquierda ejecutada |
| 7 | Integración pick & place | DobotLab (físico): home, PTP, ventosa/garra | Traslado de objetos con checklist |
| 8 | Evaluación integral | Evaluación final + práctica física supervisada | Ciclo completo con validación previa |

## 4. Rúbrica resumida (por práctica física)

| Criterio | Inicial | En desarrollo | Competente |
|---|---|---|---|
| Seguridad y validación de zona | Ejecuta sin revisar | Revisa solo el entorno | Valida workspace, topes y zona despejada antes |
| Programación | Copia código sin entenderlo | Modifica parámetros con apoyo | Escribe y depura su secuencia PTP |
| Cinemática aplicada | No relaciona ángulos y pose | Calcula con ayuda de la lección | Predice la pose antes de mover (CD/CI) |
| Herramientas | Confunde ventosa y garra | Elige con apoyo | Elige y justifica según el objeto |

## 5. Checklist de entrega del laboratorio (donación)

**Hardware**
- [ ] Dobot Magician Lite + Magic Box + fuente y cables (USB datos, alimentación)
- [ ] Accesorios: ventosa, garra/marcador según inventario, repuestos
- [ ] Computadora del aula con Node.js LTS y DobotLab instalados
- [ ] USB de entrega con instalador de Node.js LTS (para reinstalar sin internet)

**Software y datos**
- [ ] Carpeta del proyecto con `iniciar-laboratorio.bat` probado
- [ ] Respaldo inicial: `node respaldar-datos.js` ejecutado una vez
- [ ] Cuenta docente creada y acceso al panel `docente.html` verificado
- [ ] Servidor probado desde otra PC del aula (dirección IP de red)

**Documentación entregada**
- [ ] Esta guía + `DESPLEGE-LABORATORIO.md` + `README.md`
- [ ] Manual de uso del equipo (PDF en `assets/pdf/`)
- [ ] Acta de entrega firmada (equipo, accesorios, versiones de software)

## 6. Acceso por roles, cursos y seguridad

El acceso está separado desde el login: cada usuario entra como
**Estudiante** o como **Docente**, y el sistema valida que el rol coincida
con el de la cuenta. Flujo de inscripción:

1. El docente se registra con su correo institucional y, en su panel,
   **crea el curso con una clave de inscripción** (código + clave).
2. El estudiante se registra con su correo institucional **+ código y
   clave del curso**. Su cuenta nace **pendiente**.
3. El docente ve la solicitud en *Mi curso e inscripciones*, la admite o
   la rechaza, y recién entonces el estudiante puede entrar.

Medidas aplicadas:

| Medida | Detalle |
|---|---|
| Correo institucional obligatorio | Solo `@uce.edu.ec` (cliente y servidor local) |
| Contraseñas | Mínimo 8 caracteres; en el servidor local se guardan con **scrypt + sal** (`crypto` de Node), migrando cuentas antiguas SHA-256 al primer login |
| Clave de curso | Nunca viaja ni se guarda en texto: se guarda un resumen (hash); la clave es de aula, y el control fuerte es la admisión del docente |
| Cuenta pendiente/rechazada | No puede iniciar sesión aunque la contraseña sea correcta |
| Panel docente protegido | Solo cuentas con rol docente; un estudiante es redirigido |
| Sin dependencias públicas | Todo el software va en el repositorio (`assets/vendor/`); los datos viven en la PC del aula |

> Nota de alcance: en el espejo demostrativo (GitHub Pages + Firebase) las
> contraseñas las protege Firebase; la validación de dominio y roles se
> aplica en el cliente. El despliegue que se entrega al laboratorio es el
> servidor local, que es donde estas reglas se hacen cumplir.

### Medición de aprendizaje (pre/post)

- Al entrar al curso, el estudiante rinde el **diagnóstico inicial**
  (`diagnostico.html`, fundamentos, 10 preguntas) y al finalizar el
  **post-test** con el mismo instrumento (`?tipo=post`).
- La plataforma guarda ambos resultados y calcula la **ganancia**
  (post − pre) como evidencia de progreso del estudiante y del grupo
  (visible en el panel docente vía el resumen de avance).

## 7. Mantenimiento sugerido

- Respaldo del JSON al cerrar cada semestre; limpieza al iniciar el siguiente.
- Actualizar la plataforma copiando la carpeta nueva **conservando**
  `datos-laboratorio.json` (ver `DESPLEGE-LABORATORIO.md`).
- Si se adquiere un segundo brazo, verificar que sus topes coincidan con
  `assets/js/kinematics.js` antes de reutilizar la simulación.
