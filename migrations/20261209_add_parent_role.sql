-- ============================================================
--  Migration: บัญชีผู้ปกครอง (role = 'parent')
--             + ผูกผู้ปกครองกับนักเรียน + ผู้ปกครองประเมินสมรรถนะ
--             + ปิดการอ่านข้อมูลรายบุคคลข้ามคน (RLS)
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  Additive — ไม่ลบตาราง/ข้อมูลเดิม (แก้ CHECK ของ users.role, แทนที่ policy SELECT บางตัว)
--  รันซ้ำได้ (idempotent)
--  วันที่: 2026-12-09
-- ============================================================

-- 1) อนุญาต role 'parent' ------------------------------------------------
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN
    SELECT con.conname FROM pg_constraint con
    WHERE con.conrelid = 'public.users'::regclass
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT %I', c);
  END LOOP;
END $$;

ALTER TABLE public.users
  ADD CONSTRAINT users_role_check CHECK (role IN ('student','teacher','admin','parent'));

-- 2) ตารางผูกผู้ปกครอง ↔ นักเรียน (หลายต่อหลาย) ---------------------------
CREATE TABLE IF NOT EXISTS parent_students (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  relation    TEXT,                      -- บิดา / มารดา / ผู้ปกครอง
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (parent_id, student_id)
);
CREATE INDEX IF NOT EXISTS parent_students_student_idx ON parent_students(student_id);

-- ผู้ใช้ปัจจุบันเป็นผู้ปกครองของนักเรียนคนนี้หรือไม่ (SECURITY DEFINER กัน RLS วนซ้ำ)
CREATE OR REPLACE FUNCTION public.is_parent_of(p_student UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM parent_students
    WHERE parent_id = auth.uid() AND student_id = p_student
  )
$$;

-- เห็นข้อมูลรายบุคคลของนักเรียนคนนี้ได้ไหม: ตัวเอง / ครู+แอดมิน / ผู้ปกครองที่ผูกไว้
CREATE OR REPLACE FUNCTION public.can_view_student(p_student UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p_student = auth.uid() OR is_staff() OR is_parent_of(p_student)
$$;

ALTER TABLE parent_students ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "parent_students_select" ON parent_students;
CREATE POLICY "parent_students_select" ON parent_students FOR SELECT
  USING (parent_id = auth.uid() OR student_id = auth.uid() OR is_staff());

DROP POLICY IF EXISTS "parent_students_admin_write" ON parent_students;
CREATE POLICY "parent_students_admin_write" ON parent_students FOR ALL
  USING (current_user_role() = 'admin')
  WITH CHECK (current_user_role() = 'admin');

-- 3) ผู้ปกครองประเมินสมรรถนะ (รายเทอม, ผู้ปกครองแต่ละคนแยกกัน) -----------
CREATE TABLE IF NOT EXISTS parent_assessments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  term        TEXT NOT NULL,               -- เช่น "2/2569"
  levels      JSONB NOT NULL DEFAULT '{}', -- { competency_key: 1-5 }
  note        TEXT,
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (parent_id, student_id, term)
);
CREATE INDEX IF NOT EXISTS parent_assessments_student_idx ON parent_assessments(student_id);

ALTER TABLE parent_assessments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "parent_assessments_select" ON parent_assessments;
CREATE POLICY "parent_assessments_select" ON parent_assessments FOR SELECT
  USING (can_view_student(student_id));

DROP POLICY IF EXISTS "parent_assessments_insert" ON parent_assessments;
CREATE POLICY "parent_assessments_insert" ON parent_assessments FOR INSERT
  WITH CHECK (parent_id = auth.uid() AND is_parent_of(student_id));

DROP POLICY IF EXISTS "parent_assessments_update" ON parent_assessments;
CREATE POLICY "parent_assessments_update" ON parent_assessments FOR UPDATE
  USING (parent_id = auth.uid() AND is_parent_of(student_id))
  WITH CHECK (parent_id = auth.uid() AND is_parent_of(student_id));

DROP POLICY IF EXISTS "parent_assessments_delete" ON parent_assessments;
CREATE POLICY "parent_assessments_delete" ON parent_assessments FOR DELETE
  USING (parent_id = auth.uid() OR current_user_role() = 'admin');

-- 4) ปิดช่องโหว่: ข้อมูลรายบุคคลเดิมเปิดให้ "ใครก็ได้ที่ล็อกอิน" อ่าน --------
--    เปลี่ยนเป็น ตัวเอง / ครู+แอดมิน / ผู้ปกครองที่ผูกไว้

-- users: ผู้ปกครองเห็นเฉพาะตัวเอง ลูกที่ผูกไว้ และครู/แอดมิน
--        (นักเรียน/ครู/แอดมิน เห็นเหมือนเดิม)
DROP POLICY IF EXISTS "users_select" ON users;
CREATE POLICY "users_select" ON users FOR SELECT
  USING (
    auth.uid() IS NOT NULL AND (
      COALESCE(current_user_role(), '') <> 'parent'
      OR id = auth.uid()
      OR is_parent_of(id)
      OR role IN ('teacher','admin')
    )
  );

DROP POLICY IF EXISTS "self_assessments_select" ON self_assessments;
CREATE POLICY "self_assessments_select" ON self_assessments FOR SELECT
  USING (can_view_student(student_id));

DROP POLICY IF EXISTS "term_evaluations_select" ON term_evaluations;
CREATE POLICY "term_evaluations_select" ON term_evaluations FOR SELECT
  USING (can_view_student(student_id));

DROP POLICY IF EXISTS "term_evaluation_evidence_select" ON term_evaluation_evidence;
CREATE POLICY "term_evaluation_evidence_select" ON term_evaluation_evidence FOR SELECT
  USING (EXISTS (SELECT 1 FROM term_evaluations t
                 WHERE t.id = term_evaluation_id AND can_view_student(t.student_id)));

DROP POLICY IF EXISTS "drive_select" ON evidence_drive_links;
CREATE POLICY "drive_select" ON evidence_drive_links FOR SELECT
  USING (EXISTS (SELECT 1 FROM evidence_items e
                 WHERE e.id = evidence_id
                   AND (can_view_student(e.student_id)
                        OR e.assigned_teacher_id = auth.uid())));

-- 5) ผู้ปกครองอ่านข้อมูลของลูกได้ (เพิ่ม policy SELECT แยก — ไม่แตะ policy เดิม) ---
DROP POLICY IF EXISTS "evidence_select_parent" ON evidence_items;
CREATE POLICY "evidence_select_parent" ON evidence_items FOR SELECT
  USING (is_parent_of(student_id));

DROP POLICY IF EXISTS "eval_select_parent" ON evaluations;
CREATE POLICY "eval_select_parent" ON evaluations FOR SELECT
  USING (is_parent_of(student_id));

DROP POLICY IF EXISTS "grades_select_parent" ON student_grades;
CREATE POLICY "grades_select_parent" ON student_grades FOR SELECT
  USING (is_parent_of(student_id));

DROP POLICY IF EXISTS "english_select_parent" ON student_english_exams;
CREATE POLICY "english_select_parent" ON student_english_exams FOR SELECT
  USING (is_parent_of(student_id));

DROP POLICY IF EXISTS "reg_select_parent" ON activity_registrations;
CREATE POLICY "reg_select_parent" ON activity_registrations FOR SELECT
  USING (is_parent_of(student_id));

DROP POLICY IF EXISTS "appl_select_parent" ON internship_applications;
CREATE POLICY "appl_select_parent" ON internship_applications FOR SELECT
  USING (is_parent_of(student_id));

-- 6) trigger สร้างโปรไฟล์: รองรับ parent + ผูกลูกอัตโนมัติจาก metadata ----------
--    metadata.parent_of = รหัสนักเรียน (หลายคนคั่นด้วย , ; หรือเว้นวรรค)
--    metadata.relation  = บิดา / มารดา / ผู้ปกครอง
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
  INSERT INTO public.users (id, email, name, role, student_code, nick, grade)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    v_role,
    CASE WHEN v_role = 'parent' THEN NULL ELSE NEW.raw_user_meta_data->>'student_code' END,
    NEW.raw_user_meta_data->>'nick',
    NEW.raw_user_meta_data->>'grade'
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ตรวจผล:
-- SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.users'::regclass AND contype='c';
-- SELECT * FROM parent_students;
