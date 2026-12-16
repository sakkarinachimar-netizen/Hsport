-- ============================================================
--  ผู้ปกครองประเมินผ่านลิงก์กลาง (ไม่ต้องมีบัญชี) (2026-12-16)
--  ผู้ปกครองกรอก "เลขประจำตัวนักเรียน + รหัสผู้ปกครอง" → ประเมินได้
--  - parent_codes: รหัสผู้ปกครอง 1 รหัส/นักเรียน (อ่านได้เฉพาะแอดมิน)
--  - parent_assessments: รองรับแถวที่ไม่มี parent_id (มาจากลิงก์) แยกตาม relation
--  - ฟังก์ชันสำหรับหน้าเว็บ (anon): parent_link_open / parent_link_save
--    มีการจำกัดการเดารหัส: ผิดเกิน 10 ครั้ง/15 นาที ต่อ IP → พักชั่วคราว
--  - แอดมิน: admin_generate_parent_codes() ออกรหัสให้นักเรียนที่ยังไม่มี
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  ไฟล์นี้ไม่มีรหัสจริง (โฟลเดอร์ migrations เปิดสาธารณะบนเว็บ) / รันซ้ำได้
-- ============================================================

-- 1) parent_assessments รองรับการประเมินผ่านลิงก์
ALTER TABLE parent_assessments ALTER COLUMN parent_id DROP NOT NULL;
ALTER TABLE parent_assessments ADD COLUMN IF NOT EXISTS relation TEXT;
ALTER TABLE parent_assessments ADD COLUMN IF NOT EXISTS evaluator_name TEXT;
ALTER TABLE parent_assessments ADD COLUMN IF NOT EXISTS via_link BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS parent_assessments_link_uq
  ON parent_assessments (student_id, term, relation) WHERE parent_id IS NULL;

-- 2) รหัสผู้ปกครอง
CREATE TABLE IF NOT EXISTS parent_codes (
  student_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code       TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE parent_codes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "parent_codes_admin" ON parent_codes;
CREATE POLICY "parent_codes_admin" ON parent_codes FOR ALL
  USING (current_user_role() = 'admin') WITH CHECK (current_user_role() = 'admin');

-- บันทึกการกรอกผิด (ไม่มี policy → อ่าน/เขียนตรงไม่ได้ ใช้ผ่านฟังก์ชันเท่านั้น)
CREATE TABLE IF NOT EXISTS parent_code_attempts (
  id  BIGSERIAL PRIMARY KEY,
  ip  TEXT,
  at  TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE parent_code_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS parent_code_attempts_ip_at ON parent_code_attempts (ip, at);

-- 3) สุ่มรหัส 6 ตัว (ตัด 0/O/1/I/L ที่สับสนง่าย)
CREATE OR REPLACE FUNCTION public._pl_random_code()
RETURNS TEXT LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  alphabet CONSTANT TEXT := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  b BYTEA := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  out TEXT := '';
BEGIN
  FOR i IN 0..5 LOOP
    out := out || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1);
  END LOOP;
  RETURN out;
END $$;

-- ภาคเรียนปัจจุบัน: จากตั้งค่าระบบ ถ้าไม่ได้ตั้ง → เดาจากวันที่ (เหมือนหน้าเว็บ)
CREATE OR REPLACE FUNCTION public._pl_term()
RETURNS TEXT LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v TEXT; m INT := EXTRACT(MONTH FROM NOW() AT TIME ZONE 'Asia/Bangkok');
BEGIN
  SELECT value #>> '{}' INTO v FROM app_settings WHERE key = 'current_term';
  IF v ~ '^[123]/\d{4}$' THEN RETURN v; END IF;
  RETURN (CASE WHEN m BETWEEN 5 AND 10 THEN '1' ELSE '2' END) || '/' ||
         (EXTRACT(YEAR FROM NOW() AT TIME ZONE 'Asia/Bangkok')::int + 543);
END $$;

-- 4) ตรวจรหัส → student_id (ผิด/ไม่มี → NULL และนับครั้งผิด)
CREATE OR REPLACE FUNCTION public._pl_check(p_student_code TEXT, p_parent_code TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ip TEXT := split_part(COALESCE(current_setting('request.headers', true)::json->>'x-forwarded-for', 'unknown'), ',', 1);
  v_id UUID;
  v_fails INT;
BEGIN
  SELECT count(*) INTO v_fails FROM parent_code_attempts
   WHERE ip = v_ip AND at > NOW() - INTERVAL '15 minutes';
  IF v_fails >= 10 THEN
    RAISE EXCEPTION 'กรอกรหัสผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่' USING ERRCODE = 'P0001';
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

-- 5) เปิดหน้าประเมิน: คืนชื่อนักเรียน ภาคเรียนปัจจุบัน และผลที่เคยประเมินผ่านลิงก์ในภาคนี้
CREATE OR REPLACE FUNCTION public.parent_link_open(p_student_code TEXT, p_parent_code TEXT)
RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id UUID := _pl_check(p_student_code, p_parent_code);
  v_term TEXT;
  v_out JSON;
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'เลขประจำตัวนักเรียนหรือรหัสผู้ปกครองไม่ถูกต้อง' USING ERRCODE = 'P0001';
  END IF;
  v_term := _pl_term();
  SELECT json_build_object(
    'name', u.name, 'grade', u.grade, 'term', v_term,
    'existing', COALESCE((
      SELECT json_agg(json_build_object('relation', pa.relation, 'evaluator_name', pa.evaluator_name,
                                        'levels', pa.levels, 'note', pa.note, 'updated_at', pa.updated_at))
        FROM parent_assessments pa
       WHERE pa.student_id = v_id AND pa.parent_id IS NULL AND pa.term = v_term), '[]'::json)
  ) INTO v_out FROM users u WHERE u.id = v_id;
  RETURN v_out;
END $$;

-- 6) บันทึกผลประเมิน (1 ชุด/ภาคเรียน/ความสัมพันธ์ — ส่งซ้ำ = แก้ไข)
CREATE OR REPLACE FUNCTION public.parent_link_save(
  p_student_code TEXT, p_parent_code TEXT, p_relation TEXT, p_name TEXT, p_levels JSONB, p_note TEXT)
RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id UUID := _pl_check(p_student_code, p_parent_code);
  v_term TEXT;
  v_clean JSONB := '{}'::jsonb;
  k TEXT; v JSONB;
  v_at TIMESTAMPTZ := NOW();
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'เลขประจำตัวนักเรียนหรือรหัสผู้ปกครองไม่ถูกต้อง' USING ERRCODE = 'P0001';
  END IF;
  IF p_relation NOT IN ('บิดา', 'มารดา', 'ผู้ปกครอง') THEN
    RAISE EXCEPTION 'กรุณาเลือกความสัมพันธ์กับนักเรียน' USING ERRCODE = 'P0001';
  END IF;
  v_term := _pl_term();
  -- เก็บเฉพาะคะแนน 1–5 คีย์ยาวไม่เกิน 40 ตัว ไม่เกิน 30 ข้อ
  IF jsonb_typeof(p_levels) = 'object' THEN
    FOR k, v IN SELECT * FROM jsonb_each(p_levels) LIMIT 30 LOOP
      IF length(k) <= 40 AND jsonb_typeof(v) = 'number' AND (v #>> '{}')::numeric IN (1,2,3,4,5) THEN
        v_clean := v_clean || jsonb_build_object(k, (v #>> '{}')::int);
      END IF;
    END LOOP;
  END IF;
  IF v_clean = '{}'::jsonb THEN
    RAISE EXCEPTION 'กรุณาประเมินอย่างน้อย 1 ข้อ' USING ERRCODE = 'P0001';
  END IF;

  UPDATE parent_assessments
     SET levels = v_clean, note = left(p_note, 2000), evaluator_name = left(btrim(p_name), 120),
         via_link = TRUE, updated_at = v_at
   WHERE student_id = v_id AND term = v_term AND relation = p_relation AND parent_id IS NULL;
  IF NOT FOUND THEN
    INSERT INTO parent_assessments (parent_id, student_id, term, relation, evaluator_name, levels, note, via_link, updated_at)
    VALUES (NULL, v_id, v_term, p_relation, left(btrim(p_name), 120), v_clean, left(p_note, 2000), TRUE, v_at);
  END IF;
  RETURN json_build_object('term', v_term, 'updated_at', v_at);
END $$;

-- 7) แอดมิน: ออกรหัสให้นักเรียนที่ยังไม่มี → คืนจำนวนที่ออกใหม่
CREATE OR REPLACE FUNCTION public.admin_generate_parent_codes()
RETURNS INT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n INT;
BEGIN
  IF auth.uid() IS NOT NULL AND COALESCE(current_user_role(), '') <> 'admin' THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  INSERT INTO parent_codes (student_id, code)
  SELECT u.id, _pl_random_code() FROM users u
   WHERE u.role = 'student' AND NOT EXISTS (SELECT 1 FROM parent_codes pc WHERE pc.student_id = u.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- สิทธิ์เรียกฟังก์ชัน
REVOKE ALL ON FUNCTION public._pl_check(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._pl_random_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._pl_term() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_link_open(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_link_save(TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_generate_parent_codes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_generate_parent_codes() TO authenticated;

NOTIFY pgrst, 'reload schema';
