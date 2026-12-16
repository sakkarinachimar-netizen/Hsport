/* admin.jsx — Administrator role pages */

const ADMIN_NAV = [
  { key: "a-home",      label: "แดชบอร์ดระบบ" },
  { key: "a-users",     label: "จัดการผู้ใช้" },
  { key: "a-students",  label: "ผลประเมินรายเทอม" },
  { key: "a-activities",label: "จัดการกิจกรรม" },
  { key: "a-internship", label: "จัดการฝึกงาน" },
  { key: "a-rubrics",   label: "จัดการรูบริก" },
  { key: "a-reports",   label: "รายงาน" },
  { key: "a-settings",  label: "ตั้งค่าระบบ" },
];

const ADMIN_SELF = {};
const ALL_USERS = [];
const ADMIN_ACTIVITIES = [];
/* ---------- Admin Home ---------- */
function AdminHome({ go }) {
  const u = window.pfCurrentUser || {};
  const [counts, setCounts] = React.useState({ student: null, teacher: null, admin: null, parent: null });
  const [act, setAct] = React.useState(null);
  React.useEffect(() => {
    if (!window.PfUsers || !window.PF_SUPABASE_READY) return;
    (async () => {
      try {
        const all = await window.PfUsers.list();
        const c = { student: 0, teacher: 0, admin: 0, parent: 0 };
        (all || []).forEach(x => { if (c[x.role] !== undefined) c[x.role]++; });
        setCounts(c);
      } catch (e) { /* leave as null */ }
      try {
        const term = currentTermGuess();
        const [ev, te, apps] = await Promise.all([
          window.PfStats.evidenceAll(),
          window.PfTermEvaluations.listByTerm(term).catch(() => []),
          window.PfInternship.applications().catch(() => []),
        ]);
        const sm = window.PfStats.summarize(ev);
        setAct({ ...sm, term, termEvals: (te || []).length,
          internPending: (apps || []).filter(a => a.status === "pending").length,
          internApproved: (apps || []).filter(a => a.status === "approved").length });
      } catch (e) { /* ignore */ }
    })();
  }, []);
  const total = ["student","teacher","admin","parent"].reduce((a, k) => a + (counts[k] || 0), 0);
  const empty = counts.student === 0;

  return (
    <div className="page">
      <div className="hero">
        <Avatar emoji="🛡️" size={64} gradient="linear-gradient(135deg,#fda4af,#fb7185)"/>
        <div>
          <h1>สวัสดี {u.name || "ผู้ดูแลระบบ"}</h1>
          <p>ผู้ดูแลระบบ • PDS_HS Portfolio System</p>
          <a>ภาพรวมการใช้งานระบบและสิทธิ์ผู้ใช้</a>
        </div>
      </div>

      <div className="stat-grid mt-5" style={{gridTemplateColumns:"repeat(5,1fr)"}}>
        <div className="stat stat-blue"><div className="num">{counts.student ?? "—"}</div><div className="lbl">นักเรียน</div></div>
        <div className="stat stat-purple"><div className="num">{counts.teacher ?? "—"}</div><div className="lbl">อาจารย์ผู้ประเมิน</div></div>
        <div className="stat stat-green"><div className="num">{counts.parent ?? "—"}</div><div className="lbl">ผู้ปกครอง</div></div>
        <div className="stat stat-purple"><div className="num">{counts.admin ?? "—"}</div><div className="lbl">ผู้ดูแลระบบ</div></div>
        <div className="stat stat-amber"><div className="num">{total || "—"}</div><div className="lbl">ผู้ใช้ทั้งหมด</div></div>
      </div>

      <div className="card mt-5">
        <div className="row-between">
          <h2 className="mb-0">กิจกรรมในระบบ</h2>
          <button className="btn btn-ghost btn-sm" onClick={()=>go("a-reports")}>ดูรายงาน →</button>
        </div>
        <div className="stat-grid mt-3" style={{gridTemplateColumns:"repeat(4,1fr)"}}>
          <div className="stat stat-blue"><div className="num">{act ? act.total : "—"}</div><div className="lbl">หลักฐานทั้งหมด</div></div>
          <div className="stat stat-amber"><div className="num">{act ? act.pending : "—"}</div><div className="lbl">หลักฐานรอตรวจ</div></div>
          <div className="stat stat-green"><div className="num">{act ? act.termEvals : "—"}</div><div className="lbl">ประเมินรายเทอมแล้ว ({act ? act.term : "—"})</div></div>
          <div className="stat stat-purple"><div className="num">{act ? act.internPending : "—"}</div><div className="lbl">คำขอฝึกงานรออนุมัติ</div></div>
        </div>
      </div>

      {empty && (
      <div className="card mt-5">
        <div className="row-between">
          <h2 className="mb-0">เริ่มต้นใช้งานระบบ</h2>
          <button className="btn btn-primary btn-sm" onClick={()=>go("a-users")}>จัดการผู้ใช้ →</button>
        </div>
        <div className="muted mt-3" style={{lineHeight:1.7}}>
          ระบบยังว่าง — เริ่มจาก: <b>(1)</b> เพิ่มผู้ใช้ (นักเรียน/อาจารย์) ผ่านเมนู "จัดการผู้ใช้" หรือ "นำเข้า CSV"
          → <b>(2)</b> นักเรียนล็อกอินเข้ามาอัปโหลดหลักฐาน → <b>(3)</b> อาจารย์ตรวจประเมิน
        </div>
      </div>
      )}
    </div>
  );
}

/* ---- mini Bar chart ---- */
function BarChart({ data }) {
  const max = Math.max(1, ...data.map(d => d.v));
  const w = 520, h = 200, pad = 24, bw = (w - pad*2) / data.length - 8;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{width:"100%", height:"auto"}}>
      {[0.25,0.5,0.75,1].map((g,i)=>(
        <line key={i} x1={pad} x2={w-pad} y1={h-pad - (h-pad*2)*g} y2={h-pad - (h-pad*2)*g} stroke="#eef2f7"/>
      ))}
      {data.map((d, i) => {
        const x = pad + i * ((w - pad*2) / data.length) + 4;
        const bh = (h - pad*2) * (d.v / max);
        return (
          <g key={i}>
            <rect x={x} y={h - pad - bh} width={bw} height={bh} rx="6" fill="url(#bg)"/>
            <text x={x + bw/2} y={h-6} textAnchor="middle" fontSize="11" fill="#64748b">{d.l}</text>
            <text x={x + bw/2} y={h - pad - bh - 4} textAnchor="middle" fontSize="11" fill="#334155">{d.v}</text>
          </g>
        );
      })}
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b82f6"/>
          <stop offset="100%" stopColor="#14b8a6"/>
        </linearGradient>
      </defs>
    </svg>
  );
}

/* ---- Donut chart ---- */
function Donut({ slices }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = 64, R = 90, cx = 100, cy = 100;
  let acc = 0;
  const arcs = slices.map((s, i) => {
    const a0 = (acc / total) * Math.PI * 2 - Math.PI / 2;
    acc += s.value;
    const a1 = (acc / total) * Math.PI * 2 - Math.PI / 2;
    const large = (a1 - a0) > Math.PI ? 1 : 0;
    const x0 = cx + R*Math.cos(a0), y0 = cy + R*Math.sin(a0);
    const x1 = cx + R*Math.cos(a1), y1 = cy + R*Math.sin(a1);
    const x0i = cx + r*Math.cos(a1), y0i = cy + r*Math.sin(a1);
    const x1i = cx + r*Math.cos(a0), y1i = cy + r*Math.sin(a0);
    const d = `M${x0} ${y0} A${R} ${R} 0 ${large} 1 ${x1} ${y1} L${x0i} ${y0i} A${r} ${r} 0 ${large} 0 ${x1i} ${y1i} Z`;
    return <path key={i} d={d} fill={s.color} />;
  });
  return (
    <div className="row gap-4" style={{alignItems:"center"}}>
      <svg viewBox="0 0 200 200" width="200" height="200">
        {arcs}
        <text x="100" y="98" textAnchor="middle" fontSize="22" fontWeight="700" fill="#0f172a">{total}</text>
        <text x="100" y="118" textAnchor="middle" fontSize="11" fill="#64748b">ผู้ใช้ทั้งหมด</text>
      </svg>
      <div style={{flex:1}}>
        {slices.map((s,i) => (
          <div key={i} className="row-between" style={{padding:"6px 0"}}>
            <div className="row gap-2"><span className="dot" style={{background:s.color}}></span>{s.label}</div>
            <div className="mono">{s.value} <span className="muted small">({Math.round(s.value/total*100)}%)</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Users ---------- */
const ROLE_LABELS = { student:"นักเรียน", teacher:"อาจารย์", admin:"ผู้ดูแลระบบ", parent:"ผู้ปกครอง" };
const ROLE_FROM_TH = { "นักเรียน":"student", "อาจารย์":"teacher", "ผู้ดูแลระบบ":"admin", "ผู้ปกครอง":"parent" };
const PARENT_RELATIONS = ["บิดา", "มารดา", "ผู้ปกครอง"];

// แปลงค่า role จาก CSV (รับทั้งไทย/อังกฤษ) → key มาตรฐาน
function normalizeRole(v) {
  const s = (v || "").trim().toLowerCase();
  if (["teacher","อาจารย์","อาจารย์ที่ปรึกษา","ครู"].includes(s) || s === "teacher") return "teacher";
  if (["admin","ผู้ดูแลระบบ","แอดมิน"].includes(s)) return "admin";
  if (["parent","ผู้ปกครอง","บิดา","มารดา"].includes(s)) return "parent";
  return "student";
}

// CSV template สำหรับนำเข้าผู้ใช้
const USER_CSV_TEMPLATE =
  "email,password,name,role,student_code,grade,parent_of,relation\n" +
  "student1@pdshs.ac.th,Pdshs12345,สมหญิง เรียนดี,student,65001250,ม.5/2,,\n" +
  "teacher1@pdshs.ac.th,Pdshs12345,อ. สมชาย ใจดี,teacher,,,,\n" +
  "parent1@gmail.com,Pdshs12345,นายสมศักดิ์ เรียนดี,parent,,,65001250,บิดา\n";

// parser รองรับ field ที่มีเครื่องหมายคำพูด/คอมมา
function parseCSV(text) {
  const out = [];
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter(l => l.trim().length);
  for (const line of lines) {
    const cells = []; let cur = ""; let inq = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inq) {
        if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else inq = false; }
        else cur += c;
      } else {
        if (c === '"') inq = true;
        else if (c === ",") { cells.push(cur); cur = ""; }
        else cur += c;
      }
    }
    cells.push(cur);
    out.push(cells.map(s => s.trim()));
  }
  return out;
}

// ช่องรหัสนักเรียน (คั่นด้วย ,) + dropdown ค้นหาจากรหัส/ชื่อของคำที่กำลังพิมพ์
function StudentCodePicker({ value, onChange, students }) {
  const [open, setOpen] = React.useState(false);
  const [hi, setHi] = React.useState(0);
  const parts = (value || "").split(",");
  const term = parts[parts.length - 1].trim().toLowerCase();
  const chosen = parts.slice(0, -1).map(s => s.trim()).filter(Boolean);
  const matches = !term ? [] : students
    .filter(s => s.code && !chosen.includes(s.code))
    .filter(s => s.code.toLowerCase().includes(term) || (s.name || "").toLowerCase().includes(term))
    .sort((a, b) => (b.code.toLowerCase().startsWith(term) ? 1 : 0) - (a.code.toLowerCase().startsWith(term) ? 1 : 0))
    .slice(0, 8);
  const pick = (s) => {
    onChange([...chosen, s.code].join(", ") + ", ");
    setHi(0);
  };
  const onKey = (e) => {
    if (!open || !matches.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHi(h => Math.min(h + 1, matches.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(matches[Math.min(hi, matches.length - 1)]); }
    else if (e.key === "Escape") setOpen(false);
  };
  const byCode = Object.fromEntries(students.filter(s => s.code).map(s => [s.code, s]));
  const allCodes = parts.map(s => s.trim()).filter(Boolean);
  return (
    <div style={{position:"relative"}}>
      <input className="input mono" value={value} autoComplete="off"
        onChange={e=>{ onChange(e.target.value); setOpen(true); setHi(0); }}
        onFocus={()=>setOpen(true)} onBlur={()=>setTimeout(()=>setOpen(false), 150)} onKeyDown={onKey}
        placeholder="พิมพ์รหัสหรือชื่อนักเรียน เช่น 6500"/>
      {open && term && (
        <div style={{position:"absolute", left:0, right:0, top:"100%", marginTop:4, zIndex:20,
          background:"var(--card, #fff)", border:"1px solid var(--line)", borderRadius:10,
          boxShadow:"0 8px 24px rgba(15,23,42,.12)", maxHeight:260, overflowY:"auto"}}>
          {matches.length === 0 ? (
            <div className="muted small" style={{padding:"10px 12px"}}>ไม่พบนักเรียนที่ตรงกับ "{term}"</div>
          ) : matches.map((s, i) => (
            <div key={s.id} onMouseDown={e=>{ e.preventDefault(); pick(s); }} onMouseEnter={()=>setHi(i)}
              style={{padding:"8px 12px", cursor:"pointer", background: i === hi ? "var(--bg-soft)" : "transparent"}}>
              <span className="mono" style={{fontWeight:600}}>{s.code}</span>
              <span> • {s.name}</span>
              {s.grade && <span className="muted small"> • {s.grade}</span>}
            </div>
          ))}
        </div>
      )}
      {allCodes.length > 0 && (
        <div className="row gap-2 mt-2" style={{flexWrap:"wrap"}}>
          {allCodes.map(c => byCode[c]
            ? <Pill key={c} kind="blue">{c} • {byCode[c].name}</Pill>
            : (c.toLowerCase() === term ? null : <Pill key={c} kind="amber">{c} • ไม่พบในระบบ</Pill>))}
        </div>
      )}
    </div>
  );
}

function AdminUsers({ toast }) {
  const backend = !!(window.PfUsers && window.PF_SUPABASE_READY);
  const [users, setUsers] = React.useState([]);
  const [loading, setLoading] = React.useState(backend);
  const [q, setQ] = React.useState("");
  const [role, setRole] = React.useState("all");
  const [openNew, setOpenNew] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const fileRef = React.useRef(null);
  const photoRef = React.useRef(null);
  const onePhotoRef = React.useRef(null);
  const [photoPlan, setPhotoPlan] = React.useState(null); // แผนนำเข้ารูป (ก่อนกดเริ่ม)
  const [photoJob, setPhotoJob] = React.useState(null);   // ความคืบหน้า/ผลลัพธ์
  const [skipHasPhoto, setSkipHasPhoto] = React.useState(true);
  const [syncMsg, setSyncMsg] = React.useState("");
  const EMPTY_FORM = { email:"", password:"", name:"", role:"student", studentCode:"", grade:"", parentOf:"", relation:"ผู้ปกครอง" };
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [links, setLinks] = React.useState([]);        // parent_students ทั้งหมด
  const [openKids, setOpenKids] = React.useState(null); // ผู้ปกครองที่กำลังจัดการลิงก์บุตรหลาน
  const [kidForm, setKidForm] = React.useState({ studentId:"", relation:"ผู้ปกครอง" });
  const [openEdit, setOpenEdit] = React.useState(null);
  const [editForm, setEditForm] = React.useState({ name:"", code:"", grade:"" });
  const [confirmDel, setConfirmDel] = React.useState(null);
  const [signIns, setSignIns] = React.useState(null);   // { id: {last, created} } — null = โหลดไม่ได้/ยังไม่รัน migration
  const [loginFilter, setLoginFilter] = React.useState("all"); // all | never | 7d | old
  const [sortBy, setSortBy] = React.useState("default");      // default | recent

  // normalize → { id, code, name, email, role(key), grade }
  const norm = React.useCallback((rows, isDb) => rows.map(u => isDb
    ? { id:u.id, code:u.student_code||"", name:u.name, email:u.email, role:u.role, grade:u.grade||"", mustChange: !!u.must_change_password, photo_updated_at: u.photo_updated_at || null }
    : { id:u.id, code:u.id, name:u.name, email:"—", role:ROLE_FROM_TH[u.role]||"student", grade:u.room||"" }
  ), []);

  const load = React.useCallback(async () => {
    if (!backend) { setUsers(norm(ALL_USERS, false)); setLoading(false); return; }
    setLoading(true);
    try {
      const rows = await window.PfUsers.list();
      setUsers(norm(rows || [], true));
      try { setSignIns(await window.PfUsers.lastSignIns()); } catch (e) { setSignIns(null); }
      // เติมสำเนารูปเล็กสำหรับหน้าผู้ปกครอง (เฉพาะคนที่ยังไม่มี — ทำเบื้องหลัง)
      try {
        const ids = (rows || []).filter(r => r.role === "student" && r.photo_updated_at).map(r => r.id);
        window.PfPhotos.syncThumbCopies(ids).then(r => {
          if (!r || !r.total || (!r.added && !r.failed && !r.error)) return;
          setSyncMsg(`รูปสำหรับหน้าผู้ปกครอง: เพิ่มใหม่ ${r.added} • มีอยู่แล้ว ${r.existing}` + (r.failed || r.error ? ` • ไม่สำเร็จ ${r.failed} — ${r.error}` : ""));
        }).catch(e => setSyncMsg("รูปสำหรับหน้าผู้ปกครอง: ผิดพลาด — " + (e.message || e)));
      } catch (e) {}
      try { setLinks((await window.PfParents?.listAll?.()) || []); }
      catch (e) { setLinks([]); /* ยังไม่ได้รัน migration ผู้ปกครอง */ }
    } catch (e) { toast("โหลดรายชื่อผู้ใช้ไม่สำเร็จ: " + (e.message||e)); }
    finally { setLoading(false); }
  }, [backend, norm, toast]);

  React.useEffect(() => { load(); }, [load]);

  const lastOf = (u) => (signIns && signIns[u.id] && signIns[u.id].last) ? new Date(signIns[u.id].last) : null;
  const DAY = 86400000;
  const filtered = users.filter(u =>
    (role === "all" || u.role === role) &&
    (!q || (u.name||"").includes(q) || (u.code||"").toLowerCase().includes(q.toLowerCase())
        || (u.email||"").toLowerCase().includes(q.toLowerCase())) &&
    (loginFilter === "all" || !signIns ||
      (loginFilter === "never" && !lastOf(u)) ||
      (loginFilter === "7d" && lastOf(u) && Date.now() - lastOf(u) <= 7 * DAY) ||
      (loginFilter === "old" && lastOf(u) && Date.now() - lastOf(u) > 30 * DAY))
  );
  if (sortBy === "recent") filtered.sort((a, b) => (lastOf(b) || 0) - (lastOf(a) || 0));
  const fmtLast = (u) => {
    const d = lastOf(u);
    if (!d) return <span className="muted">ยังไม่เคยเข้า</span>;
    const days = Math.floor((Date.now() - d) / DAY);
    const rel = days <= 0 ? "วันนี้" : days === 1 ? "เมื่อวาน" : days < 30 ? `${days} วันก่อน` : null;
    const abs = d.toLocaleString("th-TH", { day:"numeric", month:"short", year:"2-digit", hour:"2-digit", minute:"2-digit" });
    return <span title={abs}>{rel ? <><b>{rel}</b><div className="muted small">{abs}</div></> : abs}</span>;
  };
  const neverCount = signIns ? users.filter(u => !lastOf(u)).length : null;

  const changeRole = async (id, newRole) => {
    if (!backend) { toast("เปลี่ยนบทบาทได้เมื่อเชื่อมฐานข้อมูลแล้ว"); return; }
    const prev = users;
    setUsers(us => us.map(x => x.id === id ? { ...x, role:newRole } : x));
    try { await window.PfUsers.updateRole(id, newRole); toast("เปลี่ยนบทบาทเป็น "+ROLE_LABELS[newRole]+" แล้ว"); }
    catch (e) { setUsers(prev); toast("เปลี่ยนบทบาทไม่สำเร็จ: " + (e.message||e)); }
  };

  const create = async (e) => {
    e.preventDefault();
    if (!backend) { toast("สร้างผู้ใช้ได้เมื่อเชื่อมฐานข้อมูลแล้ว"); return; }
    if (!form.email || !form.password || !form.name) { toast("กรอกอีเมล รหัสผ่าน และชื่อให้ครบ"); return; }
    if (form.password.length < 6) { toast("รหัสผ่านอย่างน้อย 6 ตัวอักษร"); return; }
    setBusy(true);
    try {
      await window.PfUsers.createUser({
        email:form.email.trim(), password:form.password, name:form.name,
        role:form.role, studentCode:form.studentCode, grade:form.grade,
        parentOf:form.parentOf.trim(), relation:form.relation,
      });
      setOpenNew(false);
      setForm(EMPTY_FORM);
      toast("สร้างบัญชีผู้ใช้เรียบร้อย");
      await load();
    } catch (e2) {
      toast(e2?.message?.includes("registered") ? "อีเมลนี้ถูกใช้แล้ว" : ("สร้างไม่สำเร็จ: " + (e2.message||e2)));
    } finally { setBusy(false); }
  };

  const startEdit = (u) => {
    setEditForm({ name: u.name || "", code: u.code || "", grade: u.grade || "", mustChange: !!u.mustChange });
    setOpenEdit(u);
  };
  const saveEdit = async () => {
    if (!backend) { toast("แก้ไขได้เมื่อเชื่อมฐานข้อมูลแล้ว"); return; }
    if (!editForm.name.trim()) { toast("ชื่อห้ามว่าง"); return; }
    setBusy(true);
    try {
      await window.PfUsers.update(openEdit.id, {
        name: editForm.name.trim(),
        student_code: editForm.code.trim() || null,
        grade: editForm.grade.trim() || null,
        ...(editForm.mustChange !== !!openEdit.mustChange ? { must_change_password: !!editForm.mustChange } : {}),
      });
      setOpenEdit(null);
      toast("บันทึกข้อมูลผู้ใช้เรียบร้อย");
      await load();
    } catch (e) { toast("แก้ไขไม่สำเร็จ: " + (e.message || e)); }
    finally { setBusy(false); }
  };
  const doDelete = async () => {
    if (!backend) { toast("ลบได้เมื่อเชื่อมฐานข้อมูลแล้ว"); return; }
    setBusy(true);
    try {
      await window.PfUsers.remove(confirmDel.id);
      const removedName = confirmDel.name;
      setConfirmDel(null);
      toast(`ลบ "${removedName}" ออกจากระบบแล้ว`);
      await load();
    } catch (e) { toast("ลบไม่สำเร็จ: " + (e.message || e)); }
    finally { setBusy(false); }
  };

  const linksOf = (parentId) => links.filter(l => l.parent_id === parentId);
  const studentsList = users.filter(u => u.role === "student");
  const addKid = async () => {
    if (!kidForm.studentId) { toast("เลือกนักเรียนก่อน"); return; }
    setBusy(true);
    try {
      await window.PfParents.link(openKids.id, kidForm.studentId, kidForm.relation);
      setLinks((await window.PfParents.listAll()) || []);
      setKidForm(f => ({ ...f, studentId:"" }));
      toast("ผูกบุตรหลานเรียบร้อย");
    } catch (e) { toast("ผูกไม่สำเร็จ: " + (e.message || e)); }
    finally { setBusy(false); }
  };
  const removeKid = async (linkId) => {
    setBusy(true);
    try {
      await window.PfParents.unlink(linkId);
      setLinks((await window.PfParents.listAll()) || []);
      toast("ยกเลิกการผูกแล้ว");
    } catch (e) { toast("ยกเลิกไม่สำเร็จ: " + (e.message || e)); }
    finally { setBusy(false); }
  };

  const downloadTemplate = () => {
    // ﻿ (BOM) ให้ Excel เปิดภาษาไทยถูกต้อง
    const blob = new Blob(["﻿" + USER_CSV_TEMPLATE], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "pdshs-users-template.csv";
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  };

  // ---------- รหัสผู้ปกครอง (ลิงก์กลาง) → CSV สำหรับ Mail Merge ----------
  const exportParentCodes = async () => {
    try {
      const { created, rows } = await window.PfParentLink.adminExport();
      const link = location.origin + "/?parent";
      const q = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
      const lines = [["student_code","name","grade","email","parent_code","parent_link"].join(",")]
        .concat(rows.filter(r => r.student)
          .sort((a, b) => String(a.student.student_code).localeCompare(String(b.student.student_code)))
          .map(r => [r.student.student_code, r.student.name, r.student.grade, r.student.email, r.code, link + "&id=" + (r.student.student_code || "")].map(q).join(",")));
      const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "pdshs-parent-codes.csv";
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast(`ดาวน์โหลดรหัสผู้ปกครอง ${rows.length} คน` + (created ? ` (ออกรหัสใหม่ ${created})` : ""));
    } catch (e) { toast("ดึงรหัสผู้ปกครองไม่สำเร็จ: " + (e.message || e)); }
  };

  // ---------- นำเข้ารูปนักเรียนจากโฟลเดอร์ (ชื่อไฟล์ = รหัสนักเรียน) ----------
  const pickPhotoFolder = (e) => {
    const files = [...(e.target.files || [])].filter(f => /\.(jpe?g|png|webp)$/i.test(f.name));
    e.target.value = "";
    if (!files.length) { toast("ไม่พบไฟล์รูป (.jpg/.png) ในโฟลเดอร์ที่เลือก"); return; }
    const byCode = {};
    files.forEach(f => { const c = f.name.replace(/\.[^.]+$/, "").trim(); (byCode[c] = byCode[c] || []).push(f); });
    const students = users.filter(u => u.role === "student" && u.code);
    const matched = [], dups = [];
    students.forEach(u => {
      const list = byCode[u.code];
      if (!list) return;
      if (list.length > 1) dups.push(u.code);
      const f = list.slice().sort((a, b) => b.lastModified - a.lastModified)[0]; // ซ้ำ → ใช้ไฟล์ใหม่สุด
      matched.push({ u, f });
    });
    const missing = students.filter(u => !byCode[u.code]);
    setPhotoPlan({ files: files.length, matched, missing, dups, skippedFiles: Object.keys(byCode).length - matched.length });
  };
  const runPhotoImport = async () => {
    const plan = photoPlan; if (!plan) return;
    const todo = plan.matched.filter(m => !(skipHasPhoto && m.u.photo_updated_at));
    setPhotoPlan(null);
    if (!todo.length) { toast("ทุกคนมีรูปแล้ว ไม่มีอะไรต้องนำเข้า"); return; }
    const job = { total: todo.length, done: 0, ok: 0, bytes: 0, fail: [], running: true, missing: plan.missing };
    setPhotoJob({ ...job });
    const stamps = {};
    let i = 0;
    const worker = async () => {
      while (i < todo.length) {
        const { u, f } = todo[i++];
        try { const r = await window.PfPhotos.upload(u.id, f); job.ok++; job.bytes += r.bytes; stamps[u.id] = r.ts; }
        catch (err) { job.fail.push(`${u.code} ${u.name}: ${err.message || err}`); }
        job.done++; setPhotoJob({ ...job });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    job.running = false; setPhotoJob({ ...job });
    setUsers(us => us.map(u => stamps[u.id] ? { ...u, photo_updated_at: stamps[u.id] } : u));
  };
  const uploadOnePhoto = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = "";
    if (!f || !openEdit) return;
    setBusy(true);
    try {
      const r = await window.PfPhotos.upload(openEdit.id, f);
      setUsers(us => us.map(u => u.id === openEdit.id ? { ...u, photo_updated_at: r.ts } : u));
      setOpenEdit(o => ({ ...o, photo_updated_at: r.ts }));
      toast("อัปโหลดรูปแล้ว");
    } catch (err) { toast("อัปโหลดรูปไม่สำเร็จ: " + (err.message || err)); }
    setBusy(false);
  };
  const removeOnePhoto = async () => {
    if (!openEdit || !confirm(`ลบรูปของ ${openEdit.name}?`)) return;
    setBusy(true);
    try {
      await window.PfPhotos.remove(openEdit.id);
      setUsers(us => us.map(u => u.id === openEdit.id ? { ...u, photo_updated_at: null } : u));
      setOpenEdit(o => ({ ...o, photo_updated_at: null }));
      toast("ลบรูปแล้ว");
    } catch (err) { toast("ลบรูปไม่สำเร็จ: " + (err.message || err)); }
    setBusy(false);
  };
  const photoCount = users.filter(u => u.role === "student" && u.photo_updated_at).length;
  const studentCount = users.filter(u => u.role === "student").length;

  const handleImport = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = ""; // reset ให้เลือกไฟล์เดิมซ้ำได้
    if (!file) return;
    if (!backend) { toast("นำเข้าได้เมื่อเชื่อมฐานข้อมูลแล้ว"); return; }
    const text = await file.text();
    const rows = parseCSV(text);
    if (rows.length < 2) { toast("ไฟล์ว่างหรือไม่มีข้อมูล"); return; }
    const header = rows[0].map(h => h.toLowerCase());
    const ci = (name) => header.indexOf(name);
    const iEmail = ci("email"), iPass = ci("password"), iName = ci("name"),
          iRole = ci("role"), iCode = ci("student_code"), iGrade = ci("grade"),
          iParentOf = ci("parent_of"), iRelation = ci("relation");
    if (iEmail < 0 || iName < 0) { toast("หัวคอลัมน์ต้องมีอย่างน้อย email และ name"); return; }

    setImporting(true);
    let ok = 0, fail = 0; const errs = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const email = (row[iEmail] || "").trim();
      const name = (row[iName] || "").trim();
      if (!email || !name) { continue; }
      const password = (iPass >= 0 && row[iPass]) ? row[iPass].trim() : "Pdshs12345";
      try {
        await window.PfUsers.createUser({
          email, password, name,
          role: normalizeRole(iRole >= 0 ? row[iRole] : "student"),
          studentCode: iCode >= 0 ? row[iCode] : "",
          grade: iGrade >= 0 ? row[iGrade] : "",
          parentOf: iParentOf >= 0 ? row[iParentOf] : "",
          relation: iRelation >= 0 ? row[iRelation] : "",
        });
        ok++;
      } catch (err) {
        fail++;
        if (errs.length < 5) errs.push(`${email}: ${err.message || err}`);
      }
    }
    setImporting(false);
    await load();
    toast(`นำเข้าเสร็จ: สำเร็จ ${ok} • ล้มเหลว ${fail}${errs.length ? " — " + errs.join("; ") : ""}`);
  };

  return (
    <div className="page">
      <div className="row-between" style={{marginBottom:18}}>
        <div>
          <h2 className="mb-0" style={{fontSize:22}}>จัดการผู้ใช้</h2>
          <div className="muted small">
            {backend ? `เพิ่มผู้ใช้และกำหนดบทบาท นักเรียน/อาจารย์/ผู้ปกครอง/ผู้ดูแลระบบ (${users.length} บัญชี)`
                     : "โหมดสาธิต — เชื่อมฐานข้อมูลเพื่อจัดการผู้ใช้จริง"}
          </div>
        </div>
        <div className="filterbar">
          <input className="input" placeholder="ค้นหาด้วยชื่อ/อีเมล/รหัส" value={q} onChange={e=>setQ(e.target.value)}/>
          <select className="select" value={role} onChange={e=>setRole(e.target.value)}>
            <option value="all">ทุกบทบาท</option>
            <option value="student">นักเรียน</option><option value="teacher">อาจารย์</option><option value="parent">ผู้ปกครอง</option><option value="admin">ผู้ดูแลระบบ</option>
          </select>
          {signIns && <>
            <select className="select" value={loginFilter} onChange={e=>setLoginFilter(e.target.value)} title="กรองตามการเข้าระบบ">
              <option value="all">การเข้าระบบ: ทั้งหมด</option>
              <option value="never">ยังไม่เคยเข้า ({neverCount})</option>
              <option value="7d">เข้าใน 7 วันล่าสุด</option>
              <option value="old">ไม่ได้เข้าเกิน 30 วัน</option>
            </select>
            <select className="select" value={sortBy} onChange={e=>setSortBy(e.target.value)} title="เรียงลำดับ">
              <option value="default">เรียง: ปกติ</option>
              <option value="recent">เรียง: เข้าล่าสุดก่อน</option>
            </select>
          </>}
          <button className="btn btn-ghost btn-sm" onClick={downloadTemplate} title="ดาวน์โหลดไฟล์ตัวอย่าง CSV">⬇ Template</button>
          <button className="btn btn-ghost btn-sm" onClick={()=>fileRef.current && fileRef.current.click()} disabled={!backend || importing}>
            {importing ? "กำลังนำเข้า…" : "⬆ นำเข้า CSV"}
          </button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" style={{display:"none"}} onChange={handleImport}/>
          <button className="btn btn-ghost btn-sm" onClick={()=>photoRef.current && photoRef.current.click()} disabled={!backend || (photoJob && photoJob.running)}
            title={`เลือกโฟลเดอร์รูป (ชื่อไฟล์ = รหัสนักเรียน) • มีรูปแล้ว ${photoCount}/${studentCount} คน`}>
            📷 นำเข้ารูปนักเรียน
          </button>
          <button className="btn btn-ghost btn-sm" onClick={exportParentCodes} disabled={!backend}
            title="ออกรหัสให้นักเรียนที่ยังไม่มี แล้วดาวน์โหลดรหัสผู้ปกครองทั้งหมด (CSV) สำหรับส่งอีเมล">🔑 รหัสผู้ปกครอง</button>
          <input ref={photoRef} type="file" accept="image/*" multiple webkitdirectory="" directory="" style={{display:"none"}} onChange={pickPhotoFolder}/>
          <button className="btn btn-primary btn-sm" onClick={()=>setOpenNew(true)}><Icons.plus/> เพิ่มผู้ใช้</button>
        </div>
      </div>

      {syncMsg && <div className="card small" style={{padding:"10px 14px", marginBottom:12, background: /ไม่สำเร็จ|ผิดพลาด/.test(syncMsg) ? "#fef2f2" : "#f0fdf4"}}>
        {syncMsg} <a href="#" onClick={e=>{e.preventDefault(); setSyncMsg("");}} style={{marginLeft:8}}>ปิด</a></div>}
      <div className="card" style={{padding:0, overflow:"hidden"}}>
        <table className="table">
          <thead><tr><th>รหัส</th><th>ชื่อ-นามสกุล</th><th>อีเมล</th><th>ชั้น/สังกัด</th>{signIns && <th>เข้าระบบล่าสุด</th>}<th>บทบาท</th><th className="text-right">การจัดการ</th></tr></thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="muted" style={{padding:20,textAlign:"center"}}>กำลังโหลด…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={7} className="muted" style={{padding:20,textAlign:"center"}}>ไม่พบผู้ใช้</td></tr>
            ) : filtered.map(u => {
              const isMe = window.pfCurrentUser && u.id === window.pfCurrentUser.id;
              return (
              <tr key={u.id}>
                <td className="mono">{u.code || "—"}</td>
                <td><div className="row gap-2" style={{alignItems:"center"}}>{u.role === "student" && <StudentPhoto user={u} size={28}/>}<span><b>{u.name}</b>{u.mustChange && <span title="ยังใช้รหัสผ่านชั่วคราว — จะถูกบังคับเปลี่ยนตอนเข้าระบบ" style={{marginLeft:6}}><Pill kind="amber">🔑 รอเปลี่ยนรหัส</Pill></span>}</span></div></td>
                <td className="muted">{u.email}</td>
                <td>{u.role === "parent"
                  ? (linksOf(u.id).length
                      ? linksOf(u.id).map(l => (l.student && l.student.name) || "—").join(", ")
                      : <span className="muted">ยังไม่ผูกบุตรหลาน</span>)
                  : (u.grade || "—")}</td>
                {signIns && <td style={{whiteSpace:"nowrap"}}>{fmtLast(u)}</td>}
                <td>
                  <select className="select" value={u.role} disabled={!backend || isMe}
                    title={isMe ? "เปลี่ยน role ของตัวเองไม่ได้" : ""}
                    onChange={e=>changeRole(u.id, e.target.value)} style={{minWidth:130}}>
                    <option value="student">นักเรียน</option>
                    <option value="teacher">อาจารย์</option>
                    <option value="parent">ผู้ปกครอง</option>
                    <option value="admin">ผู้ดูแลระบบ</option>
                  </select>
                </td>
                <td className="text-right">
                  <div className="row gap-2" style={{justifyContent:"flex-end"}}>
                    {u.role === "parent" && (
                      <button className="btn btn-ghost btn-sm" onClick={()=>{ setKidForm({ studentId:"", relation:"ผู้ปกครอง" }); setOpenKids(u); }} disabled={!backend}>บุตรหลาน</button>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={()=>startEdit(u)} disabled={!backend}>แก้ไข</button>
                    <button className="btn btn-ghost btn-sm" onClick={()=>setConfirmDel(u)}
                      disabled={!backend || isMe} title={isMe ? "ลบตัวเองไม่ได้" : ""}
                      style={{color: isMe ? undefined : "#dc2626"}}>ลบ</button>
                  </div>
                </td>
              </tr>
            );})}
          </tbody>
        </table>
      </div>

      {openNew && (
        <Modal title="เพิ่มผู้ใช้ใหม่" onClose={()=>setOpenNew(false)}
          footer={<>
            <button className="btn btn-ghost" onClick={()=>setOpenNew(false)}>ยกเลิก</button>
            <button className="btn btn-primary" onClick={create} disabled={busy}>{busy?"กำลังสร้าง…":"สร้างบัญชี"}</button>
          </>}>
          <div className="field"><label>อีเมล (ใช้ล็อกอิน)</label>
            <input className="input" type="email" value={form.email} onChange={e=>setForm(f=>({...f, email:e.target.value}))} placeholder="student@pdshs.ac.th"/></div>
          <div className="field"><label>รหัสผ่านเริ่มต้น</label>
            <input className="input" value={form.password} onChange={e=>setForm(f=>({...f, password:e.target.value}))} placeholder="อย่างน้อย 6 ตัวอักษร"/></div>
          <div className="field"><label>ชื่อ-นามสกุล</label>
            <input className="input" value={form.name} onChange={e=>setForm(f=>({...f, name:e.target.value}))}/></div>
          <div className="row gap-4">
            <div className="field" style={{flex:1}}><label>บทบาท</label>
              <select className="select" value={form.role} onChange={e=>setForm(f=>({...f, role:e.target.value}))}>
                <option value="student">นักเรียน</option><option value="teacher">อาจารย์</option><option value="parent">ผู้ปกครอง</option><option value="admin">ผู้ดูแลระบบ</option>
              </select></div>
            {form.role === "parent" ? (
              <div className="field" style={{flex:1}}><label>ความสัมพันธ์</label>
                <select className="select" value={form.relation} onChange={e=>setForm(f=>({...f, relation:e.target.value}))}>
                  {PARENT_RELATIONS.map(r => <option key={r} value={r}>{r}</option>)}
                </select></div>
            ) : (
            <div className="field" style={{flex:1}}><label>{form.role==="student"?"ชั้น":"สังกัด"}</label>
              <input className="input" value={form.grade} onChange={e=>setForm(f=>({...f, grade:e.target.value}))} placeholder={form.role==="student"?"เช่น ม.5/2":"—"}/></div>
            )}
          </div>
          {form.role==="parent" && (
            <div className="field"><label>รหัสนักเรียนของบุตรหลาน</label>
              <StudentCodePicker value={form.parentOf} students={studentsList}
                onChange={v=>setForm(f=>({...f, parentOf:v}))}/>
              <div className="muted small" style={{marginTop:4}}>พิมพ์รหัสหรือชื่อแล้วเลือกจากรายการ (เลือกได้หลายคน) — ผูกเพิ่ม/แก้ได้ภายหลังจากปุ่ม "บุตรหลาน"</div></div>
          )}
          {form.role==="student" && (
            <div className="field"><label>รหัสนักเรียน</label>
              <input className="input mono" value={form.studentCode} onChange={e=>setForm(f=>({...f, studentCode:e.target.value}))} placeholder="เช่น 65001234"/></div>
          )}
          <div className="muted small">ผู้ใช้จะล็อกอินด้วยอีเมล+รหัสผ่านนี้ทันที (ปิดยืนยันอีเมลแล้ว)</div>
        </Modal>
      )}

      {photoPlan && (
        <Modal title="นำเข้ารูปนักเรียน" onClose={()=>setPhotoPlan(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={()=>setPhotoPlan(null)}>ยกเลิก</button>
            <button className="btn btn-primary" onClick={runPhotoImport}
              disabled={!photoPlan.matched.filter(m => !(skipHasPhoto && m.u.photo_updated_at)).length}>
              เริ่มนำเข้า {photoPlan.matched.filter(m => !(skipHasPhoto && m.u.photo_updated_at)).length} รูป
            </button>
          </>}>
          <div className="small" style={{lineHeight:1.9}}>
            <div>พบไฟล์รูป <b>{photoPlan.files}</b> ไฟล์</div>
            <div>✅ ตรงกับนักเรียนในระบบ <b>{photoPlan.matched.length}</b> คน</div>
            <div className="muted">⏭ ข้าม {photoPlan.skippedFiles} ไฟล์ (ไม่มีบัญชีในระบบ — จะไม่ถูกอัปโหลด)</div>
            {photoPlan.dups.length > 0 && <div className="muted">⚠ รหัสซ้ำหลายไฟล์ ใช้ไฟล์ใหม่สุด: {photoPlan.dups.join(", ")}</div>}
            {photoPlan.missing.length > 0 && (
              <details style={{marginTop:4}}>
                <summary>นักเรียนในระบบที่ไม่พบรูปในโฟลเดอร์นี้ {photoPlan.missing.length} คน</summary>
                <div className="muted">{photoPlan.missing.map(u => `${u.code} ${u.name}`).join(" • ")}</div>
              </details>
            )}
            <label className="row gap-2" style={{marginTop:10, alignItems:"center"}}>
              <input type="checkbox" checked={skipHasPhoto} onChange={e=>setSkipHasPhoto(e.target.checked)}/>
              ข้ามคนที่มีรูปอยู่แล้ว ({photoPlan.matched.filter(m => m.u.photo_updated_at).length} คน)
            </label>
            <div className="muted" style={{marginTop:6}}>ระบบจะย่อรูปในเครื่องก่อนอัปโหลด (รูปเล็ก 96×96 และรูปใหญ่ 300×400)</div>
          </div>
        </Modal>
      )}

      {photoJob && (
        <Modal title={photoJob.running ? "กำลังนำเข้ารูป…" : "นำเข้ารูปเสร็จแล้ว"} onClose={()=>{ if (!photoJob.running) setPhotoJob(null); }}
          footer={<button className="btn btn-primary" disabled={photoJob.running} onClick={()=>setPhotoJob(null)}>ปิด</button>}>
          <div className="bar" style={{marginBottom:10}}><span style={{width: (100 * photoJob.done / photoJob.total) + "%"}}></span></div>
          <div className="small" style={{lineHeight:1.9}}>
            <div>{photoJob.done} / {photoJob.total} • สำเร็จ <b>{photoJob.ok}</b>{photoJob.fail.length ? <> • ไม่สำเร็จ <b style={{color:"#dc2626"}}>{photoJob.fail.length}</b></> : null}</div>
            {!photoJob.running && <div className="muted">ใช้พื้นที่ประมาณ {photoJob.bytes > 1048576 ? (photoJob.bytes / 1048576).toFixed(1) + " MB" : Math.round(photoJob.bytes / 1024) + " KB"}</div>}
            {photoJob.running && <div className="muted">อย่าปิดหน้านี้จนกว่าจะเสร็จ</div>}
            {photoJob.fail.length > 0 && <div style={{color:"#dc2626", marginTop:6}}>{photoJob.fail.slice(0, 10).map((t, k) => <div key={k}>{t}</div>)}</div>}
          </div>
        </Modal>
      )}

      {openEdit && (
        <Modal title={`แก้ไขข้อมูล: ${openEdit.email}`} onClose={()=>setOpenEdit(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={()=>setOpenEdit(null)}>ยกเลิก</button>
            <button className="btn btn-primary" onClick={saveEdit} disabled={busy}>{busy?"กำลังบันทึก…":"บันทึก"}</button>
          </>}>
          {openEdit.role === "student" && (
            <div className="row gap-4" style={{alignItems:"center", marginBottom:12}}>
              <StudentPhoto user={openEdit} kind="full" size={72}/>
              <div>
                <div className="small muted" style={{marginBottom:6}}>{openEdit.photo_updated_at ? "รูปนักเรียน (แสดงเฉพาะนักเรียน อาจารย์ แอดมิน และผู้ปกครองของนักเรียน)" : "ยังไม่มีรูป"}</div>
                <button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>onePhotoRef.current && onePhotoRef.current.click()}>📷 {openEdit.photo_updated_at ? "เปลี่ยนรูป" : "อัปโหลดรูป"}</button>
                {openEdit.photo_updated_at && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={removeOnePhoto} style={{marginLeft:6}}>ลบรูป</button>}
                <input ref={onePhotoRef} type="file" accept="image/*" style={{display:"none"}} onChange={uploadOnePhoto}/>
              </div>
            </div>
          )}
          <div className="field"><label>ชื่อ-นามสกุล</label>
            <input className="input" value={editForm.name} onChange={e=>setEditForm(f=>({...f, name:e.target.value}))}/></div>
          <div className="row gap-4">
            <div className="field" style={{flex:1}}><label>รหัสนักเรียน</label>
              <input className="input mono" value={editForm.code} onChange={e=>setEditForm(f=>({...f, code:e.target.value}))} placeholder="เช่น 65001234"/></div>
            <div className="field" style={{flex:1}}><label>ชั้น/สังกัด</label>
              <input className="input" value={editForm.grade} onChange={e=>setEditForm(f=>({...f, grade:e.target.value}))} placeholder="เช่น ม.5/2"/></div>
          </div>
          <label className="checkbox-row" style={{marginBottom:8}}>
            <input type="checkbox" checked={!!editForm.mustChange} onChange={e=>setEditForm(f=>({...f, mustChange:e.target.checked}))}/>
            <span>บังคับเปลี่ยนรหัสผ่านเมื่อเข้าระบบครั้งถัดไป</span>
          </label>
          <div className="muted small">เปลี่ยน <b>บทบาท</b> ทำได้ตรงๆ จาก dropdown ในตาราง — เปลี่ยน <b>อีเมล/รหัสผ่าน</b> ต้องทำใน Supabase Dashboard</div>
        </Modal>
      )}

      {openKids && (
        <Modal title={`บุตรหลานของ ${openKids.name}`} onClose={()=>setOpenKids(null)}
          footer={<button className="btn btn-ghost" onClick={()=>setOpenKids(null)}>ปิด</button>}>
          {linksOf(openKids.id).length === 0 ? (
            <div className="muted" style={{padding:"8px 0 14px"}}>ยังไม่ได้ผูกนักเรียน</div>
          ) : (
            <div style={{display:"flex", flexDirection:"column", gap:8, marginBottom:14}}>
              {linksOf(openKids.id).map(l => (
                <div key={l.id} className="row-between" style={{padding:"8px 12px", background:"var(--bg-soft)", borderRadius:8}}>
                  <div>
                    <b>{(l.student && l.student.name) || "—"}</b>
                    <span className="muted small"> • {(l.student && l.student.student_code) || "—"} • {(l.student && l.student.grade) || ""}</span>
                    {l.relation && <span className="muted small"> • {l.relation}</span>}
                  </div>
                  <button className="btn btn-ghost btn-sm" style={{color:"#dc2626"}} onClick={()=>removeKid(l.id)} disabled={busy}>ยกเลิก</button>
                </div>
              ))}
            </div>
          )}
          <div className="row gap-2" style={{alignItems:"flex-end"}}>
            <div className="field" style={{flex:2, margin:0}}><label>เพิ่มนักเรียน</label>
              <select className="select" value={kidForm.studentId} onChange={e=>setKidForm(f=>({...f, studentId:e.target.value}))}>
                <option value="">— เลือกนักเรียน —</option>
                {studentsList
                  .filter(s => !linksOf(openKids.id).some(l => l.student_id === s.id))
                  .map(s => <option key={s.id} value={s.id}>{s.name}{s.code ? ` (${s.code})` : ""}{s.grade ? ` ${s.grade}` : ""}</option>)}
              </select></div>
            <div className="field" style={{flex:1, margin:0}}><label>ความสัมพันธ์</label>
              <select className="select" value={kidForm.relation} onChange={e=>setKidForm(f=>({...f, relation:e.target.value}))}>
                {PARENT_RELATIONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select></div>
            <button className="btn btn-primary" onClick={addKid} disabled={busy || !kidForm.studentId}>ผูก</button>
          </div>
        </Modal>
      )}

      {confirmDel && (
        <Modal title="ยืนยันการลบผู้ใช้" onClose={()=>setConfirmDel(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={()=>setConfirmDel(null)}>ยกเลิก</button>
            <button className="btn btn-danger" onClick={doDelete} disabled={busy}>{busy?"กำลังลบ…":"ลบผู้ใช้"}</button>
          </>}>
          <div>ลบ <b>{confirmDel.name}</b> ({confirmDel.email}) ออกจากระบบ?</div>
          <div className="muted small mt-3" style={{lineHeight:1.7}}>
            • ผู้ใช้จะเข้าระบบไม่ได้อีก<br/>
            • <b>หลักฐาน/การประเมิน</b>ที่ผู้ใช้สร้างไว้จะถูกลบตาม (CASCADE)<br/>
            • หากต้องการลบ auth account ด้วย (รีเซ็ตอีเมลเพื่อเอากลับมาใช้ใหม่ได้) ต้องลบใน Supabase Dashboard → Authentication → Users
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ---------- Activities mgmt ---------- */
function AdminActivities({ toast }) {
  const backend = !!(window.PfActivities && window.PF_SUPABASE_READY);
  const [list, setList] = React.useState([]);
  const [loading, setLoading] = React.useState(backend);
  const [open, setOpen] = React.useState(null);
  const [busy, setBusy] = React.useState(false);

  const blank = { title:"", description:"", date:"", timeStart:"", timeEnd:"", location:"", category:"camp", cap:"", status:"open" };

  const load = React.useCallback(async () => {
    if (!backend) { setLoading(false); return; }
    setLoading(true);
    try { setList(await window.PfActivities.list()); }
    catch (e) { toast("โหลดกิจกรรมไม่สำเร็จ: " + (e.message||e)); }
    finally { setLoading(false); }
  }, [backend, toast]);
  React.useEffect(() => { load(); }, [load]);

  const openNew = () => setOpen({ ...blank });
  const openEdit = (a) => setOpen({
    id: a.id, title: a.title || "", description: a.description || "",
    date: a.date || "", timeStart: a.time_start || "", timeEnd: a.time_end || "",
    location: a.location || "", category: a.category || "other",
    cap: a.cap != null ? String(a.cap) : "", status: a.status || "open",
  });

  const save = async () => {
    if (!open.title.trim() || !open.date) { toast("กรอกชื่อ + วันที่"); return; }
    setBusy(true);
    try {
      await window.PfActivities.save(open);
      toast("บันทึกกิจกรรมเรียบร้อย");
      setOpen(null); await load();
    } catch (e) { toast("บันทึกไม่สำเร็จ: " + (e.message||e)); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (!confirm(`ลบกิจกรรม "${open.title}" ?`)) return;
    setBusy(true);
    try {
      await window.PfActivities.remove(open.id);
      toast("ลบเรียบร้อย");
      setOpen(null); await load();
    } catch (e) { toast("ลบไม่สำเร็จ: " + (e.message||e)); }
    finally { setBusy(false); }
  };

  const cats = window.ACTIVITY_CATEGORIES || [];
  return (
    <div className="page">
      <div className="row-between" style={{marginBottom:18}}>
        <div>
          <h2 className="mb-0" style={{fontSize:22}}>จัดการกิจกรรม</h2>
          <div className="muted small">เพิ่ม/แก้ไขกิจกรรมและโครงการที่นักเรียนจะลงทะเบียน</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={openNew}><Icons.plus/> สร้างกิจกรรม</button>
      </div>
      <div className="card" style={{padding:0, overflow:"hidden"}}>
        <table className="table">
          <thead><tr><th>ชื่อกิจกรรม</th><th>ประเภท</th><th>วันที่</th><th>เวลา</th><th>สถานที่</th><th>ลงทะเบียน</th><th>สถานะ</th><th className="text-right">การจัดการ</th></tr></thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="muted" style={{padding:20,textAlign:"center"}}>กำลังโหลด…</td></tr>
            ) : list.length === 0 ? (
              <tr><td colSpan={8} className="muted" style={{padding:30,textAlign:"center"}}>ยังไม่มีกิจกรรม — กด "+ สร้างกิจกรรม"</td></tr>
            ) : list.map(a => {
              const cat = cats.find(c => c.key === a.category);
              const reg = window.PfActivities.countRegistered(a);
              return (
                <tr key={a.id}>
                  <td><b>{a.title}</b>{a.description && <div className="small muted">{a.description.slice(0,60)}{a.description.length>60?"…":""}</div>}</td>
                  <td><Pill kind={cat ? cat.color : "gray"}>{cat ? cat.label : a.category}</Pill></td>
                  <td className="mono small">{a.date}</td>
                  <td className="mono small">{a.time_start ? `${a.time_start}–${a.time_end || ""}` : "—"}</td>
                  <td className="small">{a.location || "—"}</td>
                  <td>
                    {a.cap != null && a.cap > 0 ? (
                      <div className="row gap-2"><span className="mono">{reg}/{a.cap}</span>
                        <div className="meter" style={{width:80}}><span style={{width:Math.min(reg/a.cap*100, 100)+"%"}}></span></div>
                      </div>
                    ) : <span className="mono">{reg}</span>}
                  </td>
                  <td>{a.status === "open" ? <Pill kind="green">เปิดรับ</Pill> : <Pill kind="gray">ปิด</Pill>}</td>
                  <td className="text-right">
                    <button className="btn btn-ghost btn-sm" onClick={()=>openEdit(a)}>แก้ไข</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {open && (
        <Modal title={open.id ? "แก้ไขกิจกรรม" : "สร้างกิจกรรมใหม่"} onClose={()=>setOpen(null)} width={620}
          footer={<>
            {open.id && <button className="btn btn-ghost" onClick={remove} disabled={busy} style={{marginRight:"auto",color:"#dc2626"}}>ลบ</button>}
            <button className="btn btn-ghost" onClick={()=>setOpen(null)}>ยกเลิก</button>
            <button className="btn btn-primary" onClick={save} disabled={busy}>{busy?"กำลังบันทึก…":"บันทึก"}</button>
          </>}>
          <div className="field"><label>ชื่อกิจกรรม *</label>
            <input className="input" value={open.title} onChange={e=>setOpen(s=>({...s, title:e.target.value}))} placeholder="เช่น ค่ายวิทยาศาสตร์สุขภาพ"/></div>
          <div className="field"><label>รายละเอียด</label>
            <textarea className="textarea" rows={2} value={open.description} onChange={e=>setOpen(s=>({...s, description:e.target.value}))} placeholder="อธิบายกิจกรรม กลุ่มเป้าหมาย ฯลฯ"/></div>
          <div className="row gap-4">
            <div className="field" style={{flex:1}}><label>ประเภท</label>
              <select className="select" value={open.category} onChange={e=>setOpen(s=>({...s, category:e.target.value}))}>
                {cats.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select></div>
            <div className="field" style={{flex:1}}><label>สถานะ</label>
              <select className="select" value={open.status} onChange={e=>setOpen(s=>({...s, status:e.target.value}))}>
                <option value="open">เปิดรับสมัคร</option>
                <option value="closed">ปิด</option>
              </select></div>
          </div>
          <div className="row gap-4">
            <div className="field" style={{flex:1}}><label>วันที่ *</label>
              <input className="input" type="date" value={open.date} onChange={e=>setOpen(s=>({...s, date:e.target.value}))}/></div>
            <div className="field" style={{flex:1}}><label>เวลาเริ่ม</label>
              <input className="input" type="time" value={open.timeStart} onChange={e=>setOpen(s=>({...s, timeStart:e.target.value}))}/></div>
            <div className="field" style={{flex:1}}><label>เวลาเลิก</label>
              <input className="input" type="time" value={open.timeEnd} onChange={e=>setOpen(s=>({...s, timeEnd:e.target.value}))}/></div>
          </div>
          <div className="row gap-4">
            <div className="field" style={{flex:2}}><label>สถานที่</label>
              <input className="input" value={open.location} onChange={e=>setOpen(s=>({...s, location:e.target.value}))} placeholder="เช่น ห้องประชุมใหญ่"/></div>
            <div className="field" style={{flex:1}}><label>จำนวนที่รับ</label>
              <input className="input" type="number" min="0" value={open.cap} onChange={e=>setOpen(s=>({...s, cap:e.target.value}))} placeholder="ไม่จำกัดเว้นว่าง"/></div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ---------- Rubrics mgmt ---------- */
function AdminRubrics({ toast }) {
  const backend = !!(window.PfRubrics && window.PF_SUPABASE_READY);
  const all = React.useMemo(() => [
    ...CORE_COMPETENCIES.map(c => ({ ...c, type:"core" })),
    ...SPEC_COMPETENCIES.map(c => ({ ...c, type:"spec" })),
  ], []);
  const [overrides, setOverrides] = React.useState({});  // key -> {data, updated_at}
  const [editing, setEditing] = React.useState(null);    // working draft
  const [editingMeta, setEditingMeta] = React.useState(null); // {key, type}
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!backend) return;
    try {
      const rows = await window.PfRubrics.list();
      const m = {};
      (rows || []).forEach(r => { m[r.key] = r; });
      setOverrides(m);
    } catch (e) { toast("โหลด override ไม่สำเร็จ: " + (e.message||e)); }
  }, [backend, toast]);
  React.useEffect(() => { load(); }, [load]);

  // ผสานค่าเริ่มต้น + override (override ชนะ)
  const merged = React.useMemo(() => all.map(c => ({
    ...c,
    ...(overrides[c.key]?.data || {}),
  })), [all, overrides]);

  const fmtAgo = (iso) => {
    if (!iso) return "—";
    const d = (Date.now() - new Date(iso).getTime()) / 1000;
    if (d < 60) return "เมื่อกี้";
    if (d < 3600) return Math.round(d/60) + " นาทีที่แล้ว";
    if (d < 86400) return Math.round(d/3600) + " ชั่วโมงที่แล้ว";
    return Math.round(d/86400) + " วันที่แล้ว";
  };

  const startEdit = (c) => {
    // clone ลึก เพื่อแก้ไขโดยไม่กระทบของจริง
    const draft = JSON.parse(JSON.stringify(c));
    if (c.type === "spec" && !draft.subs) draft.subs = [];
    if (c.type === "spec" && !draft.tools) draft.tools = [];
    setEditing(draft);
    setEditingMeta({ key: c.key, type: c.type });
  };

  const saveEdit = async () => {
    if (!backend) { toast("บันทึกได้เมื่อเชื่อมฐานข้อมูลแล้ว"); return; }
    setBusy(true);
    try {
      // เก็บเฉพาะฟิลด์ที่เปลี่ยนแปลงได้ — name(short/full), desc, subs, tools
      const payload = {
        short: editing.short, full: editing.full, desc: editing.desc,
      };
      if (editingMeta.type === "spec") {
        payload.subs = editing.subs;
        payload.tools = editing.tools;
      }
      await window.PfRubrics.save(editingMeta.key, payload);
      toast("บันทึกรูบริกเรียบร้อย");
      setEditing(null); setEditingMeta(null);
      await load();
    } catch (e) { toast("บันทึกไม่สำเร็จ: " + (e.message||e)); }
    finally { setBusy(false); }
  };

  const resetToDefault = async () => {
    if (!backend) return;
    if (!confirm("กลับเป็นค่าเริ่มต้นของหลักสูตร? (การแก้ที่บันทึกไว้จะหาย)")) return;
    setBusy(true);
    try {
      await window.PfRubrics.reset(editingMeta.key);
      toast("กลับเป็นค่าเริ่มต้นแล้ว");
      setEditing(null); setEditingMeta(null);
      await load();
    } catch (e) { toast("รีเซ็ตไม่สำเร็จ: " + (e.message||e)); }
    finally { setBusy(false); }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(merged, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "pdshs-rubrics.json";
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page">
      <div className="row-between" style={{marginBottom:18}}>
        <div>
          <h2 className="mb-0" style={{fontSize:22}}>จัดการรูบริกสมรรถนะ</h2>
          <div className="muted small">10 สมรรถนะตามหลักสูตร — แก้ทับเฉพาะที่ต้องการได้</div>
        </div>
        <div className="row gap-2">
          <button className="btn btn-ghost btn-sm" onClick={exportJson}>⬇ ส่งออก JSON</button>
        </div>
      </div>
      <div className="card" style={{padding:0, overflow:"hidden"}}>
        <table className="table">
          <thead><tr><th>สมรรถนะ</th><th>ประเภท</th><th>จำนวนระดับ</th><th>สถานะ</th><th className="text-right">การจัดการ</th></tr></thead>
          <tbody>
            {merged.map(c => {
              const ov = overrides[c.key];
              return (
                <tr key={c.key}>
                  <td><b>{c.short}</b><div className="muted small">{c.full}</div></td>
                  <td>{c.type === "core" ? <Pill kind="blue">สมรรถนะหลัก</Pill> : <Pill kind="pink">สมรรถนะเฉพาะ</Pill>}</td>
                  <td className="num">{c.type === "spec" ? `${(c.subs||[]).length} หัวข้อย่อย × 5` : 5}</td>
                  <td>{ov ? <span className="muted">แก้ไขล่าสุด {fmtAgo(ov.updated_at)}</span> : <span className="muted">ค่าเริ่มต้น</span>}</td>
                  <td className="text-right">
                    <button className="btn btn-ghost btn-sm" onClick={()=>startEdit(c)}>ดู / แก้ไข</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <Modal title={`รูบริก: ${editing.short}`} onClose={()=>{ setEditing(null); setEditingMeta(null); }} width={820}
          footer={<>
            {overrides[editingMeta.key] && (
              <button className="btn btn-ghost" onClick={resetToDefault} disabled={busy} style={{marginRight:"auto",color:"#dc2626"}}>กลับค่าเริ่มต้น</button>
            )}
            <button className="btn btn-ghost" onClick={()=>{ setEditing(null); setEditingMeta(null); }}>ยกเลิก</button>
            <button className="btn btn-primary" onClick={saveEdit} disabled={busy}>{busy?"กำลังบันทึก…":"บันทึก"}</button>
          </>}>

          <div className="row gap-3" style={{marginBottom:10}}>
            {editingMeta.type === "core" ? <Pill kind="blue">สมรรถนะหลัก</Pill> : <Pill kind="pink">สมรรถนะเฉพาะวิชาเอก</Pill>}
            <span className="muted small mono">{editingMeta.key}</span>
          </div>

          <div className="field">
            <label>ชื่อย่อ (แสดงในตาราง/แท็ก)</label>
            <input className="input" value={editing.short} onChange={e=>setEditing(s=>({...s, short:e.target.value}))}/>
          </div>
          <div className="field">
            <label>ชื่อเต็ม</label>
            <input className="input" value={editing.full} onChange={e=>setEditing(s=>({...s, full:e.target.value}))}/>
          </div>
          <div className="field">
            <label>คำอธิบาย</label>
            <textarea className="textarea" rows={3} value={editing.desc} onChange={e=>setEditing(s=>({...s, desc:e.target.value}))}/>
          </div>

          {editingMeta.type === "spec" && (
            <>
              <div className="divider-h"></div>
              <h3>สมรรถนะย่อย ({(editing.subs||[]).length} หัวข้อ)</h3>
              <div className="muted small" style={{marginTop:-6,marginBottom:10}}>แต่ละหัวข้อมีเกณฑ์พฤติกรรมบ่งชี้ 5 ระดับ (เริ่มต้น → เชี่ยวชาญ)</div>
              {(editing.subs||[]).map((sub, si) => (
                <div key={si} className="card card-tight" style={{padding:14,marginBottom:12,border:"1px solid var(--line)"}}>
                  <div className="row gap-3" style={{alignItems:"center",marginBottom:10}}>
                    <span className="mono muted small">{sub.key}</span>
                    <input className="input" style={{flex:1}} value={sub.name}
                      onChange={e=>setEditing(s=>{ const c={...s, subs:[...s.subs]}; c.subs[si]={...c.subs[si], name:e.target.value}; return c; })}/>
                  </div>
                  {(sub.levels||[]).map((lv, li) => (
                    <div key={li} className="field" style={{marginBottom:8}}>
                      <label style={{color: LEVEL_NAMES[li]?.color, fontWeight:600}}>ระดับ {li+1} — {LEVEL_NAMES[li]?.label}</label>
                      <textarea className="textarea" rows={2} value={lv}
                        onChange={e=>setEditing(s=>{
                          const c={...s, subs:[...s.subs]};
                          c.subs[si]={...c.subs[si], levels:[...c.subs[si].levels]};
                          c.subs[si].levels[li]=e.target.value;
                          return c;
                        })}/>
                    </div>
                  ))}
                </div>
              ))}

              <div className="divider-h"></div>
              <h3>เครื่องมือ/ชิ้นงานสำหรับเก็บหลักฐาน</h3>
              {(editing.tools||[]).map((tool, ti) => (
                <div key={ti} className="row gap-2" style={{marginBottom:6}}>
                  <input className="input" style={{flex:1}} value={tool}
                    onChange={e=>setEditing(s=>{ const c={...s, tools:[...s.tools]}; c.tools[ti]=e.target.value; return c; })}/>
                  <button className="btn btn-ghost btn-sm" onClick={()=>setEditing(s=>({...s, tools:s.tools.filter((_,i)=>i!==ti)}))}>ลบ</button>
                </div>
              ))}
              <button className="btn btn-ghost btn-sm" onClick={()=>setEditing(s=>({...s, tools:[...(s.tools||[]),""]}))}>+ เพิ่มเครื่องมือ</button>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

/* ---------- Reports ---------- */
function AdminReports() {
  const backend = !!(window.PfStats && window.PF_SUPABASE_READY);
  const [rows, setRows] = React.useState(null);
  const [err, setErr] = React.useState("");
  React.useEffect(() => {
    if (!backend) { setRows([]); return; }
    window.PfStats.evidenceAll().then(setRows).catch(e => { setErr(e.message || String(e)); setRows([]); });
  }, [backend]);

  const r = React.useMemo(() => {
    if (!rows) return null;
    const now = Date.now(), DAY = 86400000;
    const sm = window.PfStats ? window.PfStats.summarize(rows) : { total: 0 };
    const active7 = new Set(rows.filter(x => now - new Date(x.created_at) < 7 * DAY).map(x => x.student_id)).size;
    // เวลารอประเมิน = ผลตรวจแรก − วันที่ส่ง
    const waits = [];
    rows.forEach(x => {
      const es = (x.evaluations || []).map(e => new Date(e.created_at)).sort((a, b) => a - b);
      if (es.length) waits.push((es[0] - new Date(x.created_at)) / DAY);
    });
    const avgWait = waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null;
    const d = new Date(); const monthStart = new Date(d.getFullYear(), d.getMonth(), 1);
    const thisMonth = rows.filter(x => new Date(x.created_at) >= monthStart).length;
    const comps = [...CORE_COMPETENCIES, ...SPEC_COMPETENCIES].map(c => ({
      c, n: rows.filter(x => [...(x.core_competencies || []), ...(x.spec_competencies || [])].includes(c.full)).length,
    }));
    // 6 เดือนล่าสุด
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const a = new Date(d.getFullYear(), d.getMonth() - i, 1), b = new Date(d.getFullYear(), d.getMonth() - i + 1, 1);
      months.push({ l: a.toLocaleDateString("th-TH", { month: "short" }), v: rows.filter(x => { const t = new Date(x.created_at); return t >= a && t < b; }).length });
    }
    // นักเรียนที่ยังไม่มีหลักฐาน/มีมากสุด
    const byStudent = {};
    rows.forEach(x => {
      const k = x.student_id; if (!byStudent[k]) byStudent[k] = { name: (x.student && x.student.name) || "—", grade: (x.student && x.student.grade) || "", n: 0, ok: 0 };
      byStudent[k].n++; if (x.status === "approved") byStudent[k].ok++;
    });
    const top = Object.values(byStudent).sort((a, b) => b.n - a.n).slice(0, 8);
    return { sm, active7, avgWait, thisMonth, comps, months, top };
  }, [rows]);

  const maxComp = r ? Math.max(1, ...r.comps.map(x => x.n)) : 1;
  return (
    <div className="page">
      <h2 style={{fontSize:22}}>รายงานและภาพรวม</h2>
      {err && <div className="card muted small" style={{color:"#dc2626"}}>โหลดข้อมูลไม่สำเร็จ: {err}</div>}

      <div className="stat-grid mt-3" style={{gridTemplateColumns:"repeat(4,1fr)"}}>
        <div className="stat stat-blue"><div className="num">{r && r.sm.avgScore != null ? r.sm.avgScore.toFixed(2) : "—"}</div><div className="lbl">คะแนนเฉลี่ยรวม (จากผลตรวจ {r ? r.sm.scoreCount : 0} ครั้ง)</div></div>
        <div className="stat stat-green"><div className="num">{r ? r.active7 : "—"}</div><div className="lbl">นักเรียนที่ส่งหลักฐาน 7 วันล่าสุด</div></div>
        <div className="stat stat-amber"><div className="num">{r && r.avgWait != null ? r.avgWait.toFixed(1) + " วัน" : "—"}</div><div className="lbl">เวลาเฉลี่ยรอประเมิน</div></div>
        <div className="stat stat-purple"><div className="num">{r ? r.thisMonth : "—"}</div><div className="lbl">หลักฐานที่ส่งเดือนนี้</div></div>
      </div>

      {!r ? <div className="card mt-5 muted" style={{padding:30,textAlign:"center"}}>กำลังโหลด…</div>
      : r.sm.total === 0 ? (
        <div className="card mt-5 muted" style={{padding:30,textAlign:"center"}}>
          รายงานจะแสดงเมื่อมีข้อมูลการใช้งานในระบบ (นักเรียนส่งหลักฐาน + อาจารย์ประเมิน)
        </div>
      ) : (<>
        <div className="two-col mt-5">
          <div className="card">
            <h3 style={{marginTop:0}}>หลักฐานที่ส่งรายเดือน</h3>
            <BarChart data={r.months.map(m => ({ ...m, v: m.v }))}/>
            <div className="muted small">สถานะทั้งหมด: ผ่าน {r.sm.approved} • รอตรวจ {r.sm.pending} • ต้องปรับปรุง {r.sm.revise}</div>
          </div>
          <div className="card">
            <h3 style={{marginTop:0}}>จำนวนหลักฐานตามสมรรถนะ</h3>
            {r.comps.map(({ c, n }) => (
              <div key={c.key} style={{margin:"6px 0"}}>
                <div className="row-between small"><span>{c.short}</span><b className="mono">{n}</b></div>
                <div style={{height:6, background:"var(--line)", borderRadius:4}}>
                  <div style={{width:`${n / maxComp * 100}%`, height:"100%", borderRadius:4, background:"var(--primary)"}}></div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="card mt-5">
          <h3 style={{marginTop:0}}>นักเรียนที่ส่งหลักฐานมากที่สุด</h3>
          <table className="table">
            <thead><tr><th>นักเรียน</th><th>ชั้น</th><th style={{textAlign:"right"}}>หลักฐาน</th><th style={{textAlign:"right"}}>ผ่านแล้ว</th></tr></thead>
            <tbody>{r.top.map((x, i) => (
              <tr key={i}><td>{x.name}</td><td>{x.grade || "—"}</td><td className="mono" style={{textAlign:"right"}}>{x.n}</td><td className="mono" style={{textAlign:"right"}}>{x.ok}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </>)}
    </div>
  );
}

/* ---------- Settings ---------- */
function AdminSettings({ toast, onLogout }) {
  const me = window.pfCurrentUser || {};
  const backend = !!(window.PfSettings && window.PF_SUPABASE_READY);
  const S = window.PF_SETTINGS || {};
  const [cfg, setCfg] = React.useState({
    semester: S.current_term || "",
    schoolName: S.school_name || "",
    primary: S.primary_color || "#2f6bff",
  });
  const [busy, setBusy] = React.useState(false);
  const set = (k, v) => setCfg(c => ({ ...c, [k]: v }));
  React.useEffect(() => {
    if (!backend) return;
    window.PfSettings.load().then(s => s && setCfg({
      semester: s.current_term || "", schoolName: s.school_name || "", primary: s.primary_color || "#2f6bff",
    })).catch(() => {});
  }, [backend]);
  // ตัวเลือกภาคเรียน: ปีปัจจุบัน ±1
  const by = new Date().getFullYear() + 543;
  const termOpts = [];
  [by - 1, by, by + 1].forEach(y => ["1", "2"].forEach(t => termOpts.push(`${t}/${y}`)));
  if (cfg.semester && !termOpts.includes(cfg.semester)) termOpts.push(cfg.semester);
  const saveCfg = async () => {
    if (!backend) { toast("บันทึกได้เมื่อเชื่อมฐานข้อมูลแล้ว"); return; }
    if (!cfg.schoolName.trim()) { toast("กรุณากรอกชื่อสถานศึกษา"); return; }
    const values = { school_name: cfg.schoolName.trim(), current_term: cfg.semester || null, primary_color: cfg.primary };
    setBusy(true);
    try {
      await window.PfSettings.save(values);
      window.applySettingsToPage(values);
      toast("บันทึกการตั้งค่าเรียบร้อย");
    } catch (e) { toast("บันทึกไม่สำเร็จ: " + (e.message || e) + " — ได้รัน migration 20261212 แล้วหรือยัง"); }
    finally { setBusy(false); }
  };
  return (
    <div className="page">
      <h2 style={{fontSize:22}}>ตั้งค่าระบบ</h2>

      <div className="profile-grid">
        <div className="card">
          <h3>ข้อมูลผู้ดูแล</h3>
          <div className="row gap-3" style={{alignItems:"center"}}>
            <div className="avatar-lg" style={{background:"linear-gradient(135deg,#fda4af,#fb7185)", width:72, height:72, fontSize:34}}>🛡️</div>
            <div>
              <div style={{fontWeight:600, fontSize:17}}>{me.name || "ผู้ดูแลระบบ"}</div>
              <div className="muted small">{me.email || "—"}</div>
              <div className="muted small mono">{me.id ? me.id.slice(0,8) : "—"}</div>
            </div>
          </div>
          <button className="btn btn-danger btn-block mt-5" onClick={onLogout}>ออกจากระบบ</button>
          <ChangePasswordCard toast={toast}/>
        </div>

        <div className="card">
          <h3>การตั้งค่าทั่วไป</h3>
          <div className="field"><label>ชื่อสถานศึกษา</label>
            <input className="input" value={cfg.schoolName} onChange={e=>set("schoolName", e.target.value)}/></div>
          <div className="field"><label>ภาคเรียนปัจจุบัน</label>
            <select className="select" value={cfg.semester} onChange={e=>set("semester", e.target.value)}>
              <option value="">อัตโนมัติตามวันที่ ({(() => { const m = new Date().getMonth(); return (m>=4&&m<=9?"1":"2") + "/" + by; })()})</option>
              {termOpts.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <div className="muted small" style={{marginTop:4}}>ใช้เป็นค่าเริ่มต้นของการประเมินตนเอง/ผู้ปกครอง/อาจารย์รายเทอม</div></div>
          <div className="field"><label>สีหลักของระบบ</label>
            <div className="row gap-2">
              {["#2f6bff","#0ea5e9","#10b981","#8b5cf6","#ec4899"].map(c => (
                <button key={c} onClick={()=>set("primary", c)} aria-label={c}
                  style={{width:34, height:34, borderRadius:8, background:c, border: cfg.primary===c ? "2px solid #0f172a":"2px solid transparent"}}></button>
              ))}
            </div>
          </div>
          <button className="btn btn-primary mt-3" onClick={saveCfg} disabled={busy}>{busy ? "กำลังบันทึก…" : "บันทึกการตั้งค่า"}</button>
        </div>
      </div>

      <AdminEnglishExamTypes toast={toast}/>
    </div>
  );
}

/* ---------- ตั้งค่าประเภทข้อสอบภาษาอังกฤษ ---------- */
function AdminEnglishExamTypes({ toast }) {
  const backend = !!(window.PfEnglishExamTypes && window.PF_SUPABASE_READY);
  const [rows, setRows] = React.useState([]);
  const [loading, setLoading] = React.useState(backend);
  const [ready, setReady] = React.useState(true); // false = ยังไม่ได้รัน migration
  const [edit, setEdit] = React.useState(null);    // { isNew, key, label, max, step, hint, student_editable, active, sort }
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!backend) { setLoading(false); return; }
    setLoading(true);
    try {
      const data = await window.PfEnglishExamTypes.list();
      setRows(data || []); setReady(true);
      await window.applyEnglishExamTypes();
    } catch (e) { setReady(false); }
    finally { setLoading(false); }
  }, [backend]);
  React.useEffect(() => { load(); }, [load]);

  const save = async (t, msg) => {
    setBusy(true);
    try { await window.PfEnglishExamTypes.save(t); toast(msg || "บันทึกเรียบร้อย"); await load(); return true; }
    catch (e) { toast("บันทึกไม่สำเร็จ: " + (e.message || e)); return false; }
    finally { setBusy(false); }
  };
  const toggle = (t, field) => save({ ...t, [field]: !t[field] },
    field === "student_editable"
      ? (!t.student_editable ? `เปิดให้นักเรียนกรอก ${t.label} แล้ว` : `ปิดไม่ให้นักเรียนกรอก ${t.label} แล้ว`)
      : (!t.active ? `เปิดใช้งาน ${t.label} แล้ว` : `ปิดใช้งาน ${t.label} แล้ว`));

  const submitEdit = async () => {
    const t = edit;
    const key = (t.key || "").trim().toLowerCase();
    if (!t.label.trim()) { toast("กรอกชื่อข้อสอบ"); return; }
    if (!/^[a-z0-9_-]+$/.test(key)) { toast("รหัสใช้ได้เฉพาะ a-z 0-9 _ -"); return; }
    if (t.isNew && rows.some(r => r.key === key)) { toast("รหัสนี้มีอยู่แล้ว"); return; }
    if (!(+t.max > 0)) { toast("คะแนนเต็มต้องมากกว่า 0"); return; }
    if (!(+t.step > 0)) { toast("ขั้นคะแนนต้องมากกว่า 0"); return; }
    const ok = await save({ ...t, key, label: t.label.trim() }, t.isNew ? `เพิ่ม ${t.label.trim()} แล้ว` : "บันทึกเรียบร้อย");
    if (ok) setEdit(null);
  };
  const remove = async (t) => {
    if (!window.confirm(`ลบประเภทข้อสอบ "${t.label}"?`)) return;
    setBusy(true);
    try { await window.PfEnglishExamTypes.remove(t.key); toast(`ลบ ${t.label} แล้ว`); await load(); }
    catch (e) { toast(e.message || String(e)); }
    finally { setBusy(false); }
  };
  const openNew = () => setEdit({ isNew:true, key:"", label:"", max:100, step:1, hint:"", student_editable:true, active:true,
    sort: (rows.reduce((m, r) => Math.max(m, r.sort || 0), 0) + 1) });

  if (!backend) return null;
  const Switch = ({ on, onClick, label }) => (
    <button type="button" className="btn btn-sm" disabled={busy} onClick={onClick} title={label}
      style={{minWidth:84, background: on ? "#dcfce7" : "var(--bg-soft)", color: on ? "#15803d" : "var(--ink-3, #64748b)", border:"1px solid var(--line)"}}>
      {on ? "✓ เปิด" : "ปิด"}
    </button>
  );

  return (
    <div className="card mt-5" style={{padding:0, overflow:"hidden"}}>
      <div className="row-between" style={{padding:"18px 20px 10px", flexWrap:"wrap", gap:10}}>
        <div>
          <h3 style={{margin:0}}>🎓 ข้อสอบภาษาอังกฤษที่ให้กรอก</h3>
          <div className="muted small">กำหนดประเภทข้อสอบ ช่วงคะแนน และเลือกว่านักเรียนกรอกคะแนนเองได้หรือไม่ — หน้าของนักเรียนจะแสดงตามนี้</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={openNew} disabled={!ready}><Icons.plus/> เพิ่มประเภทข้อสอบ</button>
      </div>
      {!ready ? (
        <div className="muted small" style={{padding:"0 20px 20px"}}>
          ยังไม่ได้ตั้งค่าฐานข้อมูล — รัน <span className="mono">migrations/20261210_english_exam_types.sql</span> ใน Supabase SQL Editor ก่อน
        </div>
      ) : (
      <table className="table">
        <thead><tr><th>ชื่อข้อสอบ</th><th>รหัส</th><th>คะแนนเต็ม</th><th>ขั้นคะแนน</th><th>นักเรียนกรอกเอง</th><th>ใช้งาน</th><th className="text-right">จัดการ</th></tr></thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={7} className="muted" style={{padding:20, textAlign:"center"}}>กำลังโหลด…</td></tr>
          ) : rows.length === 0 ? (
            <tr><td colSpan={7} className="muted" style={{padding:20, textAlign:"center"}}>ยังไม่มีประเภทข้อสอบ</td></tr>
          ) : rows.map(t => (
            <tr key={t.key} style={{opacity: t.active ? 1 : .55}}>
              <td><b>{t.label}</b>{t.hint ? <div className="muted small">{t.hint}</div> : null}</td>
              <td className="mono small">{t.key}</td>
              <td className="mono">{Number(t.max)}</td>
              <td className="mono">{Number(t.step)}</td>
              <td><Switch on={t.student_editable} onClick={()=>toggle(t, "student_editable")} label="ให้นักเรียนกรอกคะแนนประเภทนี้เอง"/></td>
              <td><Switch on={t.active} onClick={()=>toggle(t, "active")} label="แสดงเป็นตัวเลือกตอนเพิ่มผลสอบ"/></td>
              <td className="text-right">
                <div className="row gap-2" style={{justifyContent:"flex-end"}}>
                  <button className="btn btn-ghost btn-sm" onClick={()=>setEdit({ ...t, isNew:false, hint:t.hint || "" })}>แก้ไข</button>
                  <button className="btn btn-ghost btn-sm" style={{color:"#dc2626"}} onClick={()=>remove(t)} disabled={busy}>ลบ</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      )}

      {edit && (
        <Modal title={edit.isNew ? "เพิ่มประเภทข้อสอบ" : `แก้ไข ${edit.label}`} onClose={()=>setEdit(null)} width={520}
          footer={<>
            <button className="btn btn-ghost" onClick={()=>setEdit(null)}>ยกเลิก</button>
            <button className="btn btn-primary" onClick={submitEdit} disabled={busy}>{busy ? "กำลังบันทึก…" : "บันทึก"}</button>
          </>}>
          <div className="row gap-4">
            <div className="field" style={{flex:2}}><label>ชื่อข้อสอบ</label>
              <input className="input" value={edit.label} onChange={e=>setEdit(s=>({ ...s, label:e.target.value }))} placeholder="เช่น TOEIC"/></div>
            <div className="field" style={{flex:1}}><label>รหัส (อังกฤษ)</label>
              <input className="input mono" value={edit.key} disabled={!edit.isNew}
                onChange={e=>setEdit(s=>({ ...s, key:e.target.value }))} placeholder="toeic"/></div>
          </div>
          <div className="row gap-4">
            <div className="field" style={{flex:1}}><label>คะแนนเต็ม</label>
              <input className="input mono" type="number" min="0" value={edit.max} onChange={e=>setEdit(s=>({ ...s, max:e.target.value }))}/></div>
            <div className="field" style={{flex:1}}><label>ขั้นคะแนน</label>
              <input className="input mono" type="number" min="0" step="any" value={edit.step} onChange={e=>setEdit(s=>({ ...s, step:e.target.value }))}/></div>
            <div className="field" style={{flex:1}}><label>ลำดับ</label>
              <input className="input mono" type="number" value={edit.sort} onChange={e=>setEdit(s=>({ ...s, sort:e.target.value }))}/></div>
          </div>
          <div className="field"><label>คำอธิบายช่วงคะแนน</label>
            <input className="input" value={edit.hint} onChange={e=>setEdit(s=>({ ...s, hint:e.target.value }))} placeholder="เช่น 10–990"/></div>
          <label className="checkbox-row"><input type="checkbox" checked={edit.student_editable} onChange={e=>setEdit(s=>({ ...s, student_editable:e.target.checked }))}/><span>ให้นักเรียนกรอกคะแนนเอง</span></label>
          <label className="checkbox-row"><input type="checkbox" checked={edit.active} onChange={e=>setEdit(s=>({ ...s, active:e.target.checked }))}/><span>เปิดใช้งาน</span></label>
          {!edit.isNew && <div className="muted small mt-2">รหัสแก้ไม่ได้หลังสร้าง (คะแนนเดิมผูกกับรหัสนี้)</div>}
        </Modal>
      )}
    </div>
  );
}


window.ADMIN_NAV = ADMIN_NAV;
Object.assign(window, {
  AdminHome, AdminUsers, AdminActivities, AdminRubrics, AdminReports, AdminSettings,
});
