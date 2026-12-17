-- ============================================================
--  ผ่อนเกณฑ์กรอกรหัสผิดสำหรับวันประชุมผู้ปกครอง (2026-12-17)
--  ผู้ปกครองในห้องประชุมที่ใช้ Wi-Fi โรงเรียนจะออกเน็ตด้วย IP เดียวกัน
--  เดิม: ผิดรวม 10 ครั้ง/15 นาที/IP → เปลี่ยนเป็น 60 ครั้ง/10 นาที/IP
--  (รหัส 6 ตัวจาก 31 ตัวอักษร ≈ 887 ล้านแบบ — ยังเดาไม่ได้)
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst  /  รันซ้ำได้
-- ============================================================
CREATE OR REPLACE FUNCTION public._pl_check(p_student_code TEXT, p_parent_code TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ip TEXT := split_part(COALESCE(current_setting('request.headers', true)::json->>'x-forwarded-for', 'unknown'), ',', 1);
  v_id UUID;
  v_fails INT;
BEGIN
  SELECT count(*) INTO v_fails FROM parent_code_attempts
   WHERE ip = v_ip AND at > NOW() - INTERVAL '10 minutes';
  IF v_fails >= 60 THEN
    RAISE EXCEPTION 'กรอกรหัสผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่' USING ERRCODE = 'P0001';
  END IF;
  SELECT u.id INTO v_id
    FROM users u JOIN parent_codes pc ON pc.student_id = u.id
   WHERE u.role = 'student'
     AND u.student_code = btrim(p_student_code)
     AND pc.code = upper(regexp_replace(COALESCE(p_parent_code, ''), '[^A-Za-z0-9]', '', 'g'));
  IF v_id IS NULL THEN
    INSERT INTO parent_code_attempts(ip) VALUES (v_ip);
    DELETE FROM parent_code_attempts WHERE at < NOW() - INTERVAL '1 day';
  END IF;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public._pl_check(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
