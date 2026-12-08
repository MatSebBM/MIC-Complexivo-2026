# Matriz de trazabilidad — Sprint 2

Rama: `feat/sprint-2` · historias HU-03, HU-04, HU-05 y HU-06 · RF-17 a RF-46.

**Estado de revisión:** esta matriz identifica código y pruebas, pero no acredita por sí sola la aceptación completa. En particular, muchos endpoints aún no tienen recorrido completo en la interfaz, y deben verificarse los criterios de las historias, los permisos y la ejecución con datos reales antes de cerrar el sprint. Las referencias a `mvn test` no sustituyen pruebas individuales para cada requisito.

Brechas confirmadas al contrastar las historias: RF-21 aún requiere verificar todos los cambios que afectan a períodos cerrados; RF-22 y RF-39 requieren aceptación en navegador y conciliación de los registros históricos que no permiten certificar el saldo; RF-28 rechaza un pago superior a las obligaciones ya generadas, por lo que aún no cubre meses futuros; RF-31 aún no integra restricciones con reservas/votaciones; RF-32 necesita aceptación integral y verificación de la asignación automática de pagos. RF-40 tiene filtros y reimpresión en pantalla, pendientes de validar con un egreso real. Estas brechas permanecen abiertas aunque la tabla siguiente identifique endpoints o tablas relacionadas.

Los informes por rubro y diario incluyen ahora pagos de expensas aprobados y no anulados; el presupuesto contra ejecutado incluye variación porcentual. `Sprint2FinanceServiceDatabaseTest` comprueba estos valores contra PostgreSQL aislado.
RF-43 tiene vista y descarga CSV basadas en la misma consulta; `Sprint2ReportsControllerTest` comprueba la correspondencia de datos. Aún falta un recorrido de aceptación en navegador.
RF-45 presenta en la interfaz un resumen calculado a partir de los movimientos mostrados; falta verificar el recorrido en navegador. RF-34 conserva el pago anulado y restituye el saldo en cartera; `Sprint2FinanceServiceDatabaseTest` verifica el caso de un pago aprobado anulado. Queda por verificar el tratamiento de otras modalidades de anulación.
La generación ordinaria por lote y la extraordinaria bloquean las viviendas activas en propiedades hasta confirmar la escritura financiera. `ViviendaWriteLockTest` verifica la espera y rechazo de viviendas ajenas en PostgreSQL aislado; `Sprint2HomeAccessTest` verifica la coordinación desde el controlador.
RF-21 dispone de cierre mensual en pantalla. La generación ordinaria individual y masiva exige cerrar el período anterior cuando hay actividad previa; la generación, cierre y registros nuevos de ingresos y egresos comparten bloqueo por conjunto. Se rechaza emitir nuevas obligaciones para un período cerrado. El vencimiento ordinario por defecto usa el día límite de la configuración vigente. El cierre exige resolver pagos y egresos pendientes y comparte el bloqueo con registro, revisión y anulación de pagos, anulación de ingresos y aprobación y firma de egresos; esos movimientos no se pueden cambiar para un mes cerrado. Las pruebas de servicio verifican estas operaciones y la prueba de concurrencia verifica el bloqueo en PostgreSQL aislado; sigue pendiente la auditoría de otros cambios que afecten al período y el recorrido de aceptación en navegador.

La migración `ms-finances-springboot/migrations/005_sprint2_finanzas.sql` es incremental: crea las tablas nuevas y agrega columnas con `IF NOT EXISTS`, por lo que no reemplaza datos del sprint 1. Todas las consultas de la API Sprint 2 reciben el `conjunto_id` desde la sesión vigente; no se acepta el conjunto enviado por el cliente.

| Requisito | Evidencia implementada | Verificación |
|---|---|---|
| RF-17 | `POST/GET /api/v1/sprint2/presupuestos`; único presupuesto por conjunto/año y acta obligatoria | `mvn test`, restricción `UNIQUE(conjunto_id, anio)` |
| RF-18 | Catálogo `rubros`, código único, tipo, base reglamentaria y estado activo | `POST /rubros`, validación de rubro activo en expensas e ingresos |
| RF-19 | `POST /expensas/generar` para una o todas las viviendas, prorrateo por alícuota y período único | migración `uq_alicuota_ordinaria_periodo` |
| RF-20 | `POST /expensas/extraordinarias` exige acta, destino y fecha límite | validación de payload y tabla `cuotas_extraordinarias` |
| RF-21 | `POST /cierres/{periodo}`; se bloquea generación e ingresos del mes cerrado | tabla `cierres_mensuales` y `isClosed` |
| RF-22 | Al cerrar el mes se registra el porcentaje vigente sobre el capital ordinario efectivamente cobrado, sin incluir mora; el resumen presenta el saldo del fondo por separado | `ReserveFund`, migración 006 y `Sprint2FinanceServiceDatabaseTest`; pendiente recorrido de aceptación y conciliación histórica |
| RF-23 | `POST /pagos/distribuir` acepta pago total/parcial y reparte anticipos FIFO por vivienda | `payment_allocations` y estados de comprobante |
| RF-24 | Numeración por conjunto mediante `ReceiptNumbers`, método de pago y comprobante | `GET /reportes/diario`, secuencia existente |
| RF-25 | `POST /ingresos` con rubro, concepto, forma de pago y recibo | aislamiento por conjunto |
| RF-26 | Mora existente: porcentaje configurado por conjunto o interés simple anual por días sobre saldo | `FinancesServiceImpl.recalculateLateFee`, `LateFeeTest` |
| RF-27 | `GET /cartera/{viviendaId}/aviso` separa mes actual y deuda anterior | consulta `collectionNotice` |
| RF-28 | Distribución FIFO a obligaciones de meses sucesivos | `registerPayment` + `payment_allocations` |
| RF-29 | Estado de cuenta con generado, pagado y saldo por vivienda/período | `GET /cartera/{viviendaId}/estado` |
| RF-30 | Cartera agrupada por vivienda con saldo y días de mora | `GET /cartera` |
| RF-31 | Restricciones parametrizadas por vivienda y tipo | `POST /cartera/restricciones`, `restricciones_mora` |
| RF-32 | Acuerdo con cronograma, pantalla y conciliación periódica; resta verificar recorridos y reglas de asignación de pagos | `POST/GET /cartera/.../acuerdos`, `AgreementScheduleTest`, `Sprint2FinanceServiceDatabaseTest`, migración 007 |
| RF-33 | Certificado habilitado únicamente con saldo cero y sin restricciones | `GET /cartera/{viviendaId}/certificado` |
| RF-34 | Anulación de comprobante/ingreso con motivo y responsable; no se elimina historial | `POST /pagos/{id}/anular`, `POST /ingresos/{id}/anular` |
| RF-35 | Historial conserva recibos anulados identificados | `GET /cartera/{viviendaId}/historial` |
| RF-36 | Egreso existente conserva proveedor, rubro/categoría, factura, fecha, forma y concepto | `expenses`, migración 005 y API `/expenses` |
| RF-37 | Límites por cargo configurados, aprobación y estado pendiente | `FinancesServiceImpl.requiredApprovalRole` |
| RF-38 | Firma conjunta de presidente y tesorero/admin antes de `APROBADO` | `ExpenseApprovalTest` |
| RF-39 | Egreso del fondo exige aprobación y ambas firmas; se registra el movimiento y se impide sobregirar, incluso en fechas anteriores | `ReserveFund`, `Sprint2FinanceServiceDatabaseTest`; falta aceptación en navegador |
| RF-40 | Lista de egresos con filtro por fechas y rubro, total mostrado y reimpresión con firmas y estado | `GET /expenses`, `expense_number`; filtros visibles en navegador, falta validar reimpresión con datos |
| RF-41 | Informe periódico de ingresos, pagos, egresos, balance y cartera | `GET /reportes/periodico` |
| RF-42 | Informe por vivienda de generado, pagado y pendiente | `GET /reportes/viviendas` |
| RF-43 | Informe por rubro con exportación CSV | `GET /reportes/rubros` |
| RF-44 | Presupuesto frente a ejecutado y variación por rubro | `GET /reportes/presupuesto` |
| RF-45 | Libro diario de ingresos y egresos en intervalo | `GET /reportes/diario` |
| RF-46 | Informe anual con balance/superávit o déficit | `GET /reportes/anual` |

## Reglas y decisiones

- Los acuerdos consideran abonos aprobados de la vivienda con fecha de pago y validación posteriores a la firma y anteriores al siguiente acuerdo. Las cuotas se concilian por importe acumulado y fecha de vencimiento; un proceso periódico revisa los acuerdos vigentes. Esta asignación automática aún requiere aceptación del equipo y no sustituye el control de reservas ni votaciones.
- La mora `INTERES` aplica interés simple anual prorrateado por días vencidos sobre el saldo pendiente, con divisor 365 y tasa configurada para el conjunto.
- El documento de Alison menciona 30% para Los Pinos y una pantalla antigua del sprint 1 mencionaba 20%. La implementación no fija ninguno de los dos valores: usa el parámetro vigente de cada conjunto y la pantalla ahora lo presenta como “mora configurada”.
- `valorBase` de generación se recibe explícitamente porque el SRS exige el cálculo por alícuota, pero el modelo de configuración existente no tenía un importe monetario base. La alícuota se aplica como `valorBase × porcentaje / 100`.
- La exportación financiera interna subió a versión 4 e incluye las nuevas tablas; el paquete de usuarios conserva versión 6 para compatibilidad con mantenimiento y propiedades. La restauración mantiene lectura de paquetes financieros v3 y valida los nuevos paquetes v4/v6.
