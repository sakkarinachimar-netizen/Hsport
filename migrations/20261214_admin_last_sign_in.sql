-- ============================================================
--  แอดมินดูวันเวลาเข้าระบบล่าสุดของผู้ใช้ (2026-12-14)
--  ข้อมูลอยู่ใน auth.users ซึ่งหน้าเว็บอ่านตรงไม่ได้ → ฟังก์ชันนี้คืนให้เฉพาะแอดมิน
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  ไม่แก้ข้อมูลใด ๆ / รันซ้ำได้
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_last_sign_ins()
RETURNS TABLE (id UUID, last_sign_in_at TIMESTAMPTZ, created_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF COALESCE(current_user_role(), '') <> 'admin' THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  RETURN QUERY SELECT a.id, a.last_sign_in_at, a.created_at FROM auth.users a;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_last_sign_ins() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_last_sign_ins() TO authenticated;
