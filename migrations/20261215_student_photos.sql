-- ============================================================
--  รูปนักเรียน (2026-12-15)
--  - ที่เก็บไฟล์แบบส่วนตัว: storage bucket "student-photos"
--    path: <student_uuid>/thumb.jpg (96×96) และ <student_uuid>/full.jpg (300×400)
--  - ดูได้: ตัวนักเรียนเอง / อาจารย์+แอดมิน / ผู้ปกครองของนักเรียนคนนั้น (can_view_student)
--  - อัปโหลด/ลบ: แอดมินเท่านั้น
--  รันใน SQL Editor ของ Supabase project: kmkbzdpwcsqwghkxxpst
--  ⚠️ ห้ามรันบน Supabase ของ HSresearch
--  รันซ้ำได้ (idempotent)
-- ============================================================

-- 1) bucket ส่วนตัว จำกัดขนาด 1 MB/ไฟล์ และรับเฉพาะรูป
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('student-photos', 'student-photos', FALSE, 1048576, ARRAY['image/jpeg','image/webp','image/png'])
ON CONFLICT (id) DO UPDATE
  SET public = FALSE, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2) เวลาที่อัปเดตรูปล่าสุด (ใช้รู้ว่ามีรูป + เปลี่ยนลิงก์เมื่อรูปเปลี่ยน)
ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_updated_at TIMESTAMPTZ;

-- 3) แปลงโฟลเดอร์แรกของ path เป็น uuid อย่างปลอดภัย (ไม่ใช่ uuid → NULL)
CREATE OR REPLACE FUNCTION public.photo_owner(p_name TEXT)
RETURNS UUID
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE WHEN split_part(p_name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
              THEN split_part(p_name, '/', 1)::uuid END
$$;

-- 4) สิทธิ์บน storage.objects
DROP POLICY IF EXISTS "student_photos_select" ON storage.objects;
CREATE POLICY "student_photos_select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'student-photos'
         AND public.photo_owner(name) IS NOT NULL
         AND public.can_view_student(public.photo_owner(name)));

DROP POLICY IF EXISTS "student_photos_admin_insert" ON storage.objects;
CREATE POLICY "student_photos_admin_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'student-photos' AND public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "student_photos_admin_update" ON storage.objects;
CREATE POLICY "student_photos_admin_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'student-photos' AND public.current_user_role() = 'admin')
  WITH CHECK (bucket_id = 'student-photos' AND public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "student_photos_admin_delete" ON storage.objects;
CREATE POLICY "student_photos_admin_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'student-photos' AND public.current_user_role() = 'admin');

-- ให้ API เห็นคอลัมน์/ฟังก์ชันใหม่ทันที
NOTIFY pgrst, 'reload schema';
