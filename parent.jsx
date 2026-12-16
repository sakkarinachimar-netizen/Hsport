/* parent.jsx — Parent (ผู้ปกครอง) role pages
   ผู้ปกครอง 1 คนผูกกับนักเรียนได้หลายคน (ตาราง parent_students)
   ดูข้อมูลของบุตรหลานแบบอ่านอย่างเดียว + ประเมินสมรรถนะรายภาคเรียน (parent_assessments) */

const PARENT_NAV = [
  { key: "p-home",      label: "หน้าแรก" },
  { key: "p-assess",    label: "ประเมินสมรรถนะ" },
  { key: "p-portfolio", label: "ผลงานและผลการเรียน" },
  { key: "p-profile",   label: "โปรไฟล์" },
];

const PARENT_CHILD_KEY = "pf.parent.child";

/* โหลดรายชื่อบุตรหลาน + จำคนที่เลือกไว้ (ใช้ร่วมทุกหน้าของผู้ปกครอง) */
function useMyChildren(toast) {
  const me = window.pfCurrentUser;
  const backend = !!(window.PfParents && window.PF_SUPABASE_READY && me);
  const [children, setChildren] = React.useState([]);
  const [loading, setLoading] = React.useState(backend);
  const [childId, setChildIdState] = React.useState(() => {
    try { return localStorage.getItem(PARENT_CHILD_KEY) || ""; } catch (e) { return ""; }
  });
  const setChildId = (id) => {
    setChildIdState(id);
    try { localStorage.setItem(PARENT_CHILD_KEY, id); } catch (e) { /* ignore */ }
  };

  React.useEffect(() => {
    if (!backend) { setLoading(false); return; }
    let alive = true;
    window.PfParents.myChildren(me.id)
      .then(rows => { if (alive) setChildren(rows || []); })
      .catch(e => toast && toast("โหลดข้อมูลบุตรหลานไม่สำเร็จ: " + (e.message || e)))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [backend]);

  const link = children.find(c => c.student.id === childId) || children[0] || null;
  return { backend, loading, children, link, child: link ? link.student : null, setChildId };
}

function ChildPicker({ children, child, onPick }) {
  if (children.length <= 1) return null;
  return (
    <div className="field" style={{margin:0}}>
      <label className="small muted">บุตรหลาน</label>
      <select className="select" value={child ? child.id : ""} onChange={e=>onPick(e.target.value)} style={{minWidth:200}}>
        {children.map(c => (
          <option key={c.student.id} value={c.student.id}>{c.student.name}{c.student.grade ? ` (${c.student.grade})` : ""}</option>
        ))}
      </select>
    </div>
  );
}

function NoChildCard({ loading }) {
  return (
    <div className="card muted" style={{textAlign:"center", padding:40}}>
      {loading ? "กำลังโหลด…" : <>ยังไม่ได้ผูกบัญชีกับนักเรียน<br/><span className="small">กรุณาติดต่อผู้ดูแลระบบของโรงเรียนเพื่อเชื่อมบัญชีกับบุตรหลาน</span></>}
    </div>
  );
}

const ALL_COMPS = () => [...CORE_COMPETENCIES, ...SPEC_COMPETENCIES];

/* ---------- Home ---------- */
function ParentHome({ go, toast }) {
  const { loading, children, child, setChildId } = useMyChildren(toast);
  const [levels, setLevels] = React.useState({});
  const [sources, setSources] = React.useState({ self:null, teacher:null, parent:null });
  const term = currentTermGuess();

  React.useEffect(() => {
    if (!child) return;
    let alive = true;
    setLevels({}); setSources({ self:null, teacher:null, parent:null });
    window.computeMyLevels(child.id).then(l => { if (alive) setLevels(l || {}); });
    Promise.all([
      window.PfSelfAssessments.get(child.id, term).catch(() => null),
      window.PfTermEvaluations.get(child.id, term).catch(() => null),
      window.PfParentAssessments.get(window.pfCurrentUser.id, child.id, term).catch(() => null),
    ]).then(([self, teacher, parent]) => { if (alive) setSources({ self, teacher, parent }); });
    return () => { alive = false; };
  }, [child && child.id]);

  const comps = ALL_COMPS();
  const cell = (row, key) => {
    const v = row && row.levels && row.levels[key];
    return v ? <b>{v}</b> : <span className="muted">—</span>;
  };

  return (
    <div className="page">
      <div className="hero">
        <div className="avatar">👪</div>
        <div>
          <h1>สวัสดี {(window.pfCurrentUser||{}).name || "ผู้ปกครอง"}</h1>
          <p>{child ? `ติดตามพัฒนาการของ ${child.name}${child.grade ? " • ชั้น " + child.grade : ""}` : "โรงเรียนสาธิตมหาวิทยาลัยศรีนครินทรวิโรฒ ปทุมวัน"}</p>
          <a>ดูผลงาน ผลการเรียน และร่วมประเมินสมรรถนะของบุตรหลาน</a>
        </div>
      </div>

      {children.length > 1 && (
        <div className="row-between mt-5" style={{flexWrap:"wrap", gap:10}}>
          <div/>
          <ChildPicker children={children} child={child} onPick={setChildId}/>
        </div>
      )}

      {!child ? <div className="mt-5"><NoChildCard loading={loading}/></div> : (
        <>
          {!sources.parent && (
            <div className="tip-box mt-5 row-between" style={{flexWrap:"wrap", gap:10}}>
              <div>
                <div className="h">ยังไม่ได้ประเมินสมรรถนะของภาคเรียน {term}</div>
                <div>ใช้เวลาประมาณ 5 นาที ประเมินจากพฤติกรรมที่เห็นที่บ้าน</div>
              </div>
              <button className="btn btn-primary btn-sm" onClick={()=>go("p-assess")}>ประเมินตอนนี้</button>
            </div>
          )}

          <div className="two-col mt-5">
            <div className="card">
              <h2>ระดับสมรรถนะโดยรวม</h2>
              <div className="muted small" style={{margin:"-6px 0 10px"}}>เฉลี่ยจากผลงาน การประเมินตนเอง อาจารย์ และผู้ปกครอง</div>
              <div className="radar-wrap">
                <RadarChart labels={comps.map(c=>c.short)} values={comps.map(c=>levels[c.key] || 0)} max={5} size={340}/>
              </div>
            </div>

            <div className="card" style={{padding:0, overflow:"hidden"}}>
              <div style={{padding:"18px 20px 6px"}}>
                <h2 style={{margin:0}}>เปรียบเทียบผลประเมิน ภาคเรียน {term}</h2>
                <div className="muted small">ระดับ 1–5 จากแต่ละมุมมอง</div>
              </div>
              <table className="table">
                <thead><tr><th>สมรรถนะ</th><th className="text-right">นักเรียน</th><th className="text-right">อาจารย์</th><th className="text-right">ผู้ปกครอง</th></tr></thead>
                <tbody>
                  {comps.map(c => (
                    <tr key={c.key}>
                      <td>{c.short}</td>
                      <td className="text-right">{cell(sources.self, c.key)}</td>
                      <td className="text-right">{cell(sources.teacher, c.key)}</td>
                      <td className="text-right">{cell(sources.parent, c.key)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {sources.teacher && sources.teacher.comment && (
                <div className="tip-box" style={{margin:16}}>
                  <div className="h">ความเห็นของอาจารย์{sources.teacher.evaluator ? ` (${sources.teacher.evaluator.name})` : ""}</div>
                  <div>{sources.teacher.comment}</div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Assess ---------- */
function ParentAssess({ toast }) {
  const { loading: kidsLoading, children, link, child, setChildId } = useMyChildren(toast);
  const [term, setTerm] = React.useState(currentTermGuess());
  const [lv, setLv] = React.useState({});
  const [note, setNote] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [savedAt, setSavedAt] = React.useState(null);

  React.useEffect(() => {
    if (!child || !term.trim()) return;
    let alive = true;
    setLoading(true);
    window.PfParentAssessments.get(window.pfCurrentUser.id, child.id, term.trim())
      .then(row => {
        if (!alive) return;
        setLv((row && row.levels) || {});
        setNote((row && row.note) || "");
        setSavedAt(row ? row.updated_at : null);
      })
      .catch(e => toast("โหลดข้อมูลไม่สำเร็จ: " + (e.message || e)))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [child && child.id, term]);

  const comps = ALL_COMPS();
  const done = comps.filter(c => lv[c.key]).length;

  const save = async () => {
    if (!term.trim()) { toast("กรุณาระบุภาคเรียน"); return; }
    if (done < comps.length && !window.confirm(`ประเมินแล้ว ${done}/${comps.length} ข้อ — บันทึกเท่าที่ทำไว้ก่อนใช่ไหม?`)) return;
    setBusy(true);
    try {
      const row = await window.PfParentAssessments.save({
        parentId: window.pfCurrentUser.id, studentId: child.id,
        term: term.trim(), levels: lv, note,
      });
      setSavedAt(row && row.updated_at);
      toast("บันทึกการประเมินเรียบร้อย ขอบคุณครับ/ค่ะ");
    } catch (e) { toast("บันทึกไม่สำเร็จ: " + (e.message || e)); }
    finally { setBusy(false); }
  };

  const section = (title, list) => (
    <>
      <div className="muted small mt-4" style={{marginBottom:6}}>{title}</div>
      {list.map(c => (
        <div key={c.key} style={{padding:"4px 0", borderBottom:"1px dashed var(--line)"}}>
          <LevelPickerRow label={c.short} value={lv[c.key] || 0} onChange={v=>setLv(s=>({ ...s, [c.key]: v }))}/>
          {c.desc && <div className="muted small" style={{margin:"-2px 0 6px"}}>{c.desc}</div>}
        </div>
      ))}
    </>
  );

  return (
    <div className="page">
      <div className="row-between" style={{marginBottom:18, flexWrap:"wrap", gap:10}}>
        <div>
          <h2 className="mb-0" style={{fontSize:22}}>ประเมินสมรรถนะของบุตรหลาน</h2>
          <div className="muted small">{child ? `${child.name}${link && link.relation ? " • ประเมินในฐานะ" + link.relation : ""}` : "—"}</div>
        </div>
        <div className="row gap-2" style={{alignItems:"flex-end", flexWrap:"wrap"}}>
          <ChildPicker children={children} child={child} onPick={setChildId}/>
          <div className="field" style={{margin:0}}>
            <label className="small muted">ภาคเรียน</label>
            <input className="input mono" style={{width:120}} value={term} onChange={e=>setTerm(e.target.value)} placeholder="เช่น 2/2569"/>
          </div>
        </div>
      </div>

      {!child ? <NoChildCard loading={kidsLoading}/> : loading ? (
        <div className="card muted" style={{textAlign:"center", padding:40}}>กำลังโหลด…</div>
      ) : (
        <div className="two-col">
          <div className="card">
            <h3 style={{marginTop:0}}>ประเมินจากพฤติกรรมที่เห็นที่บ้าน</h3>
            <div className="muted small">เลือกระดับ 1–5 ที่ใกล้เคียงกับบุตรหลานมากที่สุดในภาคเรียนนี้</div>
            {section("สมรรถนะหลัก", CORE_COMPETENCIES)}
            {section("สมรรถนะเฉพาะวิชาเอก", SPEC_COMPETENCIES)}
            <div className="field mt-4">
              <label>ความเห็นเพิ่มเติม (ถ้ามี)</label>
              <textarea className="textarea" value={note} onChange={e=>setNote(e.target.value)}
                placeholder="เช่น สิ่งที่เห็นพัฒนาการชัดเจน หรือเรื่องที่อยากให้โรงเรียนช่วยส่งเสริม"/>
            </div>
            <button className="btn btn-primary btn-block mt-3" onClick={save} disabled={busy}>
              {busy ? "กำลังบันทึก…" : `บันทึกการประเมิน (${done}/${comps.length})`}
            </button>
            {savedAt && <div className="muted small mt-3" style={{textAlign:"center"}}>บันทึกล่าสุด {new Date(savedAt).toLocaleString("th-TH")}</div>}
          </div>

          <div className="card">
            <h3 style={{marginTop:0}}>ความหมายของแต่ละระดับ</h3>
            {LEVEL_NAMES.map(l => (
              <div key={l.n} className="row gap-2" style={{padding:"6px 0"}}>
                <span className="btn btn-sm" style={{background:l.color, color:"#fff", minWidth:36, cursor:"default"}}>{l.n}</span>
                <span>{l.label}</span>
              </div>
            ))}
            <div className="tip-box mt-4">
              <div className="h">ข้อแนะนำ</div>
              <div>ไม่มีคำตอบถูกหรือผิด ประเมินตามที่เห็นจริง ผลประเมินจะนำไปเฉลี่ยร่วมกับการประเมินของนักเรียนและอาจารย์ เพื่อดูพัฒนาการรอบด้าน</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Portfolio + grades (read-only) ---------- */
function ParentPortfolio({ toast }) {
  const { loading: kidsLoading, children, child, setChildId } = useMyChildren(toast);
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!child) return;
    let alive = true;
    setLoading(true);
    window.PfEvidence.listMine(child.id)
      .then(rows => { if (alive) setItems((rows || []).map(mapEvidenceRow)); })
      .catch(e => toast("โหลดผลงานไม่สำเร็จ: " + (e.message || e)))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [child && child.id]);

  return (
    <div className="page">
      <div className="row-between" style={{marginBottom:18, flexWrap:"wrap", gap:10}}>
        <div>
          <h2 className="mb-0" style={{fontSize:22}}>ผลงานและผลการเรียน</h2>
          <div className="muted small">{child ? child.name : "—"} • ดูได้อย่างเดียว</div>
        </div>
        <ChildPicker children={children} child={child} onPick={setChildId}/>
      </div>

      {!child ? <NoChildCard loading={kidsLoading}/> : (
        <>
          <div className="card">
            <h3 style={{marginTop:0}}>แฟ้มสะสมผลงาน ({items.length})</h3>
            {loading ? <div className="muted">กำลังโหลด…</div>
              : items.length === 0 ? <div className="muted" style={{padding:"16px 0"}}>ยังไม่มีผลงาน</div>
              : (
              <div style={{display:"flex", flexDirection:"column", gap:10}}>
                {items.map(p => (
                  <div key={p.id} style={{padding:"10px 14px", background:"var(--bg-soft)", borderRadius:10}}>
                    <div className="row-between" style={{gap:10, flexWrap:"wrap"}}>
                      <b>{p.title}</b>
                      <Pill kind={p.status.kind}>{p.status.label}</Pill>
                    </div>
                    <div className="muted small">{p.date}{p.score != null ? ` • คะแนน ${p.score}` : ""}</div>
                    {p.tags.length > 0 && (
                      <div className="row gap-2 mt-2" style={{flexWrap:"wrap"}}>
                        {p.tags.map((t, i) => <Pill key={i} kind={t.k}>{t.l}</Pill>)}
                      </div>
                    )}
                    {p.desc && <div className="small mt-2">{p.desc}</div>}
                    {p.driveLinks.filter(Boolean).length > 0 && (
                      <div className="small mt-2">
                        {p.driveLinks.filter(Boolean).map((l, i) => (
                          <a key={i} href={l.openUrl || l.originalUrl} target="_blank" rel="noopener" style={{marginRight:12}}>{l.icon || "📎"} {l.label || "ไฟล์แนบ"}</a>
                        ))}
                      </div>
                    )}
                    <div className="muted small mt-2">{p.note}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="two-col mt-5">
            <StudentGradesCard studentId={child.id} toast={toast} readOnly/>
            <StudentEnglishExamsCard studentId={child.id} toast={toast} readOnly/>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Profile ---------- */
function ParentProfile({ toast, onLogout }) {
  const me = window.pfCurrentUser || {};
  const { loading, children } = useMyChildren(toast);
  return (
    <div className="page">
      <h2 style={{fontSize:22}}>โปรไฟล์ผู้ปกครอง</h2>
      <div className="two-col">
        <div className="card">
          <div className="row gap-4" style={{alignItems:"center"}}>
            <Avatar emoji="👪" size={64}/>
            <div>
              <div style={{fontSize:18, fontWeight:600}}>{me.name || "—"}</div>
              <div className="muted small">{me.email || ""}</div>
            </div>
          </div>
          <div className="divider-h"></div>
          <h3 style={{marginTop:0}}>บุตรหลานที่เชื่อมบัญชี</h3>
          {loading ? <div className="muted">กำลังโหลด…</div>
            : children.length === 0 ? <div className="muted">ยังไม่ได้ผูกบัญชี — ติดต่อผู้ดูแลระบบ</div>
            : children.map(c => (
              <div key={c.id} className="row-between" style={{padding:"8px 12px", background:"var(--bg-soft)", borderRadius:8, marginBottom:8}}>
                <div className="row gap-2" style={{alignItems:"center"}}>
                <StudentPhoto user={c.student} size={40}/>
                <div>
                  <b>{c.student.name}</b>
                  <div className="muted small">{c.student.student_code || "—"}{c.student.grade ? " • " + c.student.grade : ""}{c.student.advisor_name ? " • ที่ปรึกษา " + c.student.advisor_name : ""}</div>
                </div>
                </div>
                {c.relation && <Pill kind="blue">{c.relation}</Pill>}
              </div>
            ))}
          <button className="btn btn-ghost mt-4" onClick={onLogout}>ออกจากระบบ</button>
        </div>
        <ChangePasswordCard toast={toast}/>
      </div>
    </div>
  );
}

/* ---------- ลิงก์กลาง: ผู้ปกครองประเมินโดยไม่ต้องมีบัญชี (/?parent) ---------- */
const PL_RELATIONS = ["บิดา", "มารดา", "ผู้ปกครอง"];
function ParentLinkPage() {
  const [toast, toastNode] = useToast();
  const qs = new URLSearchParams(location.search);
  const [sid, setSid] = React.useState(qs.get("id") || "");
  const [pcode, setPcode] = React.useState("");
  const [info, setInfo] = React.useState(null);     // { name, grade, term, existing[] }
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [relation, setRelation] = React.useState("");
  const [name, setName] = React.useState("");
  const [lv, setLv] = React.useState({});
  const [note, setNote] = React.useState("");
  const [done, setDone] = React.useState(null);     // { updated_at }
  const comps = [...CORE_COMPETENCIES, ...SPEC_COMPETENCIES];
  const errMsg = (e) => {
    const m = (e && (e.message || e.details)) || String(e);
    return /fetch|network|Failed/i.test(m) ? "เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่อีกครั้ง" : m;
  };

  const open = async (e) => {
    e && e.preventDefault();
    setErr("");
    if (!sid.trim() || !pcode.trim()) { setErr("กรุณากรอกให้ครบทั้งสองช่อง"); return; }
    setBusy(true);
    try {
      const d = await window.PfParentLink.open(sid.trim(), pcode.trim());
      setInfo(d); setDone(null);
    } catch (e2) { setErr(errMsg(e2)); }
    setBusy(false);
  };
  const pickRelation = (r) => {
    setRelation(r);
    const ex = ((info && info.existing) || []).find(x => x.relation === r);
    setLv((ex && ex.levels) || {}); setNote((ex && ex.note) || ""); setName((ex && ex.evaluator_name) || "");
  };
  const count = comps.filter(c => lv[c.key]).length;
  const save = async () => {
    if (!relation) { toast("กรุณาเลือกว่าท่านเป็นบิดา มารดา หรือผู้ปกครอง"); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (count === 0) { toast("กรุณาประเมินอย่างน้อย 1 ข้อ"); return; }
    if (count < comps.length && !window.confirm(`ประเมินแล้ว ${count}/${comps.length} ข้อ — ส่งเท่าที่ทำไว้ใช่ไหม?`)) return;
    setBusy(true);
    try {
      const r = await window.PfParentLink.save({ studentCode: sid.trim(), parentCode: pcode.trim(), relation, name, levels: lv, note });
      const ex = (info.existing || []).filter(x => x.relation !== relation);
      setInfo({ ...info, existing: [...ex, { relation, evaluator_name: name, levels: lv, note, updated_at: r.updated_at }] });
      setDone(r); window.scrollTo({ top: 0 });
    } catch (e2) { toast("ส่งไม่สำเร็จ: " + errMsg(e2)); }
    setBusy(false);
  };

  const shell = (children, wide) => (
    <div className="login-shell" style={{alignItems: wide ? "flex-start" : undefined, padding: wide ? "20px 12px" : undefined}}>
      <div className="login-card" style={wide ? {maxWidth:680, width:"100%", textAlign:"left"} : null}>{children}</div>
      {toastNode}
    </div>
  );

  if (!info) return shell(<>
    <div className="logo"><BrandMark size={84}/></div>
    <h1 style={{fontSize:24}}>แบบประเมินสมรรถนะนักเรียน<br/>สำหรับผู้ปกครอง</h1>
    <div className="desc">วิชาเอกวิทยาศาสตร์สุขภาพ • ไม่ต้องสมัครสมาชิก</div>
    <form onSubmit={open} style={{textAlign:"left"}}>
      <div className="field"><label>เลขประจำตัวนักเรียน</label>
        <input className="input mono" inputMode="numeric" placeholder="เช่น 21285" value={sid} onChange={e=>setSid(e.target.value)} autoComplete="off"/></div>
      <div className="field"><label>รหัสผู้ปกครอง (6 ตัว)</label>
        <input className="input mono" placeholder="เช่น K7Q4MP" value={pcode} maxLength={12} autoCapitalize="characters" autoComplete="off"
          style={{letterSpacing:3, textTransform:"uppercase"}} onChange={e=>setPcode(e.target.value)}/></div>
      {err && <div style={{margin:"4px 0 10px", fontSize:14, color:"#dc2626"}}>{err}</div>}
      <button className="login-submit" type="submit" disabled={busy}>{busy ? "กำลังตรวจสอบ…" : "ถัดไป"}</button>
    </form>
    <div className="muted small" style={{marginTop:14}}>รหัสผู้ปกครองอยู่ในอีเมลที่โรงเรียนส่งถึงนักเรียน หากไม่ได้รับกรุณาติดต่ออาจารย์ที่ปรึกษา</div>
  </>);

  const head = (
    <div className="row gap-4" style={{alignItems:"center", marginBottom:14}}>
      {info.photo
        ? <img src={info.photo} alt="" style={{width:72, height:72, borderRadius:"50%", objectFit:"cover", flexShrink:0, border:"3px solid #fff", boxShadow:"0 2px 8px rgba(0,0,0,.12)"}}/>
        : <BrandMark size={48}/>}
      <div>
        <div style={{fontSize:20, fontWeight:700}}>{info.name}</div>
        <div className="muted small">{info.grade ? "ชั้น " + info.grade + " • " : ""}ภาคเรียนที่ {info.term}</div>
      </div>
    </div>
  );

  if (done) return shell(<>
    {head}
    <div style={{textAlign:"center", padding:"20px 0"}}>
      <div style={{fontSize:48}}>✅</div>
      <h2 style={{margin:"8px 0"}}>ส่งผลการประเมินเรียบร้อย</h2>
      <div className="muted">ขอบคุณที่ร่วมประเมิน{relation ? ` (ในฐานะ${relation})` : ""} • ส่งเมื่อ {new Date(done.updated_at).toLocaleString("th-TH")}</div>
      <div className="muted small" style={{marginTop:6}}>กลับมาแก้ไขได้ด้วยรหัสเดิมตลอดภาคเรียนนี้</div>
    </div>
    <div className="row gap-2" style={{justifyContent:"center", flexWrap:"wrap"}}>
      <button className="btn btn-ghost" onClick={()=>setDone(null)}>แก้ไขคำตอบ</button>
      <button className="btn btn-primary" onClick={()=>{ setDone(null); setRelation(""); setLv({}); setNote(""); setName(""); }}>ผู้ปกครองอีกท่านประเมิน</button>
    </div>
  </>, true);

  return shell(<>
    {head}
    <div className="card" style={{background:"var(--bg-soft)", padding:14, marginBottom:14}}>
      <div style={{fontWeight:600, marginBottom:8}}>1. ท่านเป็น</div>
      <div className="row gap-2" style={{flexWrap:"wrap"}}>
        {PL_RELATIONS.map(r => {
          const ex = (info.existing || []).some(x => x.relation === r);
          return <button key={r} type="button" className={"btn " + (relation === r ? "btn-primary" : "btn-ghost")} onClick={()=>pickRelation(r)}>
            {r}{ex ? " ✓" : ""}</button>;
        })}
      </div>
      {(info.existing || []).length > 0 && <div className="muted small" style={{marginTop:6}}>✓ = ประเมินแล้วในภาคเรียนนี้ (เลือกเพื่อแก้ไข)</div>}
      <div className="field" style={{marginTop:10, marginBottom:0}}><label className="small">ชื่อผู้ประเมิน (ไม่บังคับ)</label>
        <input className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="เช่น นางสมศรี ใจดี" maxLength={120}/></div>
    </div>

    <div style={{fontWeight:600, marginBottom:4}}>2. ประเมินจากพฤติกรรมที่เห็นที่บ้าน</div>
    <div className="row gap-2" style={{flexWrap:"wrap", marginBottom:8}}>
      {LEVEL_NAMES.map(l => <span key={l.n} className="small" style={{whiteSpace:"nowrap"}}>
        <b style={{display:"inline-block", minWidth:22, textAlign:"center", borderRadius:6, background:l.color, color:"#fff", marginRight:4}}>{l.n}</b>{l.label}</span>)}
    </div>
    {[["สมรรถนะหลัก", CORE_COMPETENCIES], ["สมรรถนะเฉพาะวิชาเอก", SPEC_COMPETENCIES]].map(([title, list]) => (
      <div key={title}>
        <div className="muted small" style={{margin:"12px 0 4px", fontWeight:600}}>{title}</div>
        {list.map(c => (
          <div key={c.key} style={{padding:"10px 0", borderBottom:"1px dashed var(--line)"}}>
            <div style={{fontWeight:600}}>{c.short}</div>
            {c.desc && <div className="muted small" style={{marginBottom:6}}>{c.desc}</div>}
            <div style={{display:"grid", gridTemplateColumns:"repeat(5, 1fr)", gap:6}}>
              {[1,2,3,4,5].map(v => (
                <button key={v} type="button" onClick={()=>setLv(s=>({ ...s, [c.key]: v }))} title={LEVEL_NAMES[v-1].label}
                  className="btn btn-sm" style={{padding:"8px 0", border:"1px solid var(--line)",
                    background: lv[c.key] === v ? LEVEL_NAMES[v-1].color : "#fff", color: lv[c.key] === v ? "#fff" : "var(--ink)"}}>{v}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
    ))}
    <div className="field" style={{marginTop:14}}>
      <label>3. ความเห็นเพิ่มเติม (ไม่บังคับ)</label>
      <textarea className="textarea" value={note} onChange={e=>setNote(e.target.value)} maxLength={2000}
        placeholder="เช่น พัฒนาการที่เห็นชัด หรือเรื่องที่อยากให้โรงเรียนช่วยส่งเสริม"/>
    </div>
    <button className="login-submit" onClick={save} disabled={busy}>{busy ? "กำลังส่ง…" : `ส่งผลการประเมิน (${count}/${comps.length})`}</button>
    <div style={{textAlign:"center", marginTop:10}}><a href="#" className="small" onClick={e=>{e.preventDefault(); setInfo(null); setPcode("");}}>ออก / ประเมินนักเรียนคนอื่น</a></div>
  </>, true);
}

Object.assign(window, { PARENT_NAV, ParentHome, ParentAssess, ParentPortfolio, ParentProfile, ParentLinkPage });
