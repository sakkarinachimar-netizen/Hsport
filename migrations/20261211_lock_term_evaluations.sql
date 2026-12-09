-- ============================================================
--  Migration: ล็อกผลประเมินภาพรวมรายเทอม
--  นักเรียน 1 คน / 1 เทอม = ผลประเมินจากอาจารย์ 1 ชุด (UNIQUE เดิม)
--  - อาจารย์คนแรกที่ประเมินเป็นเจ้าของ → แก้ไข/ลบได้เฉพาะเจ้าของและแอดมิน
--  - อาจารย์คนอื่นดูได้ แต่เขียนทับไม่ได้ (เดิม upsert ทับกันได้)
--  - แอดมิน "ปลดล็อก" = ลบผลประเมินชุดนั้น แล้วให้อาจารย์ประเมินใหม่
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  รันซ้ำได้ (idempotent) — ไม่ลบข้อมูล
--  วันที่: 2026-12-11
-- ============================================================

-- term_evaluations ---------------------------------------------------------
DROP POLICY IF EXISTS "term_evaluations_insert" ON term_evaluations;
CREATE POLICY "term_evaluations_insert" ON term_evaluations FOR INSERT
  WITH CHECK (is_staff() AND evaluator_id = auth.uid());

DROP POLICY IF EXISTS "term_evaluations_update" ON term_evaluations;
CREATE POLICY "term_evaluations_update" ON term_evaluations FOR UPDATE
  USING      (evaluator_id = auth.uid() OR current_user_role() = 'admin')
  WITH CHECK (evaluator_id = auth.uid() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "term_evaluations_delete" ON term_evaluations;
CREATE POLICY "term_evaluations_delete" ON term_evaluations FOR DELETE
  USING (evaluator_id = auth.uid() OR current_user_role() = 'admin');

-- ห้ามเปลี่ยนเจ้าของผลประเมิน (กันแก้ evaluator_id เพื่อ "ยึด" ผลประเมินของคนอื่น)
CREATE OR REPLACE FUNCTION public.guard_term_eval_owner()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.evaluator_id IS DISTINCT FROM OLD.evaluator_id
     AND COALESCE(current_user_role(), '') <> 'admin' THEN
    RAISE EXCEPTION 'cannot change evaluator of a term evaluation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_term_eval_owner ON term_evaluations;
CREATE TRIGGER trg_guard_term_eval_owner
  BEFORE UPDATE ON term_evaluations
  FOR EACH ROW EXECUTE FUNCTION public.guard_term_eval_owner();

-- term_evaluation_evidence: แนบ/ถอดหลักฐานได้เฉพาะเจ้าของผลประเมินและแอดมิน ---------
DROP POLICY IF EXISTS "term_evaluation_evidence_insert" ON term_evaluation_evidence;
CREATE POLICY "term_evaluation_evidence_insert" ON term_evaluation_evidence FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM term_evaluations t
                      WHERE t.id = term_evaluation_id
                        AND (t.evaluator_id = auth.uid() OR current_user_role() = 'admin')));

DROP POLICY IF EXISTS "term_evaluation_evidence_delete" ON term_evaluation_evidence;
CREATE POLICY "term_evaluation_evidence_delete" ON term_evaluation_evidence FOR DELETE
  USING (EXISTS (SELECT 1 FROM term_evaluations t
                 WHERE t.id = term_evaluation_id
                   AND (t.evaluator_id = auth.uid() OR current_user_role() = 'admin')));
