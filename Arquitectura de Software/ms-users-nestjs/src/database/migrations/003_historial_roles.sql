-- Mantiene cada período de asignación; solo una asignación activa por combinación.
ALTER TABLE user_conjunto_roles DROP CONSTRAINT IF EXISTS "UQ_user_conjunto_role_active";
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_conjunto_role_active"
  ON user_conjunto_roles (user_id, conjunto_id, role_id) WHERE estado = TRUE;
