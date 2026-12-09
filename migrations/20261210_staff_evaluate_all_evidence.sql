-- ============================================================
--  Migration: อาจารย์ทุกคนประเมินหลักฐานของนักเรียนคนใดก็ได้
--  (เลิกผูกการประเมินกับ "อาจารย์ที่นักเรียนเลือก")
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  รันซ้ำได้ (idempotent) — ไม่ลบข้อมูล
--  วันที่: 2026-12-10
-- ============================================================

-- เดิม: ครูแก้ evidence_items ได้เฉพาะชิ้นที่ assigned_teacher_id = ตัวเอง
--       → ครูคนอื่นประเมินแล้ว status ไม่เปลี่ยน (ค้าง "รอตรวจ")
-- ใหม่: นักเรียนเจ้าของ หรือ ครู/แอดมินทุกคน
DROP POLICY IF EXISTS "evidence_update" ON evidence_items;
CREATE POLICY "evidence_update" ON evidence_items FOR UPDATE
  USING (student_id = auth.uid() OR is_staff())
  WITH CHECK (student_id = auth.uid() OR is_staff());

-- อ่านได้: เจ้าของ / ครู+แอดมินทุกคน / ผู้ปกครองที่ผูกไว้ (policy แยกเดิมยังอยู่)
DROP POLICY IF EXISTS "evidence_select" ON evidence_items;
CREATE POLICY "evidence_select" ON evidence_items FOR SELECT
  USING (student_id = auth.uid() OR is_staff());
