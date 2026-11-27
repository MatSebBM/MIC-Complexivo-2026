# Matriz inicial de trazabilidad del sprint 1

Fuente: historias SGC-HU-01, SGC-HU-02 y SGC-HU-13 y sus criterios de aceptación en `Historias_de_Usuario_Gestion_de_Conjuntos_Completas.docx`. Esta matriz registra evidencia estática: la existencia de código no demuestra por sí sola que un criterio esté cumplido.

| Requisito | Evidencia localizada | Estado de aceptación |
| --- | --- | --- |
| RF-01 | API `configuracion/proyecto`, pantalla `ConfiguracionView` y ámbito de conjunto activo | Verificado por `test_configuracion.py` con aislamiento de conjuntos |
| RF-02 | Sectores jerárquicos, asignación explícita a viviendas y consulta de suma de alícuotas en `catastro` | Verificado por `test_catastro.py`; datos heredados sin sector se rechazan en el respaldo hasta revisión |
| RF-03 | Versiones de parámetros en API `configuracion`; cálculo porcentual e interés simple por versión en finanzas | Verificado para porcentaje e interés simple anual prorrateado por días; cierre mensual es un módulo futuro |
| RF-04 | Parámetros de asamblea en `ConfiguracionView` y contrato `GET /configuracion/asamblea` | Parcial: el módulo de asambleas aún no está en este repositorio |
| RF-05 | Límites registrados como parámetros y flujo `/expenses/{id}/approve` con cargo requerido | Implementado: estado de aprobación, validación de configuración y firmas; falta recorrido UI de aprobación |
| RF-06 | Números iniciales registrados como parámetros, secuencia transaccional REC/EGR/CHQ | Implementado y probado en PostgreSQL para recibos y secuencias; falta recorrido UI de egresos |
| RF-07 | Cargos definidos en configuración | Parcial: el catálogo se valida y los límites se consumen; el módulo Directorio aún no existe |
| RF-08 | Personas y control de identificación duplicada en `catastro`; `test_catastro.py` | Verificado por integración PostgreSQL |
| RF-09 | `TitularidadesIniciales` exige exactamente un mandatario para varios titulares; formulario en `UnitsView` | Verificado por integración PostgreSQL |
| RF-10 | Ocupaciones, validación de saldo y prueba de solapamiento en `test_catastro.py` | Verificado en API; el contrato real de saldo se prueba en finanzas y propiedades |
| RF-11 | Ruta de transferencia, consulta de saldo e interfaz `UnitsView` | Verificado con saldo pagado, deuda, respuesta inválida y servicio no disponible; fallos dejan la vivienda sin cambios |
| RF-12 | Vehículos y pruebas de placa duplicada en `test_catastro.py` | Verificado por integración PostgreSQL y baja histórica |
| RF-13 | Anexos y visitas en `catastro` y `PropertyExtrasView` | Verificado para unicidad y cierre histórico; la autorización normativa de 48 horas debe quedar en el módulo de reservas futuro |
| RF-14 | Padrón por sector, ubicación y vivienda en `catastro` y `UnitsView`; prueba de titulares vigentes, históricos y aislamiento | Verificado por integración; recorrido de padrón realizado, falta completar todos los filtros visuales |
| RF-15 | Baja lógica de personas sin vínculos vigentes, comprobación de saldo e interfaz `UnitsView` | Verificado por integración; los vínculos históricos no se eliminan |
| RF-16 | Ruta de historial y pantalla `UnitsView` | Verificado por integración; falta recorrido visual específico del historial |
| RF-82 | Guardas de roles en usuarios, propiedades, finanzas y rutas protegidas en frontend | Verificado por 19 unitarias, 6 e2e y guardas de frontend; falta recorrido de cada rol en navegador |
| RF-83 | Cambio de contraseña en autenticación y modal de cuenta | Implementado en autenticación; cubierto por las pruebas de usuarios, falta evidencia manual del modal |
| RF-84 | Exportación y verificación en `BackupsView`; restauración aislada de usuarios, propiedades, finanzas y mantenimiento mediante CLI v6 | Implementado: secuencias de comprobantes incluidas; datos heredados sin conjunto requieren revisión antes de exportar |

## Dependencias y riesgos identificados

- El identificador de vivienda de `vivienda_sprint1` es UUID; `AlicuotaObligation.unitId` es numérico y no identifica el conjunto. No se puede inferir una correspondencia ni considerar la ausencia de coincidencia como saldo cero.
- El contrato financiero calcula el saldo sumando pagos aprobados; conserva el bloqueo de consulta si hay obligaciones heredadas sin identificar. La creación de obligaciones comparte el bloqueo de la vivienda con las operaciones de propiedades; existe una prueba concurrente con PostgreSQL.
- La restauración está limitada a bases aisladas. El respaldo cubre los cuatro servicios existentes; los módulos futuros requerirán incorporarse al contrato.
- Las reglas RN-02, RN-06 y RN-09 se consumen en configuración/finanzas donde el módulo existe; RN-04, RN-14 y RN-15 requieren comprobación adicional en sus módulos futuros de Asambleas/Reservas.
- La tasa de interés anual se introduce en la configuración del conjunto. El interés simple usa base de 365 días, se calcula por tramos según la fecha de aprobación de cada pago, aplica los abonos primero al capital y no capitaliza el interés. La actualización automática de la tasa del Banco Central aún no está implementada.

## Verificación

Se ejecutaron 11 pruebas de propiedades contra PostgreSQL aislado, 19 unitarias y 6 de extremo a extremo de usuarios, la compilación del frontend, build de .NET y pruebas de finanzas contra PostgreSQL aislado. Un recorrido entre servicios comprobó deuda, abonos parciales y transferencia; la secuencia transaccional concurrente y la restauración aislada fueron verificadas. La matriz conserva como parciales únicamente los criterios que dependen de módulos de Asambleas, Directorio o Reservas todavía no presentes.
