-- ============================================================
--  Migration รวม (2026-12-12)
--   1) โปรไฟล์อาจารย์: ห้องที่ปรึกษา (users.advisor_classes)
--   2) ตั้งค่าระบบ (app_settings): ชื่อสถานศึกษา / ภาคเรียนปัจจุบัน / สีหลัก
--   3) ฝึกงาน: ยกเลิกคำขอ, กันจองเกินที่นั่ง/สมัครซ้อน, บันทึกสะท้อนคิด, อาจารย์ประเมินผลการฝึก
--   4) ประเมินตนเอง: เหตุผลรายสมรรถนะ, หลักฐานอ้างอิง, เป้าหมายเทอมถัดไป
--   5) หลักฐาน: สมรรถนะย่อย (evidence_items.sub_competencies)
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  Additive + รันซ้ำได้ (idempotent) — ไม่ลบข้อมูลเดิม
-- ============================================================

-- 1) โปรไฟล์อาจารย์ -----------------------------------------------------------
--    รหัสบุคลากร → users.student_code, กลุ่มสาระ/สังกัด → users.grade (ใช้ช่องเดิม)
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS advisor_classes TEXT;   -- เช่น "5/153, 5/154"

-- 2) ตั้งค่าระบบ ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB,
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_select" ON app_settings;
CREATE POLICY "app_settings_select" ON app_settings FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "app_settings_admin_write" ON app_settings;
CREATE POLICY "app_settings_admin_write" ON app_settings FOR ALL
  USING (current_user_role() = 'admin')
  WITH CHECK (current_user_role() = 'admin');

INSERT INTO app_settings (key, value) VALUES
  ('school_name',  to_jsonb('โรงเรียนสาธิตมหาวิทยาลัยศรีนครินทรวิโรฒ ปทุมวัน'::text)),
  ('current_term', 'null'::jsonb),
  ('primary_color', to_jsonb('#2f6bff'::text))
ON CONFLICT (key) DO NOTHING;

-- 3) ฝึกงาน --------------------------------------------------------------------
ALTER TABLE internship_applications
  ADD COLUMN IF NOT EXISTS reflection    TEXT,
  ADD COLUMN IF NOT EXISTS reflection_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS eval_comment  TEXT,
  ADD COLUMN IF NOT EXISTS evaluated_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS evaluated_at  TIMESTAMPTZ;

-- นักเรียนยกเลิกคำขอของตัวเองได้ขณะยัง "รออนุมัติ" / แอดมินลบได้
DROP POLICY IF EXISTS "appl_delete" ON internship_applications;
CREATE POLICY "appl_delete" ON internship_applications FOR DELETE
  USING ((student_id = auth.uid() AND status = 'pending') OR current_user_role() = 'admin');

-- ก่อนสมัคร: ที่ต้องเปิดอยู่ + ยังมีที่นั่ง + นักเรียนไม่มีคำขอที่ค้าง/อนุมัติอยู่แล้ว
-- (ล็อกแถวสถานที่ กันสองคนกดพร้อมกันจนเกินที่นั่ง)
CREATE OR REPLACE FUNCTION public.check_internship_apply()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  s RECORD;
  c INT;
BEGIN
  SELECT * INTO s FROM internship_sites WHERE id = NEW.site_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบสถานที่ฝึกงาน'; END IF;
  IF s.status = 'closed' THEN RAISE EXCEPTION 'สถานที่นี้ปิดรับสมัครแล้ว'; END IF;

  SELECT COUNT(*) INTO c FROM internship_applications
    WHERE site_id = NEW.site_id AND status IN ('pending','approved');
  IF COALESCE(s.cap, 0) > 0 AND c >= s.cap THEN
    RAISE EXCEPTION 'ที่นั่งเต็มแล้ว';
  END IF;

  IF EXISTS (SELECT 1 FROM internship_applications
             WHERE student_id = NEW.student_id AND status IN ('pending','approved')) THEN
    RAISE EXCEPTION 'มีคำขอฝึกงานที่รออนุมัติหรือได้รับอนุมัติอยู่แล้ว';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_internship_apply ON internship_applications;
CREATE TRIGGER trg_check_internship_apply
  BEFORE INSERT ON internship_applications
  FOR EACH ROW EXECUTE FUNCTION public.check_internship_apply();

-- นักเรียนส่งบันทึกสะท้อนคิดหลังฝึก (เฉพาะคำขอของตัวเองที่อนุมัติแล้ว)
-- ใช้ฟังก์ชันแทน policy UPDATE เพื่อไม่ให้นักเรียนแก้ status/score เองได้
CREATE OR REPLACE FUNCTION public.submit_internship_reflection(p_app UUID, p_text TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE internship_applications
     SET reflection = NULLIF(trim(p_text), ''),
         reflection_done = (NULLIF(trim(p_text), '') IS NOT NULL),
         reflection_at = NOW()
   WHERE id = p_app AND student_id = auth.uid() AND status = 'approved';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ส่งบันทึกไม่ได้ — ต้องเป็นคำขอของคุณที่ได้รับอนุมัติแล้ว';
  END IF;
END;
$$;
GRANT EXECUTE ON FUNCTION public.submit_internship_reflection(UUID, TEXT) TO authenticated;

-- 4) ประเมินตนเอง --------------------------------------------------------------
ALTER TABLE self_assessments
  ADD COLUMN IF NOT EXISTS reasons       JSONB NOT NULL DEFAULT '{}',  -- { competency_key: "เหตุผล/ตัวอย่าง" }
  ADD COLUMN IF NOT EXISTS evidence_refs JSONB NOT NULL DEFAULT '{}',  -- { competency_key: [evidence_id, ...] }
  ADD COLUMN IF NOT EXISTS goals         TEXT;                          -- เป้าหมายภาคเรียนถัดไป

-- 5) สมรรถนะย่อยของหลักฐาน ----------------------------------------------------
--    เก็บเป็น "<competency_key>:<sub_key>" เช่น "inquiry:1.1"
ALTER TABLE evidence_items
  ADD COLUMN IF NOT EXISTS sub_competencies TEXT[] NOT NULL DEFAULT '{}';
