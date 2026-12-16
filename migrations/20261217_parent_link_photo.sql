-- ============================================================
--  รูปนักเรียนในหน้าประเมินของผู้ปกครอง (ลิงก์กลาง) (2026-12-17)
--  หน้าลิงก์กลางไม่มีการล็อกอิน จึงอ่านรูปจาก storage ส่วนตัวไม่ได้
--  → เก็บสำเนารูปเล็ก (96×96 ~3 KB) ในตาราง student_photo_thumbs
--    และให้ parent_link_open คืนรูปหลังตรวจรหัสผ่านแล้วเท่านั้น
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  รันซ้ำได้
-- ============================================================
CREATE TABLE IF NOT EXISTS student_photo_thumbs (
  student_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data       TEXT NOT NULL CHECK (length(data) < 60000 AND data LIKE 'data:image/%'),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE student_photo_thumbs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "photo_thumbs_select" ON student_photo_thumbs;
CREATE POLICY "photo_thumbs_select" ON student_photo_thumbs FOR SELECT
  USING (can_view_student(student_id));
DROP POLICY IF EXISTS "photo_thumbs_admin" ON student_photo_thumbs;
CREATE POLICY "photo_thumbs_admin" ON student_photo_thumbs FOR ALL
  USING (current_user_role() = 'admin') WITH CHECK (current_user_role() = 'admin');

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
    'photo', (SELECT t.data FROM student_photo_thumbs t WHERE t.student_id = v_id),
    'existing', COALESCE((
      SELECT json_agg(json_build_object('relation', pa.relation, 'evaluator_name', pa.evaluator_name,
                                        'levels', pa.levels, 'note', pa.note, 'updated_at', pa.updated_at))
        FROM parent_assessments pa
       WHERE pa.student_id = v_id AND pa.parent_id IS NULL AND pa.term = v_term), '[]'::json)
  ) INTO v_out FROM users u WHERE u.id = v_id;
  RETURN v_out;
END $$;
GRANT EXECUTE ON FUNCTION public.parent_link_open(TEXT, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
