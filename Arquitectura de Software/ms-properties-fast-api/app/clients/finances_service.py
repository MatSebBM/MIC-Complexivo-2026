"""Consulta fail-closed del saldo antes de mutar la titularidad del catastro."""
import httpx
from fastapi import HTTPException, status


async def exigir_saldo_disponible(
    client: httpx.AsyncClient,
    vivienda_id: str,
    authorization: str | None,
) -> None:
    """Impide la operación si finanzas no puede entregar un saldo verificable.

    El contrato interno aún no se publica por Kong. Hasta que finanzas exponga
    esta ruta, una transferencia o baja se rechaza sin modificar el catastro.
    """
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Se requiere autenticación")
    try:
        response = await client.get(
            f"/api/v1/deudas/viviendas/{vivienda_id}/saldo",
            headers={"Authorization": authorization},
        )
    except httpx.TimeoutException:
        raise HTTPException(status_code=503, detail="No se pudo verificar el saldo: finanzas no respondió a tiempo")
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="No se pudo verificar el saldo de la vivienda")
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail="La información de deuda no está disponible; la operación fue impedida")
    try:
        payload = response.json()
        pendiente = payload["saldo_pendiente"]
        if not isinstance(pendiente, bool):
            raise ValueError
    except (ValueError, TypeError, KeyError):
        raise HTTPException(status_code=502, detail="Finanzas devolvió un saldo no verificable; la operación fue impedida")
    if pendiente:
        raise HTTPException(status_code=409, detail="La vivienda mantiene un saldo pendiente; no se puede transferir ni deshabilitar")
