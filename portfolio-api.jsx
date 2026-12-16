/* portfolio-api.jsx — data layer over the standalone portfolio Supabase.
   คืน null ถ้า Supabase ยังไม่พร้อม (กัน crash) */

const _pf = () => window.pfdb;

const PfUsers = {
  async list() {
    if (!_pf()) return null;
    const { data, error } = await _pf().from('users').select('*').order('created_at');
    if (error) throw error;
    return data;
  },
  async updateRole(id, role) {
    if (!_pf()) return null;
    const { error } = await _pf().from('users').update({ role }).eq('id', id);
    if (error) throw error;
  },
  // แก้ไขข้อมูลผู้ใช้ (name, student_code, grade ฯลฯ)
  async update(id, fields) {
    if (!_pf()) return null;
    const { error } = await _pf().from('users').update(fields).eq('id', id);
    if (error) throw error;
  },
  // ลบผู้ใช้แบบสมบูรณ์ (ทั้ง auth.users + public.users)
  // ผ่าน Edge Function `delete-user` ที่ใช้ service_role (ฝั่ง client ทำตรง ๆ ไม่ได้)
  async remove(id) {
    if (!_pf()) return null;
    const { data, error } = await _pf().functions.invoke('delete-user', {
      body: { user_id: id },
    });
    if (error) {
      // FunctionsHttpError → ดึง error message จาก response
      let msg = error.message || String(error);
      try {
        const ctx = await error.context?.json?.();
        if (ctx?.error) msg = ctx.error;
      } catch (_) {}
      if (msg.includes("Failed to send") || msg.includes("not found") || msg.includes("404")) {
        throw new Error("ยังไม่ได้ deploy Edge Function 'delete-user' (ดูคู่มือใน supabase/functions/delete-user/index.ts)");
      }
      throw new Error(msg);
    }
    return data;
  },
  // สร้างผู้ใช้ใหม่ — ใช้ client ชั่วคราว เพื่อไม่ให้ session ของแอดมินถูกแทนที่
  // role = 'parent' → parentOf = รหัสนักเรียน (คั่นด้วย , ได้หลายคน) ระบบผูกให้อัตโนมัติ (trigger)
  // แอดมิน: เวลาเข้าระบบล่าสุดของทุกคน → { userId: { last, created } }
  async lastSignIns() {
    if (!_pf()) return {};
    const { data, error } = await _pf().rpc('admin_last_sign_ins');
    if (error) throw error;
    const m = {};
    (data || []).forEach(r => { m[r.id] = { last: r.last_sign_in_at, created: r.created_at }; });
    return m;
  },
  async createUser({ email, password, name, role, studentCode, grade, parentOf, relation, mustChangePassword = true }) {
    if (!window.PF_SUPABASE_READY) return null;
    const tmp = supabase.createClient(window.PF_SUPABASE_URL, window.PF_SUPABASE_ANON, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await tmp.auth.signUp({
      email, password,
      options: { data: {
        name, role, student_code: studentCode || null, grade: grade || null,
        parent_of: role === 'parent' ? (parentOf || null) : null,
        relation: role === 'parent' ? (relation || null) : null,
        must_change_password: !!mustChangePassword,   // บัญชีที่แอดมินสร้าง = รหัสชั่วคราว
      } },
    });
    if (error) throw error;
    return data;
  },
};

const PfAssignments = {
  async list() {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('assignments')
      .select('*, teacher:teacher_id(id,name,email)')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },
  async listWithSubmissions() {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('assignments')
      .select('*, teacher:teacher_id(id,name,email), evidence_items(id,student_id,status,created_at,student:student_id(name,student_code,grade))')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },
  async save({ id, teacherId, title, description, dueDate, targetGrade, core, spec, status }) {
    if (!_pf()) return null;
    const row = {
      title, description: description || null,
      due_date: dueDate || null,
      target_grade: targetGrade || null,
      core_competencies: core || [],
      spec_competencies: spec || [],
      status: status || 'open',
    };
    if (id) {
      const { error } = await _pf().from('assignments').update(row).eq('id', id);
      if (error) throw error;
    } else {
      row.teacher_id = teacherId;
      const { data, error } = await _pf().from('assignments').insert(row).select().single();
      if (error) throw error;
      return data;
    }
  },
  async remove(id) {
    if (!_pf()) return null;
    const { error } = await _pf().from('assignments').delete().eq('id', id);
    if (error) throw error;
  },
  async setStatus(id, status) {
    if (!_pf()) return null;
    const { error } = await _pf().from('assignments').update({ status }).eq('id', id);
    if (error) throw error;
  },
};

const PfEvidence = {
  async listMine(studentId) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('evidence_items')
      .select('*, evidence_drive_links(*), evaluations(*)')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },
  async listForReview() {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('evidence_items')
      .select('*, evidence_drive_links(*), evaluations(*), student:student_id(id,name,nick,student_code,grade,photo_updated_at)')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },
  async create({ studentId, title, kind, date, core, spec, subs, reflection, driveLinks, assignedTeacherId, assignmentId }) {
    if (!_pf()) return null;
    const { data: ev, error } = await _pf()
      .from('evidence_items')
      .insert({
        student_id: studentId, title, kind, date,
        assigned_teacher_id: assignedTeacherId || null,
        assignment_id: assignmentId || null,
        core_competencies: core || [], spec_competencies: spec || [],
        ...(subs && subs.length ? { sub_competencies: subs } : {}),
        reflection, status: 'pending',
      })
      .select().single();
    if (error) throw error;
    const links = (driveLinks || []).filter(Boolean);
    if (links.length) {
      const { error: e2 } = await _pf().from('evidence_drive_links')
        .insert(links.map(url => ({ evidence_id: ev.id, url })));
      if (e2) throw e2;
    }
    return ev;
  },
  async setStatus(id, status) {
    if (!_pf()) return null;
    const { error } = await _pf().from('evidence_items').update({ status }).eq('id', id);
    if (error) throw error;
  },
  // ลบหลักฐานของตัวเอง (CASCADE จะลบ drive_links + evaluations ตาม)
  async remove(id) {
    if (!_pf()) return null;
    const { error } = await _pf().from('evidence_items').delete().eq('id', id);
    if (error) throw error;
  },
};

const PfEvaluations = {
  async save({ evidenceId, studentId, evaluatorId, score, status, comment, subLevels }) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('evaluations')
      .insert({
        evidence_id: evidenceId, student_id: studentId, evaluator_id: evaluatorId,
        score, status, comment, sub_levels: subLevels || {},
      })
      .select().single();
    if (error) throw error;
    const evStatus = status === 'approve' ? 'approved' : status === 'reject' ? 'revise' : 'revise';
    await _pf().from('evidence_items').update({ status: evStatus }).eq('id', evidenceId);
    return data;
  },
};

const PfSelfAssessments = {
  async listMine(studentId) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('self_assessments')
      .select('*')
      .eq('student_id', studentId)
      .order('term', { ascending: false });
    if (error) throw error;
    return data;
  },
  async get(studentId, term) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('self_assessments')
      .select('*')
      .eq('student_id', studentId).eq('term', term)
      .maybeSingle();
    if (error) throw error;
    return data;
  },
  async save({ studentId, term, levels, note, reasons, evidenceRefs, goals }) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('self_assessments')
      .upsert({
        student_id: studentId, term, levels: levels || {}, note: note || null,
        reasons: reasons || {}, evidence_refs: evidenceRefs || {}, goals: goals || null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'student_id,term' })
      .select().single();
    if (error) throw error;
    return data;
  },
};

const PfTermEvaluations = {
  async get(studentId, term) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('term_evaluations')
      .select('*, term_evaluation_evidence(*, evidence:evidence_id(id,title,kind,date)), evaluator:evaluator_id(id,name)')
      .eq('student_id', studentId).eq('term', term)
      .maybeSingle();
    if (error) throw error;
    return data;
  },
  async listByStudent(studentId) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('term_evaluations')
      .select('*, term_evaluation_evidence(*, evidence:evidence_id(id,title,kind,date)), evaluator:evaluator_id(id,name)')
      .eq('student_id', studentId)
      .order('term', { ascending: false });
    if (error) throw error;
    return data;
  },
  // ผลประเมินรายเทอมของนักเรียนทุกคนในเทอมนี้ (ใช้แสดงป้าย "ประเมินแล้ว" ในรายชื่อนักเรียน)
  async listByTerm(term) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('term_evaluations')
      .select('id, student_id, evaluator_id, updated_at, evaluator:evaluator_id(id,name)')
      .eq('term', term);
    if (error) throw error;
    return data || [];
  },
  // ล็อก: นักเรียน 1 คน/เทอม มีผลประเมินจากอาจารย์ได้ 1 ชุด
  //  - ไม่มี id → สร้างใหม่ (ถ้ามีคนประเมินไปแล้ว → error LOCKED, ไม่เขียนทับ)
  //  - มี id   → แก้ไขชุดเดิม (RLS ยอมเฉพาะเจ้าของ/แอดมิน, ไม่เปลี่ยน evaluator_id)
  async save({ id, studentId, evaluatorId, term, levels, comment }) {
    if (!_pf()) return null;
    const fields = { levels: levels || {}, comment: comment || null, updated_at: new Date().toISOString() };
    const q = id
      ? _pf().from('term_evaluations').update(fields).eq('id', id).select()
      : _pf().from('term_evaluations').insert({ ...fields, student_id: studentId, evaluator_id: evaluatorId, term }).select();
    const { data, error } = await q;
    if (error) {
      if (String(error.code) === '23505') {
        const e = new Error("มีอาจารย์ประเมินนักเรียนคนนี้ในภาคเรียนนี้ไปแล้ว — ผลประเมินถูกล็อก");
        e.code = 'LOCKED'; throw e;
      }
      throw error;
    }
    if (!data || !data.length) {
      const e = new Error("ไม่มีสิทธิ์แก้ไข — ผลประเมินนี้เป็นของอาจารย์ท่านอื่น");
      e.code = 'LOCKED'; throw e;
    }
    return data[0];
  },
  // แอดมินปลดล็อก = ลบผลประเมินชุดนี้ (หลักฐานที่แนบจะถูกถอดตาม — CASCADE)
  async remove(id) {
    if (!_pf()) return null;
    const { data, error } = await _pf().from('term_evaluations').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data || !data.length) throw new Error("ปลดล็อกไม่สำเร็จ — ไม่มีสิทธิ์");
  },
  async attachEvidence(termEvaluationId, evidenceId, competencyKey) {
    if (!_pf()) return null;
    const { error } = await _pf()
      .from('term_evaluation_evidence')
      .insert({ term_evaluation_id: termEvaluationId, evidence_id: evidenceId, competency_key: competencyKey || null });
    if (error) throw error;
  },
  async detachEvidence(id) {
    if (!_pf()) return null;
    const { error } = await _pf().from('term_evaluation_evidence').delete().eq('id', id);
    if (error) throw error;
  },
};

// ผู้ปกครอง ↔ นักเรียน (ตาราง parent_students)
const PfParents = {
  // ลูกของผู้ปกครองคนนี้ → [{ id, relation, student:{id,name,student_code,grade,nick} }]
  async myChildren(parentId) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('parent_students')
      .select('id, relation, student:student_id(id,name,nick,student_code,grade,email,advisor_name,photo_updated_at)')
      .eq('parent_id', parentId)
      .order('created_at');
    if (error) throw error;
    return (data || []).filter(r => r.student);
  },
  // ลิงก์ทั้งหมด (แอดมิน) — ใช้แสดงในหน้าจัดการผู้ใช้
  async listAll() {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('parent_students')
      .select('id, parent_id, student_id, relation, student:student_id(id,name,student_code,grade)');
    if (error) throw error;
    return data || [];
  },
  async link(parentId, studentId, relation) {
    if (!_pf()) return null;
    const { error } = await _pf()
      .from('parent_students')
      .upsert({ parent_id: parentId, student_id: studentId, relation: relation || null },
              { onConflict: 'parent_id,student_id' });
    if (error) throw error;
  },
  async unlink(id) {
    if (!_pf()) return null;
    const { error } = await _pf().from('parent_students').delete().eq('id', id);
    if (error) throw error;
  },
};

// ผู้ปกครองประเมินสมรรถนะของบุตรหลาน (ตาราง parent_assessments)
const PfParentAssessments = {
  async get(parentId, studentId, term) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('parent_assessments')
      .select('*')
      .eq('parent_id', parentId).eq('student_id', studentId).eq('term', term)
      .maybeSingle();
    if (error) throw error;
    return data;
  },
  // ทุกแถวของนักเรียนคนนี้ (จากผู้ปกครองทุกคน) พร้อมชื่อผู้ประเมิน
  async listByStudent(studentId) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('parent_assessments')
      .select('*, parent:parent_id(id,name)')
      .eq('student_id', studentId)
      .order('term', { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async save({ parentId, studentId, term, levels, note }) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('parent_assessments')
      .upsert({
        parent_id: parentId, student_id: studentId, term,
        levels: levels || {}, note: note || null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'parent_id,student_id,term' })
      .select().single();
    if (error) throw error;
    return data;
  },
};

const PfInternship = {
  async sites() {
    if (!_pf()) return null;
    const { data, error } = await _pf().from('internship_sites').select('*').order('id');
    if (error) throw error;
    return data;
  },
  async periods() {
    if (!_pf()) return null;
    const { data, error } = await _pf().from('internship_periods').select('*').order('id');
    if (error) throw error;
    return data;
  },
  async applications() {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('internship_applications').select('*').order('applied_at', { ascending: false });
    if (error) throw error;
    return data;
  },
  async apply({ studentId, studentName, siteId, periodId }) {
    if (!_pf()) return null;
    const { data, error } = await _pf()
      .from('internship_applications')
      .insert({ student_id: studentId, student_name: studentName,
                site_id: siteId, period_id: periodId, status: 'pending' })
      .select().single();
    if (error) throw error;
    return data;
  },
  async setStatus(id, status) {
    if (!_pf()) return null;
    const { error } = await _pf()
      .from('internship_applications').update({ status }).eq('id', id);
    if (error) throw error;
  },
  async saveSite(site) {
    if (!_pf()) return null;
    const { error } = await _pf().from('internship_sites').upsert(site);
    if (error) throw error;
  },
  async deleteSite(id) {
    if (!_pf()) return null;
    const { error } = await _pf().from('internship_sites').delete().eq('id', id);
    if (error) throw error;
  },
  async savePeriod(period) {
    if (!_pf()) return null;
    const { error } = await _pf().from('internship_periods').upsert(period);
    if (error) throw error;
  },
  // นักเรียนยกเลิกคำขอที่ยังรออนุมัติ (RLS: เฉพาะของตัวเอง + status pending)
  async cancel(id) {
    if (!_pf()) return null;
    const { data, error } = await _pf().from('internship_applications').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data || !data.length) throw new Error("ยกเลิกไม่ได้ — คำขออาจได้รับการพิจารณาไปแล้ว");
  },
  // นักเรียนส่งบันทึกสะท้อนคิดหลังฝึก
  async submitReflection(id, text) {
    if (!_pf()) return null;
    const { error } = await _pf().rpc('submit_internship_reflection', { p_app: id, p_text: text });
    if (error) throw error;
  },
  // อาจารย์ประเมินผลการฝึกงาน (คะแนน 1–5 + ความเห็น)
  async evaluate(id, { score, comment, evaluatorId }) {
    if (!_pf()) return null;
    const { error } = await _pf().from('internship_applications').update({
      evaluated: true, score: Number(score), eval_comment: comment || null,
      evaluated_by: evaluatorId || null, evaluated_at: new Date().toISOString(),
    }).eq('id', id);
    if (error) throw error;
  },
};

// ---------- ผู้ปกครองประเมินผ่านลิงก์กลาง (ไม่ต้องล็อกอิน) ----------
const PfParentLink = {
  async open(studentCode, parentCode) {
    const { data, error } = await _pf().rpc('parent_link_open', { p_student_code: studentCode, p_parent_code: parentCode });
    if (error) throw error;
    return data;
  },
  async save({ studentCode, parentCode, relation, name, levels, note }) {
    const { data, error } = await _pf().rpc('parent_link_save', {
      p_student_code: studentCode, p_parent_code: parentCode, p_relation: relation,
      p_name: name || '', p_levels: levels || {}, p_note: note || '',
    });
    if (error) throw error;
    return data;
  },
  // แอดมิน: ออกรหัสที่ยังขาด แล้วดึงรายการทั้งหมด
  async adminExport() {
    const gen = await _pf().rpc('admin_generate_parent_codes');
    if (gen.error) throw gen.error;
    const { data, error } = await _pf().from('parent_codes').select('code, student:student_id(name, student_code, grade, email)');
    if (error) throw error;
    return { created: gen.data || 0, rows: data || [] };
  },
};

// ---------- รูปนักเรียน (Storage bucket ส่วนตัว "student-photos") ----------
const PF_PHOTO_BUCKET = 'student-photos';
// ย่อ/ครอปรูปในเบราว์เซอร์ → JPEG (รูปติดบัตร 2:3, ใบหน้าอยู่ราว 1/3 บน)
async function _pfCropToBlob(img, kind) {
  const w = img.width, h = img.height;
  let sx, sy, sw, sh, ow, oh;
  if (kind === 'thumb') {                 // สี่เหลี่ยมจัตุรัส เน้นใบหน้า
    sw = sh = Math.min(w, h) * 0.75;
    sx = (w - sw) / 2;
    sy = Math.max(0, Math.min(h - sh, h * 0.32 - sh / 2));
    ow = oh = 96;
  } else {                                // 3:4 แบบรูปติดบัตร
    sw = w; sh = Math.min(h, w * 4 / 3);
    if (sh === h) { sw = h * 3 / 4; }
    sx = (w - sw) / 2; sy = (h - sh) * 0.3;
    ow = 300; oh = 400;
  }
  const c = document.createElement('canvas');
  c.width = ow; c.height = oh;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, ow, oh);
  return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('แปลงรูปไม่สำเร็จ')), 'image/jpeg', kind === 'thumb' ? 0.8 : 0.82));
}
const _pfPhotoCache = (() => {               // signed URL ที่ใช้ซ้ำได้ → เบราว์เซอร์แคชรูปได้ ไม่โหลดซ้ำ
  let m = {};
  try { m = JSON.parse(localStorage.getItem('pf.photoUrls') || '{}'); } catch (e) {}
  const now = Date.now();
  Object.keys(m).forEach(k => { if (!m[k] || m[k].exp < now + 3600e3) delete m[k]; });
  return m;
})();
function _pfPhotoSave() { try { localStorage.setItem('pf.photoUrls', JSON.stringify(_pfPhotoCache)); } catch (e) {} }
let _pfPhotoQueue = null;                    // รวมคำขอหลายรูปเป็นการเรียกครั้งเดียว
const PfPhotos = {
  key(userId, kind, ver) { return `${userId}/${kind}.jpg@${ver || ''}`; },
  cached(userId, kind, ver) { const c = _pfPhotoCache[this.key(userId, kind, ver)]; return c ? c.url : null; },
  // ขอ URL (รวมคำขอใน 30ms เป็น createSignedUrls ครั้งเดียว)
  url(userId, kind, ver) {
    const hit = this.cached(userId, kind, ver);
    if (hit) return Promise.resolve(hit);
    if (!_pf()) return Promise.resolve(null);
    if (!_pfPhotoQueue) {
      _pfPhotoQueue = { items: [], timer: setTimeout(async () => {
        const q = _pfPhotoQueue; _pfPhotoQueue = null;
        const paths = [...new Set(q.items.map(i => i.path))];
        let map = {};
        try {
          const { data } = await _pf().storage.from(PF_PHOTO_BUCKET).createSignedUrls(paths, 7 * 86400);
          (data || []).forEach(d => { if (d.signedUrl) map[d.path] = d.signedUrl; });
        } catch (e) { /* ไม่มีสิทธิ์/ยังไม่รัน migration */ }
        const exp = Date.now() + 7 * 86400e3;
        q.items.forEach(i => {
          const u = map[i.path] || null;
          if (u) _pfPhotoCache[i.cacheKey] = { url: u, exp };
          i.resolve(u);
        });
        _pfPhotoSave();
      }, 30) };
    }
    return new Promise(resolve => _pfPhotoQueue.items.push({
      path: `${userId}/${kind}.jpg`, cacheKey: this.key(userId, kind, ver), resolve,
    }));
  },
  // แอดมิน: อัปโหลดรูปจากไฟล์ (ย่อเป็น 2 ขนาด) แล้วบันทึกเวลาอัปเดต
  async upload(userId, file) {
    if (!_pf()) throw new Error('ระบบออฟไลน์');
    const img = await createImageBitmap(file);
    const [thumb, full] = await Promise.all([_pfCropToBlob(img, 'thumb'), _pfCropToBlob(img, 'full')]);
    if (img.close) img.close();
    const st = _pf().storage.from(PF_PHOTO_BUCKET);
    for (const [kind, blob] of [['thumb', thumb], ['full', full]]) {
      const { error } = await st.upload(`${userId}/${kind}.jpg`, blob, {
        upsert: true, contentType: 'image/jpeg', cacheControl: '604800',
      });
      if (error) throw error;
    }
    const ts = new Date().toISOString();
    const { error } = await _pf().from('users').update({ photo_updated_at: ts }).eq('id', userId);
    if (error) throw error;
    await this._saveThumbCopy(userId, thumb);
    return { ts, bytes: thumb.size + full.size };
  },
  // สำเนารูปเล็กในฐานข้อมูล (ใช้ในหน้าประเมินของผู้ปกครองแบบไม่ล็อกอิน)
  async _saveThumbCopy(userId, blob) {
    try {
      const jpg = new Blob([blob], { type: 'image/jpeg' });   // ไฟล์ที่ดาวน์โหลดจาก storage อาจไม่มีชนิดไฟล์
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(jpg); });
      const { error } = await _pf().from('student_photo_thumbs').upsert({ student_id: userId, data, updated_at: new Date().toISOString() });
      if (error) { console.warn('thumb copy failed', userId, error.message); this._lastErr = 'บันทึก: ' + error.message; return false; }
      return true;
    } catch (e) { console.warn('thumb copy failed', userId, e); this._lastErr = 'แปลงรูป: ' + (e.message || e); return false; }
  },
  // แอดมิน: เติมสำเนารูปเล็กให้คนที่อัปโหลดรูปไว้ก่อนหน้า → คืนจำนวนที่เติม
  async syncThumbCopies(userIds) {
    const res = { total: userIds.length, existing: 0, added: 0, failed: 0, error: null };
    if (!_pf() || !userIds.length) return res;
    const { data, error } = await _pf().from('student_photo_thumbs').select('student_id');
    if (error) { res.error = 'อ่านตาราง: ' + error.message; return res; }
    const have = new Set((data || []).map(r => r.student_id));
    res.existing = userIds.filter(id => have.has(id)).length;
    this._lastErr = null;
    for (const id of userIds.filter(id => !have.has(id))) {
      const dl = await _pf().storage.from(PF_PHOTO_BUCKET).download(`${id}/thumb.jpg`);
      if (dl.error || !dl.data) {
        res.failed++; res.error = res.error || ('ดาวน์โหลด: ' + ((dl.error && (dl.error.message || dl.error.statusCode)) || 'ไม่มีไฟล์'));
        continue;
      }
      if (await this._saveThumbCopy(id, dl.data)) res.added++;
      else { res.failed++; res.error = res.error || this._lastErr; }
    }
    return res;
  },
  async remove(userId) {
    if (!_pf()) return;
    await _pf().storage.from(PF_PHOTO_BUCKET).remove([`${userId}/thumb.jpg`, `${userId}/full.jpg`]);
    try { await _pf().from('student_photo_thumbs').delete().eq('student_id', userId); } catch (e) {}
    const { error } = await _pf().from('users').update({ photo_updated_at: null }).eq('id', userId);
    if (error) throw error;
  },
};

// ตั้งค่าระบบ (ตาราง app_settings: key → value jsonb)
const PF_SETTINGS_DEFAULT = {
  school_name: "โรงเรียนสาธิตมหาวิทยาลัยศรีนครินทรวิโรฒ ปทุมวัน",
  current_term: null,
  primary_color: "#2f6bff",
};
window.PF_SETTINGS = { ...PF_SETTINGS_DEFAULT };
const PfSettings = {
  async load() {
    if (!_pf()) return null;
    const { data, error } = await _pf().from('app_settings').select('key, value');
    if (error) throw error;
    const out = { ...PF_SETTINGS_DEFAULT };
    (data || []).forEach(r => { if (r.value !== null && r.value !== undefined) out[r.key] = r.value; });
    return out;
  },
  async save(values) {
    if (!_pf()) return null;
    const rows = Object.entries(values).map(([key, value]) => ({
      key, value: value === "" ? null : value, updated_at: new Date().toISOString(),
    }));
    const { error } = await _pf().from('app_settings').upsert(rows, { onConflict: 'key' });
    if (error) throw error;
  },
};
// ใช้ค่าตั้งค่ากับทั้งระบบ (ภาคเรียนปัจจุบัน / สีหลัก / ชื่อสถานศึกษา)
function applySettingsToPage(s) {
  window.PF_SETTINGS = { ...PF_SETTINGS_DEFAULT, ...(s || {}) };
  const c = window.PF_SETTINGS.primary_color;
  if (c && /^#[0-9a-f]{6}$/i.test(c)) document.documentElement.style.setProperty("--primary", c);
}
async function applyAppSettings() {
  try { applySettingsToPage(await PfSettings.load()); }
  catch (e) { /* ยังไม่ได้รัน migration → ใช้ค่าเริ่มต้น */ }
}

// สถิติสำหรับแดชบอร์ด (คำนวณจากข้อมูลจริง)
const PfStats = {
  // หลักฐาน + ผลตรวจทั้งหมดที่ผู้ใช้ปัจจุบันเห็นได้ (ครู/แอดมิน = ทุกคน)
  async evidenceAll() {
    if (!_pf()) return [];
    const { data, error } = await _pf().from('evidence_items')
      .select('id, student_id, status, created_at, title, core_competencies, spec_competencies, evaluations(score, evaluator_id, created_at), student:student_id(id,name,grade)')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
  summarize(rows) {
    const scores = [];
    let approved = 0, pending = 0, revise = 0;
    (rows || []).forEach(r => {
      if (r.status === 'approved') approved++;
      else if (r.status === 'revise') revise++;
      else pending++;
      (r.evaluations || []).forEach(e => { if (e.score != null) scores.push(Number(e.score)); });
    });
    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    return { total: (rows || []).length, approved, pending, revise, avgScore: avg, scoreCount: scores.length };
  },
};

// รายวิชาที่นักเรียนกรอกได้ (จัดกลุ่มตามกลุ่มสาระ)
const GRADE_SUBJECTS = [
  { key: "biology",       label: "ชีววิทยา",              short: "ชีววิทยา",     group: "วิทยาศาสตร์" },
  { key: "chemistry",     label: "เคมี",                   short: "เคมี",         group: "วิทยาศาสตร์" },
  { key: "physics_astro", label: "ฟิสิกส์และดาราศาสตร์",     short: "ฟิสิกส์/ดารา", group: "วิทยาศาสตร์" },
  { key: "math_basic",    label: "คณิตศาสตร์พื้นฐาน",        short: "คณิต พื้นฐาน", group: "คณิตศาสตร์" },
  { key: "math_extra",    label: "คณิตศาสตร์เพิ่มเติม",       short: "คณิต เพิ่มเติม", group: "คณิตศาสตร์" },
  { key: "english_basic", label: "ภาษาอังกฤษพื้นฐาน",       short: "อังกฤษ พื้นฐาน", group: "ภาษาต่างประเทศ" },
  { key: "english_extra", label: "ภาษาอังกฤษเพิ่มเติม",      short: "อังกฤษ เพิ่มเติม", group: "ภาษาต่างประเทศ" },
];
window.GRADE_SUBJECTS = GRADE_SUBJECTS;

// กลุ่มสาระ → รายวิชาในกลุ่ม (สำหรับ render UI แบบ group)
const GRADE_SUBJECT_GROUPS = [
  { name: "วิทยาศาสตร์",       keys: ["biology","chemistry","physics_astro"] },
  { name: "คณิตศาสตร์",        keys: ["math_basic","math_extra"] },
  { name: "ภาษาต่างประเทศ",     keys: ["english_basic","english_extra"] },
];
window.GRADE_SUBJECT_GROUPS = GRADE_SUBJECT_GROUPS;

const PfGrades = {
  async listByStudent(studentId) {
    if (!_pf()) return [];
    const { data, error } = await _pf().from('student_grades').select('*')
      .eq('student_id', studentId).order('semester');
    if (error) throw error;
    return data || [];
  },
  async save(studentId, semester, subject, grade) {
    if (!_pf()) return null;
    const { error } = await _pf().from('student_grades').upsert({
      student_id: studentId, semester, subject, grade,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'student_id,semester,subject' });
    if (error) throw error;
  },
  async removeSemester(studentId, semester) {
    if (!_pf()) return null;
    const { error } = await _pf().from('student_grades').delete()
      .eq('student_id', studentId).eq('semester', semester);
    if (error) throw error;
  },
  // คืน { semester → {gpa, math, biology, ...} } จาก rows ใน DB
  groupBySemester(rows) {
    const m = {};
    (rows || []).forEach(r => {
      if (!m[r.semester]) m[r.semester] = {};
      m[r.semester][r.subject] = Number(r.grade);
    });
    return m;
  },
  // คืน { subject → ค่าเฉลี่ย }
  averagesBySubject(rows) {
    const buckets = {};
    (rows || []).forEach(r => {
      if (r.grade == null) return;
      (buckets[r.subject] = buckets[r.subject] || []).push(Number(r.grade));
    });
    const avg = {};
    Object.entries(buckets).forEach(([sub, arr]) => {
      avg[sub] = arr.length ? arr.reduce((a,b)=>a+b,0) / arr.length : null;
    });
    return avg;
  },
};

// ประเภทกิจกรรม + สี/ป้ายแสดง
const ACTIVITY_CATEGORIES = [
  { key: "research",     label: "งานวิจัย",       color: "green",  dot: "dot-green"  },
  { key: "presentation", label: "การนำเสนอ",     color: "blue",   dot: "dot-blue"   },
  { key: "camp",         label: "ค่าย/สหกิจ",     color: "pink",   dot: "dot-pink"   },
  { key: "workshop",     label: "อบรม/Workshop", color: "purple", dot: "dot-purple" },
  { key: "other",        label: "อื่นๆ",          color: "gray",   dot: "dot-gray"   },
];
window.ACTIVITY_CATEGORIES = ACTIVITY_CATEGORIES;

const PfActivities = {
  async list() {
    if (!_pf()) return [];
    const { data, error } = await _pf()
      .from('activities')
      .select('*, activity_registrations(student_id)')
      .order('date', { ascending: true });
    if (error) throw error;
    return data || [];
  },
  async save({ id, title, description, category, date, timeStart, timeEnd, location, cap, status }) {
    if (!_pf()) return null;
    const row = {
      title, description: description || null,
      category: category || 'other',
      date, time_start: timeStart || null, time_end: timeEnd || null,
      location: location || null,
      cap: cap != null && cap !== "" ? +cap : null,
      status: status || 'open',
      updated_at: new Date().toISOString(),
    };
    if (id) {
      const { error } = await _pf().from('activities').update(row).eq('id', id);
      if (error) throw error;
    } else {
      row.created_by = window.pfCurrentUser ? window.pfCurrentUser.id : null;
      const { error } = await _pf().from('activities').insert(row);
      if (error) throw error;
    }
  },
  async remove(id) {
    if (!_pf()) return null;
    const { error } = await _pf().from('activities').delete().eq('id', id);
    if (error) throw error;
  },
  async register(activityId, studentId) {
    if (!_pf()) return null;
    const { error } = await _pf().from('activity_registrations').insert({
      activity_id: activityId, student_id: studentId,
    });
    if (error) throw error;
  },
  async unregister(activityId, studentId) {
    if (!_pf()) return null;
    const { error } = await _pf().from('activity_registrations').delete()
      .eq('activity_id', activityId).eq('student_id', studentId);
    if (error) throw error;
  },
  // จำนวนผู้ลงทะเบียนจริง — embed array จาก list()
  countRegistered(act) {
    return (act.activity_registrations || []).length;
  },
  isRegistered(act, studentId) {
    return (act.activity_registrations || []).some(r => r.student_id === studentId);
  },
};
window.PfActivities = PfActivities;

// ประเภทข้อสอบภาษาอังกฤษที่รองรับ
// ค่าเริ่มต้น (ใช้เมื่อยังไม่ได้รัน migration ตาราง english_exam_types)
// หลังล็อกอิน applyEnglishExamTypes() จะแทนที่ด้วยค่าที่แอดมินตั้งไว้ (แก้ array เดิมในที่)
const ENGLISH_EXAM_TYPES = [
  { key: "ielts",  label: "IELTS",  max: 9,   step: 0.5,  hint: "0–9",         student_editable: true, active: true },
  { key: "toefl",  label: "TOEFL",  max: 120, step: 1,    hint: "0–120 (iBT)", student_editable: true, active: true },
  { key: "cutep",  label: "CUTEP",  max: 120, step: 1,    hint: "0–120",       student_editable: true, active: true },
];
window.ENGLISH_EXAM_TYPES = ENGLISH_EXAM_TYPES;
window.ENGLISH_TYPES_FROM_DB = false;

const PfEnglishExamTypes = {
  async list() {
    if (!_pf()) return null;
    const { data, error } = await _pf().from('english_exam_types').select('*')
      .order('sort').order('label');
    if (error) throw error;
    return data || [];
  },
  async save(t) {
    if (!_pf()) return null;
    const row = {
      key: t.key, label: t.label,
      max: +t.max, step: +t.step, hint: t.hint || null,
      student_editable: !!t.student_editable, active: !!t.active,
      sort: t.sort != null ? +t.sort : 0,
    };
    const { error } = await _pf().from('english_exam_types').upsert(row, { onConflict: 'key' });
    if (error) throw error;
  },
  async remove(key) {
    if (!_pf()) return null;
    const { error } = await _pf().from('english_exam_types').delete().eq('key', key);
    if (error) {
      if (String(error.code) === '23503') throw new Error("มีนักเรียนบันทึกคะแนนประเภทนี้แล้ว — ลบไม่ได้ ให้ปิดใช้งานแทน");
      throw error;
    }
  },
};

// โหลดประเภทข้อสอบจาก DB แล้วแทนที่ ENGLISH_EXAM_TYPES ในที่ (ทุกหน้าที่อ้างอิง array นี้จะเห็นค่าใหม่)
async function applyEnglishExamTypes() {
  try {
    const rows = await PfEnglishExamTypes.list();
    if (!rows) return;
    ENGLISH_EXAM_TYPES.splice(0, ENGLISH_EXAM_TYPES.length, ...rows.map(r => ({
      key: r.key, label: r.label, max: Number(r.max), step: Number(r.step),
      hint: r.hint || "", student_editable: r.student_editable, active: r.active, sort: r.sort,
    })));
    window.ENGLISH_TYPES_FROM_DB = true;
  } catch (e) { /* ยังไม่ได้รัน migration → ใช้ค่าเริ่มต้น */ }
}

const PfEnglishExams = {
  async listByStudent(studentId) {
    if (!_pf()) return [];
    const { data, error } = await _pf().from('student_english_exams').select('*')
      .eq('student_id', studentId).order('exam_date', { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async save({ id, studentId, examType, score, examDate, notes }) {
    if (!_pf()) return null;
    const row = {
      student_id: studentId, exam_type: examType,
      score: score != null && score !== "" ? +score : null,
      exam_date: examDate || null, notes: notes || null,
      updated_at: new Date().toISOString(),
    };
    if (id) {
      const { error } = await _pf().from('student_english_exams').update(row).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await _pf().from('student_english_exams').insert(row);
      if (error) throw error;
    }
  },
  async remove(id) {
    if (!_pf()) return null;
    const { error } = await _pf().from('student_english_exams').delete().eq('id', id);
    if (error) throw error;
  },
};

const PfRubrics = {
  async list() {
    if (!_pf()) return [];
    const { data, error } = await _pf().from('rubric_overrides').select('*');
    if (error) throw error;
    return data || [];
  },
  async save(key, data) {
    if (!_pf()) return null;
    const { error } = await _pf().from('rubric_overrides').upsert({
      key, data, updated_at: new Date().toISOString(),
    });
    if (error) throw error;
  },
  async reset(key) {
    if (!_pf()) return null;
    const { error } = await _pf().from('rubric_overrides').delete().eq('key', key);
    if (error) throw error;
  },
};

// เลือกแถวที่ updated_at ล่าสุดจากลิสต์ (self_assessments / term_evaluations แต่ละรายการมีได้หลายเทอม)
function _latestByUpdatedAt(rows) {
  return (rows || []).reduce((best, r) =>
    (!best || (r.updated_at || "") > (best.updated_at || "")) ? r : best, null);
}

// คำนวณระดับสมรรถนะของนักเรียน = ค่าเฉลี่ยของ 4 แหล่ง (เท่าที่มี) ต่อสมรรถนะ:
//  1) คะแนนจากชิ้นงานที่ครูตรวจให้ (evaluations ผูกกับ evidence_items)
//  2) คะแนนประเมินตนเองของนักเรียน (self_assessments, เทอมล่าสุด)
//  3) คะแนนประเมินภาพรวมรายเทอมจากครู (term_evaluations, เทอมล่าสุด)
//  4) คะแนนประเมินจากผู้ปกครอง (parent_assessments, เทอมล่าสุดของผู้ปกครองแต่ละคน)
// คืน { key → ระดับเฉลี่ย 1-5, ปัดเศษ }
async function computeMyLevels(studentId) {
  if (!window.PfEvidence) return {};
  const buckets = {};
  const push = (key, val) => {
    const v = Number(val);
    if (key && v > 0) (buckets[key] = buckets[key] || []).push(v);
  };

  try {
    const rows = await window.PfEvidence.listMine(studentId);
    const fullToKey = {};
    [...(window.CORE_COMPETENCIES||[]), ...(window.SPEC_COMPETENCIES||[])]
      .forEach(c => { fullToKey[c.full] = c.key; });
    (rows || []).forEach(ev => {
      const comps = [...(ev.core_competencies||[]), ...(ev.spec_competencies||[])];
      const evals = (ev.evaluations || []).map(e => e.score).filter(s => s != null);
      if (!evals.length) return;
      const avg = evals.reduce((a,b)=>a+b,0) / evals.length;
      comps.forEach(full => push(fullToKey[full], avg));
    });
  } catch (e) { /* ignore */ }

  try {
    if (window.PfSelfAssessments) {
      const latest = _latestByUpdatedAt(await window.PfSelfAssessments.listMine(studentId));
      if (latest && latest.levels) Object.entries(latest.levels).forEach(([k, v]) => push(k, v));
    }
  } catch (e) { /* ignore */ }

  try {
    if (window.PfTermEvaluations) {
      const latest = _latestByUpdatedAt(await window.PfTermEvaluations.listByStudent(studentId));
      if (latest && latest.levels) Object.entries(latest.levels).forEach(([k, v]) => push(k, v));
    }
  } catch (e) { /* ignore */ }

  // 4) ผู้ปกครองประเมิน (parent_assessments) — ใช้แถวล่าสุดของผู้ปกครองแต่ละคน
  try {
    if (window.PfParentAssessments) {
      const rows = await window.PfParentAssessments.listByStudent(studentId);
      const byParent = {};
      (rows || []).forEach(r => { const k = r.parent_id || ('link:' + (r.relation || '')); (byParent[k] = byParent[k] || []).push(r); });
      Object.values(byParent).forEach(list => {
        const latest = _latestByUpdatedAt(list);
        if (latest && latest.levels) Object.entries(latest.levels).forEach(([k, v]) => push(k, v));
      });
    }
  } catch (e) { /* ignore — ยังไม่ได้รัน migration */ }

  const out = {};
  Object.entries(buckets).forEach(([k, arr]) => {
    out[k] = Math.round(arr.reduce((a,b)=>a+b,0) / arr.length);
  });
  return out;
}

// ดึง override จาก DB แล้ว merge ลง CORE/SPEC_COMPETENCIES ในที่
// (เพื่อให้ทุกหน้าเห็นรูบริกฉบับที่แอดมินแก้)
async function applyRubricOverrides() {
  if (!window.PfRubrics) return;
  try {
    const rows = await window.PfRubrics.list();
    if (!rows || !rows.length) return;
    const map = {}; rows.forEach(r => { map[r.key] = r.data; });
    const apply = (arr) => arr && arr.forEach(c => { if (map[c.key]) Object.assign(c, map[c.key]); });
    apply(window.CORE_COMPETENCIES);
    apply(window.SPEC_COMPETENCIES);
  } catch (e) { /* ignore */ }
}

Object.assign(window, { PfParentLink, PfPhotos, PfSettings, applyAppSettings, applySettingsToPage, PfStats, PfEnglishExamTypes, applyEnglishExamTypes, PfParents, PfParentAssessments, PfUsers, PfAssignments, PfEvidence, PfEvaluations, PfSelfAssessments, PfTermEvaluations, PfInternship, PfRubrics, PfGrades, PfEnglishExams, applyRubricOverrides, computeMyLevels });
