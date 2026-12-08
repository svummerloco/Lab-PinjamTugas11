const app = document.querySelector("#app");
let user = null;
let page = "dashboard";
let selectedStatus = "";
let inventorySearch = "";
let catalog = [];
let history = [];
let visibleNotice = "";

function el(tag, content, attrs = {}) {
  const node = document.createElement(tag);
  if (content !== undefined && content !== null) node.textContent = content;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}
function parent(tag, children, attrs) {
  const node = el(tag, null, attrs);
  node.append(...children);
  return node;
}
function action(label, fn, className = "") {
  const button = el("button", label, {type: "button", class: className});
  button.addEventListener("click", fn);
  return button;
}
async function api(url, data) {
  const response = await fetch(url, data === undefined ? {} : {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(data)
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Permintaan gagal.");
  return body;
}
function brand() {
  return parent("div", [el("span", "LP", {"aria-hidden": "true"}), el("strong", "LabPinjam")], {class:"brand"});
}
function input(label, name, attrs) {
  return parent("label", [el("span", label), el("input", null, {name, required:"", ...attrs})]);
}
function password(label, name, mode) {
  const id = "auth-" + name;
  const field = el("input", null, {id, name, type:"password", required:"", minlength:"8", maxlength:"128", autocomplete:mode});
  const toggle = action("Lihat", () => {
    field.type = field.type === "password" ? "text" : "password";
    toggle.textContent = field.type === "text" ? "Sembunyikan" : "Lihat";
    toggle.setAttribute("aria-pressed", String(field.type === "text"));
  });
  toggle.setAttribute("aria-label", "Tampilkan " + label.toLowerCase());
  toggle.setAttribute("aria-controls", id);
  toggle.setAttribute("aria-pressed", "false");
  return parent("div", [el("label", label, {for:id}), parent("div",[field,toggle])], {class:"password"});
}
function renderAuth(register = false, notice = "") {
  const message = el("p", "", {class:"message", role:"alert"});
  const fields = [
    ...(register ? [input("Nama lengkap","nama",{autocomplete:"name",maxlength:"80"})] : []),
    input("NIM","nim",{inputmode:"numeric",autocomplete:"username",pattern:"[0-9]{8,15}"}),
    password("Kata sandi","password",register?"new-password":"current-password"),
    ...(register ? [password("Konfirmasi kata sandi","konfirmasi","new-password")] : [])
  ];
  const submit = el("button", register?"Buat akun":"Masuk", {class:"primary",type:"submit"});
  const form = parent("form", [...fields, message, submit]);
  form.onsubmit = async event => {
    event.preventDefault();
    message.textContent = "";
    const values = Object.fromEntries(new FormData(form));
    if (register && values.password !== values.konfirmasi) {
      message.textContent = "Konfirmasi belum sama dengan kata sandi.";
      form.elements.konfirmasi.focus();
      return;
    }
    submit.disabled = true;
    try {
      if (register) {
        await api("/api/register", {nama:values.nama,nim:values.nim,password:values.password});
        renderAuth(false,"Akun dibuat. Masuk untuk membuka Dashboard.");
      } else {
        const response = await api("/api/login",values);
        user = response.user;
        page = "dashboard";
        await refresh();
      }
    } catch (err) {
      message.textContent = err.message;
    } finally {
      submit.disabled = false;
    }
  };
  const inventory = parent("ul",["Multimeter digital","Osiloskop","Catu daya DC"].map(name=>el("li",name)),{"aria-label":"Contoh katalog alat"});
  const intro = parent("section",[brand(),el("h2",register?"Akses alat lab untuk praktikum.":"Kelola peminjaman alat lab."),el("p","Cek ketersediaan alat dan lihat riwayat peminjaman."),inventory],{class:"intro"});
  const toggle = action(register?"Sudah punya akun? Masuk":"Belum punya akun? Daftar",()=>renderAuth(!register));
  app.replaceChildren(parent("div",[intro,parent("section",[
    el("h1",register?"Daftar akun":"Masuk ke LabPinjam"),
    el("p",register?"Gunakan NIM yang terdaftar di kampus.":"Gunakan NIM dan kata sandi akunmu.",{class:"muted"}),
    ...(notice?[el("p",notice,{class:"notice",role:"status"})]:[]), form, toggle
  ],{class:"auth-form"})],{class:"auth"}));
}
async function refresh() {
  try {
    const [items, loans] = await Promise.all([api("/api/alat"),api("/api/peminjaman")]);
    catalog = items.items;
    history = loans.items;
    renderDashboard();
  } catch(err) {
    renderDashboard(err.message);
  }
}
function makeTable(headers, rows) {
  if (!rows.length) return el("p","Belum ada data yang cocok.",{class:"empty"});
  const body = rows.map(row => {
    const cells = row.map(value => {
      const content = value instanceof Node ? value : document.createTextNode(String(value ?? "—"));
      return parent("td", [content]);
    });
    return parent("tr", cells);
  });
  return parent("div",[parent("table",[
    parent("thead",[parent("tr",headers.map(name=>el("th",name,{scope:"col"})))]),
    parent("tbody",body)
  ])],{class:"table-wrap"});
}
function dateLabel(value) {
  return value ? new Date(value+"T12:00:00").toLocaleDateString("id-ID",{year:"numeric",month:"short",day:"numeric"}) : "—";
}
function localDate() {
  const now=new Date();
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
}
async function runAction(button, url, data, success) {
  button.disabled = true;
  try {
    await api(url,data);
    visibleNotice = success;
    await refresh();
  } catch(err) {
    await refresh();
    const panel = document.querySelector("#dash-error");
    panel.textContent = err.message;
    panel.focus();
  } finally {
    button.disabled = false;
  }
}
function renderDashboard(error = "") {
  const state = el("p", error, {class:"message",role:"alert",id:"dash-error",tabindex:"-1"});
  const signOut = action("Keluar",async ()=>{
    try { await api("/api/logout",{}); user=null; visibleNotice=""; renderAuth(); }
    catch(err) { state.textContent=err.message; }
  });
  const nav = [["dashboard","Dashboard"],["history","Peminjaman"]].map(([id,label])=>{
    const control=action(label,()=>{page=id;visibleNotice="";renderDashboard();});
    if (page===id) control.setAttribute("aria-current","page");
    return control;
  });
  const side=parent("aside",[brand(),parent("nav",nav,{"aria-label":"Navigasi LabPinjam"})]);
  const header=parent("header",[
    el("strong",page==="history"?"Peminjaman":"Dashboard"),
    parent("div",[el("span",user.nama+" · "+(user.role==="petugas"?"Petugas lab":"Mahasiswa"),{class:"muted"}),signOut])
  ],{class:"top"});
  const title=parent("div",[el("h1",page==="history"?"Peminjaman":"Dashboard"),el("p",page==="history"?"Lihat status dan tenggat transaksi.":"Pantau inventaris dan peminjaman alat laboratorium.",{class:"muted"})]);
  const body=[title,state,el("p",visibleNotice,{class:"message notice",role:"status"})];
  if (page==="history") {
    body.push(parent("section",[makeTable(["Alat","Peminjam","Tanggal pinjam","Jatuh tempo","Status","Aksi"],history.map(item=>[
      item.nama_alat,item.peminjam,dateLabel(item.tanggal_pinjam),dateLabel(item.jatuh_tempo),item.tanggal_kembali?"Dikembalikan":"Aktif",
      user.role==="petugas"&&!item.tanggal_kembali?action("Catat pengembalian",event=>runAction(event.currentTarget,"/api/peminjaman/"+item.id+"/kembali",{},"Pengembalian dicatat.")):"—"
    ]))],{class:"paper"}));
  } else {
    const available=catalog.filter(item=>item.status==="Tersedia").length;
    const today=localDate();
    body.push(parent("dl",[
      ["Total unit",catalog.length],["Tersedia",available],["Dipinjam",catalog.length-available],
      ["Jatuh tempo hari ini",history.filter(item=>!item.tanggal_kembali&&item.jatuh_tempo===today).length]
    ].map(([key,value])=>parent("div",[el("dt",key),el("dd",value)])),{class:"metrics"}));
    const search=el("input",null,{type:"search",placeholder:"Nama atau kode alat"});
    search.value=inventorySearch;
    const filter=el("select");
    [["","Semua status"],["Tersedia","Tersedia"],["Dipinjam","Dipinjam"]].forEach(([v,label])=>filter.append(el("option",label,{value:v})));
    filter.value=selectedStatus;
    const table=el("div");
    function populate() {
      const query=inventorySearch.trim().toLowerCase();
      const items=catalog.filter(item=>(!selectedStatus||item.status===selectedStatus)&&[item.id,item.nama].some(s=>s.toLowerCase().includes(query)));
      table.replaceChildren(makeTable(["Kode","Alat","Lokasi","Status","Aksi"],items.map(item=>[
        item.id,item.nama,item.lokasi,el("span",item.status,{class:item.status==="Tersedia"?"available":"borrowed"}),
        item.status==="Tersedia"?action("Pinjam",event=>runAction(event.currentTarget,"/api/peminjaman",{alat:item.id},"Peminjaman "+item.nama+" berhasil."), "primary"):"—"
      ])));
    }
    search.addEventListener("input",()=>{inventorySearch=search.value;populate();});
    filter.addEventListener("change",()=>{selectedStatus=filter.value;populate();});
    populate();
    body.push(parent("section",[
      parent("div",[parent("label",[el("span","Cari alat"),search]),parent("label",[el("span","Status alat"),filter])],{class:"controls"}),table
    ],{class:"paper","aria-label":"Inventaris alat"}));
  }
  app.replaceChildren(parent("div",[side,parent("div",[header,parent("section",body,{class:"content"})])],{class:"shell"}));
}
api("/api/session").then(async response=>{
  user=response.user;
  if (user) await refresh(); else renderAuth();
}).catch(()=>app.replaceChildren(el("p","LabPinjam belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.",{class:"splash",role:"alert"})));
