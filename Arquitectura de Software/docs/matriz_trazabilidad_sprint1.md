# Matriz inicial de trazabilidad del sprint 1

Fuente: historias SGC-HU-01, SGC-HU-02 y SGC-HU-13 y sus criterios de aceptación en `Historias_de_Usuario_Gestion_de_Conjuntos_Completas.docx`. Esta matriz registra evidencia estática: la existencia de código no demuestra por sí sola que un criterio esté cumplido.

| Requisito | Evidencia localizada | Estado de aceptación |
| --- | --- | --- |
| RF-01 | API `configuracion/proyecto`, pantalla `ConfiguracionView` y ámbito de conjunto activo | Pendiente de prueba integral de aislamiento |
| RF-02 | Sectores jerárquicos, asignación explícita a viviendas y consulta de suma de alícuotas en `catastro` | Parcial: falta recorrido de interfaz; las viviendas previas requieren asignación revisada |
| RF-03 | Versiones de parámetros en API `configuracion`; cálculo porcentual e interés simple por versión en finanzas | Parcial: falta cierre mensual y verificación integral de interés |
| RF-04 | Parámetros de asamblea en `ConfiguracionView` y contrato `GET /configuracion/asamblea` | Parcial: el módulo de asambleas aún no está en este repositorio |
| RF-05 | Límites registrados como parámetros y flujo `/expenses/{id}/approve` con cargo requerido | Implementado: estado de aprobación, validación de configuración y firmas; falta recorrido UI de aprobación |
| RF-06 | Números iniciales registrados como parámetros, secuencia transaccional REC/EGR/CHQ | Implementado y probado en PostgreSQL para recibos y secuencias; falta recorrido UI de egresos |
| RF-07 | Cargos definidos en configuración | Pendiente: validar asignaciones contra el catálogo |
| RF-08 | Personas y control de identificación duplicada en `catastro`; `test_catastro.py` | Pendiente de ejecutar prueba |
| RF-09 | `TitularidadesIniciales` exige exactamente un mandatario para varios titulares; formulario en `UnitsView` | Pendiente de ejecutar prueba integral |
| RF-10 | Ocupaciones, validación de saldo y prueba de solapamiento en `test_catastro.py` | Parcial: pruebas con finanzas simuladas; falta recorrido entre servicios |
| RF-11 | Ruta de transferencia, consulta de saldo e interfaz `UnitsView` | Parcial: faltan recorrido entre servicios y revisión de datos heredados |
| RF-12 | Vehículos y pruebas de placa duplicada en `test_catastro.py` | Pendiente de ejecutar prueba y verificar RN-13 |
| RF-13 | Anexos y visitas en `catastro` y `PropertyExtrasView` | Pendiente de verificar RN-14 y límite de 48 horas de RN-15 |
| RF-14 | Padrón por sector, ubicación y vivienda en `catastro` y `UnitsView`; prueba de titulares vigentes, históricos y aislamiento | Parcial: falta probar el recorrido de interfaz |
| RF-15 | Baja lógica de personas sin vínculos vigentes, comprobación de saldo e interfaz `UnitsView` | Parcial: prueba de API con finanzas simuladas; falta recorrido de interfaz y revisión de datos heredados |
| RF-16 | Ruta de historial y pantalla `UnitsView` | Pendiente de prueba integral de registros desactivados |
| RF-82 | Guardas de roles en usuarios, propiedades, finanzas y rutas protegidas en frontend | Parcial: pruebas unitarias/e2e existentes; falta matriz completa de roles en navegador |
| RF-83 | Cambio de contraseña en autenticación y modal de cuenta | Pendiente de prueba integral con contraseña actual |
| RF-84 | Exportación y verificación en `BackupsView`; restauración aislada de usuarios, propiedades, finanzas y mantenimiento mediante CLI v6 | Implementado: secuencias de comprobantes incluidas; datos heredados sin conjunto requieren revisión antes de exportar |

## Dependencias y riesgos identificados

- El identificador de vivienda de `vivienda_sprint1` es UUID; `AlicuotaObligation.unitId` es numérico y no identifica el conjunto. No se puede inferir una correspondencia ni considerar la ausencia de coincidencia como saldo cero.
- El contrato financiero calcula el saldo sumando pagos aprobados; conserva el bloqueo de consulta si hay obligaciones heredadas sin identificar. La creación de obligaciones comparte el bloqueo de la vivienda con las operaciones de propiedades; existe una prueba concurrente con PostgreSQL.
- La restauración está limitada a bases aisladas. El respaldo cubre los cuatro servicios existentes; los módulos futuros requerirán incorporarse al contrato.
- Las reglas RN-02, RN-06 y RN-09 dependen de que finanzas o asambleas consuman los parámetros; RN-04, RN-13, RN-14, RN-15 y RN-17 requieren comprobación adicional en sus flujos correspondientes.
- La tasa de interés anual se introduce en la configuración del conjunto. El interés simple usa base de 365 días, se calcula por tramos según la fecha de aprobación de cada pago, aplica los abonos primero al capital y no capitaliza el interés. La actualización automática de la tasa del Banco Central aún no está implementada.

## Verificación

Se ejecutaron pruebas de propiedades contra PostgreSQL aislado, once pruebas unitarias y seis de extremo a extremo de usuarios, la compilación del frontend y pruebas de finanzas. Un recorrido entre los tres servicios comprobó deuda, abonos parciales y transferencia, y se restauró un respaldo con obligaciones y comprobantes en tres bases aisladas. Faltan recorridos de interfaz y verificación del resto de criterios.
