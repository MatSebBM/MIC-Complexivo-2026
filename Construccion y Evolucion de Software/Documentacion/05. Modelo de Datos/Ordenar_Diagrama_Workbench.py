# -*- coding: utf-8 -*-
# Ordena el diagrama del MER Sprint 1 en MySQL Workbench igual a la imagen de referencia.
# Uso: Scripting > Run Workbench Script File... > seleccionar este archivo.
import grt

ESCALA = 1.3
# tabla: (x, y, color de encabezado)
POS = {
    "proyecto_habitacional": (22, 140, "#173254"),
    "titularidad":           (295, 140, "#6E4BA0"),
    "persona":               (563, 152, "#6E4BA0"),
    "ocupacion":             (757, 140, "#6E4BA0"),
    "asignacion_anexo":      (943, 152, "#5A6978"),
    "anexo":                 (1248, 152, "#5A6978"),
    "area_comun":            (1458, 165, "#5A6978"),
    "etapa":                 (80, 376, "#2668BA"),
    "manzana":               (65, 600, "#168078"),
    "bloque_torre":          (301, 588, "#CD7028"),
    "piso_nivel":            (295, 824, "#A07D14"),
    "unidad_inmobiliaria":   (133, 1010, "#287846"),
}
# (tabla hija, columna FK) -> nombre de la relación
NOMBRE = {
    ("etapa", "proyecto_id"): "etapas",
    ("manzana", "etapa_id"): "manzanas",
    ("bloque_torre", "manzana_id"): "bloques",
    ("piso_nivel", "bloque_id"): "niveles",
    ("unidad_inmobiliaria", "manzana_id"): "casas",
    ("unidad_inmobiliaria", "piso_id"): "departamentos",
    ("unidad_inmobiliaria", "proyecto_id"): "unidades",
    ("titularidad", "persona_id"): "es propietario/a",
    ("titularidad", "unidad_id"): "titulares",
    ("ocupacion", "persona_id"): "reside",
    ("ocupacion", "unidad_id"): "ocupantes",
    ("asignacion_anexo", "anexo_id"): "se vincula",
    ("asignacion_anexo", "unidad_id"): "asignaciones",
    ("anexo", "proyecto_id"): "parqueaderos / bodegas",
    ("area_comun", "proyecto_id"): "areas comunes",
}

modelo = grt.root.wb.doc.physicalModels[0]
diagrama = modelo.diagrams[0]

# cardinalidad visible: notación UML (1 y 0..*)
try:
    modelo.connectionNotation = "uml"
except Exception as e:
    print("No se pudo cambiar la notación: %s" % e)

movidas = 0
for fig in diagrama.figures:
    tabla = getattr(fig, "table", None)
    if tabla is None or tabla.name not in POS:
        continue
    x, y, color = POS[tabla.name]
    fig.left = x * ESCALA
    fig.top = y * ESCALA
    fig.manualSizing = 0
    try:
        fig.color = color
    except Exception:
        pass
    movidas += 1

nombradas = 0
for con in diagrama.connections:
    fk = getattr(con, "foreignKey", None)
    if fk is None or len(fk.columns) == 0:
        continue
    clave = (fk.owner.name, fk.columns[0].name)
    if clave in NOMBRE:
        try:
            con.caption = NOMBRE[clave]
            nombradas += 1
        except Exception:
            pass

print("Tablas acomodadas: %d de 12 | relaciones con nombre: %d" % (movidas, nombradas))
