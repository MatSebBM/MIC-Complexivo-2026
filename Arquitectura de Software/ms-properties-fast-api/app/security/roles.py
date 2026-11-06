ROLE_ADMIN = "ADMIN"
ROLE_OPERATOR = "OPERADOR"
ROLE_CLIENT = "CLIENTE"

# Lectura permitida para todos los usuarios autenticados (Residentes y Administradores)
READ_ROLES = (
    ROLE_ADMIN,
    ROLE_OPERATOR,
    ROLE_CLIENT,
)

# Escritura de catálogo de inmuebles, lotes y manzanas (Admin y Operadores/Conserjería)
PROPERTY_WRITE_ROLES = (
    ROLE_ADMIN,
    ROLE_OPERATOR,
)

# Gestión de control de ocupación e inquilinos
OCCUPANCY_WRITE_ROLES = (
    ROLE_ADMIN,
    ROLE_OPERATOR,
)

# Registro y gestión de censo de vehículos
VEHICLE_WRITE_ROLES = (
    ROLE_ADMIN,
    ROLE_OPERATOR,
    ROLE_CLIENT,
)

# Operaciones exclusivamente administrativas (bajas lógicas, configuración)
ADMIN_ONLY = (ROLE_ADMIN,)
