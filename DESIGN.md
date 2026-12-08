# Dirección visual — Plataforma Didáctica Interactiva

Método aplicado (inspirado en [oil-ui](https://github.com/oil-oil/oil-ui)):
una sola dirección visual clara, sustracción de elementos que no aportan y
revisión con capturas reales en navegador.

## Norte visual

> **Cuaderno técnico de laboratorio:** tinta azul marino y amarillo Dobot
> sobre papel claro, datos en monoespaciada, bordes finos en vez de sombras
> pesadas. La pantalla es la herramienta de trabajo, no un cartel.

## Principios

1. **La herramienta primero.** En pantallas de trabajo (visor, MATLAB) el
   primer vistazo es el área de trabajo; nada de titulares decorativos.
2. **Sustracción.** Sin píldoras-eyebrow, sin barras de acento gratuitas,
   sin métricas inventadas. Cada elemento visible enseña o acciona algo.
3. **Una sola familia tipográfica del sistema** (`Segoe UI`, Arial) y la
   monoespaciada (`Consolas`) solo para datos: poses, ángulos, código.
4. **Contraste AA** en textos y foco visible amarillo de 3 px al navegar
   con teclado. Se respeta `prefers-reduced-motion`.
5. **Radio consistente:** 10–14 px en tarjetas y controles; bordes de
   1 px `#e3e8f2` en vez de sombras grandes.

## Tokens

| Token | Valor | Uso |
|---|---|---|
| `--uni-azul` | `#0c2d69` | Marca, sidebar, botones primarios |
| `--uni-azul-2` | `#173f8a` | Degradados y hover |
| `--uni-amarillo` | `#ffc20e` | Acento Dobot: foco, detalles J1–J4 |
| `--uni-texto` | `#23314d` | Texto principal |
| `--uni-suave` | `#f4f6fb` | Fondos de panel |
| Borde | `#e3e8f2` | Tarjetas, paneles, tablas |

## Componentes

- **Sidebar:** tinta plana, enlace activo con fondo `--uni-azul-2`.
- **Tarjetas:** fondo blanco, borde fino, radio 14 px, sombra mínima;
  el hover sube 2 px y refuerza el borde.
- **Botones:** primario azul marino; acción destacada (demostración) con
  borde amarillo Dobot.
- **Consola/editor:** fondo tinta `#1e1e2e`, texto claro verdoso/ámbar
  según canal, siempre monoespaciada.
- **Login:** gradiente azul marino (sin morados fuera de marca), lista de
  capacidades con íconos amarillos y pie institucional UCE.

## Revisión

Cada cambio visual se valida con captura real (desktop y, cuando aplica,
móvil) antes de darlo por terminado.
