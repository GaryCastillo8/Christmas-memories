-- ============================================================================
-- FIRE SPACE — CREAR LA PRIMERA PROPIETARIA (OWNER)
-- ----------------------------------------------------------------------------
-- Ejecuta este archivo UNA VEZ en el SQL Editor de Supabase después de
-- haber ejecutado 01_schema.sql.
--
-- 1. Cambia los tres valores de abajo.
-- 2. Elige un código de acceso que recuerdes, con al menos 10 letras/números.
--    La forma recomendada es FIRE-XXXXX-XXXXX.
-- 3. Ejecuta la sentencia SELECT.
-- 4. Abre admin.html e inicia sesión con tu código.
--
-- El código se guarda con hash bcrypt antes de almacenarse. Nunca se guarda en
-- texto plano y no se puede recuperar después. Si lo pierdes, pide a quien
-- administre la base de datos que ejecute este archivo de nuevo con un código
-- nuevo (y un usuario distinto, o elimina antes el miembro antiguo).
-- ============================================================================

select public.create_owner(
  'Tu Nombre',              -- tu nombre visible, p. ej. 'Luisa'
  'tu_usuario',             -- en minúsculas, p. ej. 'luisa'
  'FIRE-XXXXX-XXXXX'        -- CAMBIA ESTO antes de ejecutar
);

-- Al terminar verás el UUID del nuevo miembro en el panel de resultados.
--
-- Para añadir más propietarias (rara vez hace falta), ejecuta la misma función
-- con otro usuario y otro código. La propietaria puede añadir administradores
-- desde el estudio.
