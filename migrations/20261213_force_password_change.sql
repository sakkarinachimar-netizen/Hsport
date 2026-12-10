-- ============================================================
--  บังคับเปลี่ยนรหัสผ่านเมื่อเข้าใช้ครั้งแรก (2026-12-13)
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  รันซ้ำได้ (idempotent)
-- ============================================================

-- 1) ธง "ต้องเปลี่ยนรหัสผ่าน"
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

-- 2) บัญชีที่สร้างใหม่: อ่านธงจาก metadata ตอนสมัคร (หน้าแอดมินส่ง must_change_password = true)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_role TEXT := COALESCE(NEW.raw_user_meta_data->>'role', 'student');
  v_code TEXT;
BEGIN
  IF v_role NOT IN ('student','teacher','admin','parent') THEN
    v_role := 'student';
  END IF;
  INSERT INTO public.users (id, email, name, role, student_code, nick, grade, must_change_password)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    v_role,
    CASE WHEN v_role = 'parent' THEN NULL ELSE NEW.raw_user_meta_data->>'student_code' END,
    NEW.raw_user_meta_data->>'nick',
    NEW.raw_user_meta_data->>'grade',
    COALESCE((NEW.raw_user_meta_data->>'must_change_password')::boolean, FALSE)
  )
  ON CONFLICT (id) DO NOTHING;

  IF v_role = 'parent' AND COALESCE(NEW.raw_user_meta_data->>'parent_of', '') <> '' THEN
    FOR v_code IN
      SELECT trim(x) FROM regexp_split_to_table(NEW.raw_user_meta_data->>'parent_of', '[,;\s]+') AS x
      WHERE trim(x) <> ''
    LOOP
      INSERT INTO public.parent_students (parent_id, student_id, relation)
      SELECT NEW.id, u.id, NULLIF(NEW.raw_user_meta_data->>'relation', '')
      FROM public.users u
      WHERE u.role = 'student' AND u.student_code = v_code
      ON CONFLICT (parent_id, student_id) DO NOTHING;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

-- 3) ผู้ใช้ปลดธงของตัวเองเองไม่ได้ (ต้องผ่านฟังก์ชันด้านล่างหลังเปลี่ยนรหัสแล้ว) — แอดมินตั้ง/ปลดได้
CREATE OR REPLACE FUNCTION public.guard_password_flag()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.must_change_password IS DISTINCT FROM OLD.must_change_password
     AND auth.uid() IS NOT NULL                       -- SQL Editor / service role ผ่านได้
     AND COALESCE(current_user_role(), '') <> 'admin'
     AND COALESCE(current_setting('pf.password_changed', true), '') <> 'on' THEN
    RAISE EXCEPTION 'only admin can change must_change_password';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_password_flag ON public.users;
CREATE TRIGGER trg_guard_password_flag
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.guard_password_flag();

-- 4) เรียกหลังเปลี่ยนรหัสผ่านสำเร็จ → ปลดธงของตัวเอง
CREATE OR REPLACE FUNCTION public.clear_my_password_flag()
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM set_config('pf.password_changed', 'on', true);
  UPDATE users SET must_change_password = FALSE WHERE id = auth.uid();
END;
$$;
GRANT EXECUTE ON FUNCTION public.clear_my_password_flag() TO authenticated;

-- 5) นักเรียน ม.4/143 ที่นำเข้าไปแล้วด้วยรหัสชั่วคราว → บังคับเปลี่ยนตอนเข้าครั้งแรก
--    (ตรวจก่อนได้: SELECT student_code, name FROM users WHERE role='student' AND grade='4/143';)
--    เฉพาะคนที่ "ยังไม่เคยล็อกอิน" — ใครเข้าระบบไปแล้วจะไม่ถูกบังคับซ้ำ
UPDATE users u SET must_change_password = TRUE
  FROM auth.users a
 WHERE a.id = u.id
   AND u.role = 'student' AND u.grade = '4/143'
   AND a.last_sign_in_at IS NULL;
