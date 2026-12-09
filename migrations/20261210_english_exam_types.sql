-- ============================================================
--  Migration: แอดมินกำหนดประเภทข้อสอบภาษาอังกฤษเอง
--             (เพิ่ม/แก้/ลบ/ปิดใช้งาน + เลือกว่านักเรียนกรอกเองได้หรือไม่)
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  รันซ้ำได้ (idempotent) — ไม่ลบคะแนนที่มีอยู่
--  วันที่: 2026-12-10
-- ============================================================

-- 1) ตารางประเภทข้อสอบ
CREATE TABLE IF NOT EXISTS english_exam_types (
  key               TEXT PRIMARY KEY,          -- เช่น ielts, toefl, cutep, toeic
  label             TEXT NOT NULL,             -- ชื่อที่แสดง
  max               NUMERIC(6,2) NOT NULL DEFAULT 100,
  step              NUMERIC(6,2) NOT NULL DEFAULT 1,
  hint              TEXT,                      -- คำอธิบายช่วงคะแนน
  student_editable  BOOLEAN NOT NULL DEFAULT TRUE,  -- นักเรียนกรอกเองได้
  active            BOOLEAN NOT NULL DEFAULT TRUE,  -- แสดงให้เลือกตอนเพิ่มผลสอบ
  sort              INTEGER NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO english_exam_types (key, label, max, step, hint, sort) VALUES
  ('ielts', 'IELTS', 9,   0.5, '0–9',          1),
  ('toefl', 'TOEFL', 120, 1,   '0–120 (iBT)',  2),
  ('cutep', 'CUTEP', 120, 1,   '0–120',        3)
ON CONFLICT (key) DO NOTHING;

-- 2) เลิก CHECK แบบตายตัว → อ้างอิงตารางประเภทแทน
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN
    SELECT con.conname FROM pg_constraint con
    WHERE con.conrelid = 'public.student_english_exams'::regclass
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%exam_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.student_english_exams DROP CONSTRAINT %I', c);
  END LOOP;
END $$;

-- ประเภทที่มีคะแนนอยู่แล้วแต่ไม่อยู่ในตาราง (กันไว้) → เพิ่มให้อัตโนมัติ
INSERT INTO english_exam_types (key, label, sort)
SELECT DISTINCT exam_type, upper(exam_type), 99 FROM student_english_exams
WHERE exam_type IS NOT NULL
ON CONFLICT (key) DO NOTHING;

ALTER TABLE student_english_exams DROP CONSTRAINT IF EXISTS student_english_exams_exam_type_fkey;
ALTER TABLE student_english_exams
  ADD CONSTRAINT student_english_exams_exam_type_fkey
  FOREIGN KEY (exam_type) REFERENCES english_exam_types(key)
  ON UPDATE CASCADE ON DELETE RESTRICT;   -- ลบประเภทที่มีคะแนนอยู่ไม่ได้ (ให้ปิดใช้งานแทน)

-- 3) RLS ของตารางประเภท: ทุกคนที่ล็อกอินอ่านได้ / แอดมินแก้ได้
ALTER TABLE english_exam_types ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "exam_types_select" ON english_exam_types;
CREATE POLICY "exam_types_select" ON english_exam_types FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "exam_types_admin_write" ON english_exam_types;
CREATE POLICY "exam_types_admin_write" ON english_exam_types FOR ALL
  USING (current_user_role() = 'admin')
  WITH CHECK (current_user_role() = 'admin');

-- 4) นักเรียนเพิ่ม/แก้/ลบคะแนนของตัวเองได้ เฉพาะประเภทที่แอดมินเปิดให้กรอก
CREATE OR REPLACE FUNCTION public.exam_type_student_editable(p_key TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM english_exam_types
                 WHERE key = p_key AND student_editable AND active)
$$;

DROP POLICY IF EXISTS "english_self_write" ON student_english_exams;
CREATE POLICY "english_self_write" ON student_english_exams FOR ALL
  USING (student_id = auth.uid() AND exam_type_student_editable(exam_type))
  WITH CHECK (student_id = auth.uid() AND exam_type_student_editable(exam_type));

-- (policy เดิม english_select / english_admin_write / english_select_parent ยังใช้ต่อ)
