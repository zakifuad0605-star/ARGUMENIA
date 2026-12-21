// ===================================================
// INISIALISASI SUPABASE ARGUMENIA
// ===================================================
const SUPABASE_URL = "https://pbbysketvopmfifppmbk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_2aNODzMbnhLQUKug8CboQw_Q6-Ltlxr";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let currentProfile = null;
let guruSubmissionsCache = [];

function formatTanggal(isoString) {
    if (!isoString) return "-";
    return new Date(isoString).toLocaleString("id-ID");
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
}

// ===================================================
// ANIMASI SCROLL REVEAL
// ===================================================
function initScrollReveal() {
    const elements = document.querySelectorAll(".reveal");
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("active");
            }
        });
    }, { threshold: 0.12 });

    elements.forEach(el => observer.observe(el));
}

// ===================================================
// 1. UI AUTENTIKASI & NAVIGASI
// ===================================================
async function ambilProfil(user) {
    if (!user) {
        currentProfile = null;
        return null;
    }

    const { data, error } = await db
        .from("profiles")
        .select("id, nama, role, kelas")
        .eq("id", user.id)
        .maybeSingle();

    if (error || !data) {
        currentProfile = {
            id: user.id,
            nama: user.user_metadata?.nama || user.email || "Pengguna",
            role: user.user_metadata?.role || "siswa",
            kelas: user.user_metadata?.kelas || "-"
        };
    } else {
        currentProfile = data;
    }

    return currentProfile;
}

async function perbaruiTampilanAkun() {
    const userBadge = document.getElementById("userBadge");
    const btnAuth = document.getElementById("btnAuth");
    const btnLogout = document.getElementById("btnLogout");
    const navGuru = document.getElementById("navGuru");
    const dashGuru = document.getElementById("dashboard-guru");
    const riwayatSiswaBox = document.getElementById("riwayatSiswaBox");

    if (currentUser && currentProfile) {
        userBadge.textContent = `${currentProfile.nama} (${currentProfile.role === "guru" ? "Guru" : "Siswa"})`;
        userBadge.classList.remove("hidden");
        btnAuth.classList.add("hidden");
        btnLogout.classList.remove("hidden");

        document.getElementById("nama").value = currentProfile.nama || "";
        if (currentProfile.role === "siswa" && currentProfile.kelas) {
            document.getElementById("kelas").value = currentProfile.kelas;
        }

        if (currentProfile.role === "guru") {
            navGuru.classList.remove("hidden");
            dashGuru.classList.remove("hidden");
            riwayatSiswaBox.classList.add("hidden");
            await renderDashboardGuru();
        } else {
            navGuru.classList.add("hidden");
            dashGuru.classList.add("hidden");
            riwayatSiswaBox.classList.remove("hidden");
            await renderRiwayatSiswa();
        }
    } else {
        userBadge.classList.add("hidden");
        btnAuth.classList.remove("hidden");
        btnLogout.classList.add("hidden");
        navGuru.classList.add("hidden");
        dashGuru.classList.add("hidden");
        riwayatSiswaBox.classList.add("hidden");
        guruSubmissionsCache = [];
    }
}

function bukaModalAuth() {
    document.getElementById("authError").textContent = "";
    document.getElementById("modalAuth").classList.remove("hidden");
}

function tutupModalAuth() {
    document.getElementById("modalAuth").classList.add("hidden");
}

function gantiTabAuth(tab) {
    document.getElementById("authError").textContent = "";
    const isLogin = tab === "login";
    document.getElementById("formLogin").classList.toggle("hidden", !isLogin);
    document.getElementById("formRegister").classList.toggle("hidden", isLogin);
    document.getElementById("tabLogin").classList.toggle("active", isLogin);
    document.getElementById("tabRegister").classList.toggle("active", !isLogin);
}

async function prosesLogin(e) {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = document.getElementById("loginPassword").value;
    const errorEl = document.getElementById("authError");
    errorEl.textContent = "";

    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) {
        errorEl.textContent = error.message || "Email atau kata sandi salah.";
        return;
    }

    currentUser = data.user;
    await ambilProfil(currentUser);
    tutupModalAuth();
    await perbaruiTampilanAkun();
}

async function prosesRegister(e) {
    e.preventDefault();
    const nama = document.getElementById("regNama").value.trim();
    const email = document.getElementById("regEmail").value.trim().toLowerCase();
    const password = document.getElementById("regPassword").value;
    const role = document.getElementById("regRole").value;
    const kelas = document.getElementById("regKelas").value.trim() || "-";
    const errorEl = document.getElementById("authError");
    errorEl.textContent = "";

    const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
            data: { nama, role, kelas }
        }
    });

    if (error) {
        errorEl.textContent = error.message || "Gagal mendaftarkan akun.";
        return;
    }

    if (!data.session) {
        errorEl.textContent = "Akun dibuat. Silakan cek email untuk konfirmasi lalu masuk.";
        return;
    }

    currentUser = data.user;
    await ambilProfil(currentUser);
    tutupModalAuth();
    await perbaruiTampilanAkun();
}

async function keluarAkun() {
    await db.auth.signOut();
    currentUser = null;
    currentProfile = null;
    await perbaruiTampilanAkun();
}

// ===================================================
// 2. INSPIRASI TOPIK & HITUNG KATA
// ===================================================
function pilihTopik(element) {
    const judul = element.childNodes[0].textContent.trim();
    const pertanyaan = element.querySelector("p").textContent;
    document.getElementById("topik").value = judul + " - " + pertanyaan;
    document.getElementById("menulis").scrollIntoView({ behavior: "smooth" });
}

const kolomTulisan = ["tesis", "argumen", "penegasan"];
kolomTulisan.forEach(id => {
    document.getElementById(id).addEventListener("input", hitungKata);
});

function hitungJumlahKataValue() {
    const semuaTeks = kolomTulisan.map(id => document.getElementById(id).value).join(" ").trim();
    return semuaTeks ? semuaTeks.split(/\s+/).length : 0;
}

function hitungKata() {
    const kata = hitungJumlahKataValue();
    document.getElementById("jumlahKata").textContent = kata + " kata telah ditulis";
}

// ===================================================
// 3. SIMPAN & UNDUH KARYA SISWA
// ===================================================
async function simpanTulisan() {
    const nama = document.getElementById("nama").value.trim();
    const kelas = document.getElementById("kelas").value.trim() || "-";
    const topik = document.getElementById("topik").value.trim();
    const tesis = document.getElementById("tesis").value.trim();
    const argumen = document.getElementById("argumen").value.trim();
    const penegasan = document.getElementById("penegasan").value.trim();
    const status = document.getElementById("status");

    if (!currentUser) {
        status.textContent = "Silakan masuk terlebih dahulu agar karya tersimpan di Supabase.";
        status.style.color = "#dc2626";
        bukaModalAuth();
        return;
    }

    if (!nama || !topik || !tesis || !argumen || !penegasan) {
        status.textContent = "Silakan lengkapi semua bagian tulisan terlebih dahulu.";
        status.style.color = "#dc2626";
        return;
    }

    const payload = {
        user_id: currentUser.id,
        nama,
        kelas,
        topik,
        tesis,
        argumen,
        penegasan,
        jumlah_kata: hitungJumlahKataValue()
    };

    const { error } = await db.from("submissions").insert(payload);
    if (error) {
        status.textContent = "Gagal menyimpan karya: " + error.message;
        status.style.color = "#dc2626";
        return;
    }

    status.textContent = "🎉 Selamat! Karyamu berhasil disimpan di ARGUMENIA.";
    status.style.color = "#0f766e";

    if (currentProfile?.role === "guru") await renderDashboardGuru();
    if (currentProfile?.role === "siswa") await renderRiwayatSiswa();
}

function unduhTxt() {
    const nama = document.getElementById("nama").value.trim() || "Siswa";
    const topik = document.getElementById("topik").value.trim() || "-";
    const tesis = document.getElementById("tesis").value.trim();
    const argumen = document.getElementById("argumen").value.trim();
    const penegasan = document.getElementById("penegasan").value.trim();

    const isi = [
        "ARGUMENIA - KARYA TEKS ARGUMENTASI",
        "NAMA: " + nama,
        "TOPIK: " + topik,
        "",
        "TESIS:", tesis,
        "",
        "RANGKAIAN ARGUMEN:", argumen,
        "",
        "PENEGASAN ULANG:", penegasan
    ].join("\n");

    const file = new Blob([isi], { type: "text/plain;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "ARGUMENIA-" + nama.replace(/\s+/g, "-") + ".txt";
    link.click();
    URL.revokeObjectURL(link.href);
}

async function renderRiwayatSiswa() {
    if (!currentUser) return;
    const tbody = document.getElementById("tabelRiwayatSiswa");

    const { data, error } = await db
        .from("submissions")
        .select("id, created_at, topik, jumlah_kata, nilai, catatan_guru")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false });

    if (error) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#dc2626;">Gagal memuat riwayat: ${escapeHtml(error.message)}</td></tr>`;
        return;
    }

    if (!data || data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#64748b;">Belum ada karya tersimpan.</td></tr>`;
        return;
    }

    tbody.innerHTML = data.map(k => `
        <tr>
            <td>${escapeHtml(formatTanggal(k.created_at))}</td>
            <td>${escapeHtml(k.topik)}</td>
            <td>${k.jumlah_kata || 0}</td>
            <td><b>${k.nilai !== null && k.nilai !== undefined ? k.nilai : "Belum dinilai"}</b></td>
            <td>${escapeHtml(k.catatan_guru || "-")}</td>
        </tr>
    `).join("");
}

// ===================================================
// 4. KUIS OTOMATIS (5 SOAL)
// ===================================================
const bankSoal = [
    {
        q: "1. 'Menurut saya, membaca buku adalah kegiatan yang paling menyenangkan.' Kalimat tersebut termasuk...",
        opsi: ["Fakta", "Opini", "Data statistik"],
        benar: 1
    },
    {
        q: "2. Bagian teks argumentasi yang berisi pengenalan isu dan pendapat utama penulis adalah...",
        opsi: ["Tesis", "Rangkaian argumen", "Penegasan ulang"],
        benar: 0
    },
    {
        q: "3. 'Pada tahun 2024, suhu rata-rata bumi meningkat 1,5°C dibanding era pra-industri.' Kalimat tersebut termasuk...",
        opsi: ["Opini pribadi", "Fakta", "Ajakan persuasif"],
        benar: 1
    },
    {
        q: "4. Manakah contoh konjungsi kausalitas (sebab-akibat) yang sering dipakai dalam teks argumentasi?",
        opsi: ["Dan, serta", "Oleh karena itu, akibatnya", "Atau, maupun"],
        benar: 1
    },
    {
        q: "5. Fungsi utama bagian Penegasan Ulang pada akhir teks argumentasi adalah...",
        opsi: ["Menambah topik baru", "Memperkuat kembali pendapat utama penulis", "Menuliskan biografi penulis"],
        benar: 1
    }
];

function renderKuis() {
    const container = document.getElementById("quizContainer");
    const htmlSoal = bankSoal.map((s, idx) => `
        <div class="quiz-item">
            <p><strong>${s.q}</strong></p>
            <div class="quiz-options">
                ${s.opsi.map((o, i) => `
                    <label class="quiz-option">
                        <input type="radio" name="soal-${idx}" value="${i}"> ${o}
                    </label>
                `).join("")}
            </div>
        </div>
    `).join("");

    container.innerHTML = htmlSoal + `
        <button type="button" class="main-button" onclick="cekNilaiKuis()">Cek Nilai Kuis</button>
        <div id="hasilKuis"></div>
    `;
}

async function cekNilaiKuis() {
    let benar = 0;
    let belumDijawab = 0;

    bankSoal.forEach((s, idx) => {
        const pilihan = document.querySelector(`input[name="soal-${idx}"]:checked`);
        if (!pilihan) {
            belumDijawab++;
        } else if (parseInt(pilihan.value, 10) === s.benar) {
            benar++;
        }
    });

    const hasilBox = document.getElementById("hasilKuis");
    if (belumDijawab > 0) {
        hasilBox.innerHTML = `<p class="error-text">Masih ada ${belumDijawab} soal yang belum dijawab.</p>`;
        return;
    }

    const skor = Math.round((benar / bankSoal.length) * 100);
    hasilBox.innerHTML = `
        <div class="quiz-result-box">
            🎉 Skor Kamu: ${skor} / 100 (${benar} dari ${bankSoal.length} benar)
        </div>
    `;

    if (currentUser) {
        const { error } = await db.from("quiz_results").insert({
            user_id: currentUser.id,
            nama: currentProfile?.nama || currentUser.email || "Pengguna",
            skor
        });

        if (error) {
            hasilBox.innerHTML += `<p class="error-text">Catatan: skor gagal disimpan ke server (${escapeHtml(error.message)}).</p>`;
        } else if (currentProfile?.role === "guru") {
            await renderDashboardGuru();
        }
    }
}

// ===================================================
// 5. DASHBOARD GURU
// ===================================================
async function renderDashboardGuru() {
    const [{ data: submissions, error: subErr }, { data: quizData, error: quizErr }] = await Promise.all([
        db.from("submissions").select("*").order("created_at", { ascending: false }),
        db.from("quiz_results").select("skor")
    ]);

    const tbody = document.getElementById("tabelGuru");
    if (subErr) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#dc2626;">Gagal memuat karya: ${escapeHtml(subErr.message)}</td></tr>`;
        return;
    }

    guruSubmissionsCache = submissions || [];
    const sudahDinilai = guruSubmissionsCache.filter(k => k.nilai !== null && k.nilai !== undefined).length;

    document.getElementById("statTotalKarya").textContent = guruSubmissionsCache.length;
    document.getElementById("statSudahDinilai").textContent = sudahDinilai;

    if (!quizErr && quizData && quizData.length > 0) {
        const rata = Math.round(quizData.reduce((a, b) => a + b.skor, 0) / quizData.length);
        document.getElementById("statRataKuis").textContent = rata;
    } else {
        document.getElementById("statRataKuis").textContent = "-";
    }

    if (guruSubmissionsCache.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#64748b;">Belum ada karya siswa yang masuk.</td></tr>`;
        return;
    }

    tbody.innerHTML = guruSubmissionsCache.map(k => `
        <tr>
            <td>${escapeHtml(formatTanggal(k.created_at))}</td>
            <td><b>${escapeHtml(k.nama)}</b><br><small>${escapeHtml(k.kelas || "-")}</small></td>
            <td>${escapeHtml(k.topik)}</td>
            <td>${k.jumlah_kata || 0}</td>
            <td>${k.nilai !== null && k.nilai !== undefined ? `<b>${k.nilai}</b>` : "<small>Belum dinilai</small>"}</td>
            <td><button type="button" class="secondary-btn" onclick="bukaModalNilai('${k.id}')">Periksa</button></td>
        </tr>
    `).join("");
}

function bukaModalNilai(id) {
    const karya = guruSubmissionsCache.find(k => k.id === id);
    if (!karya) return;

    document.getElementById("nilaiKaryaId").value = karya.id;
    document.getElementById("inputNilai").value = karya.nilai !== null && karya.nilai !== undefined ? karya.nilai : "";
    document.getElementById("inputCatatan").value = karya.catatan_guru || "";
    document.getElementById("detailKaryaGuru").innerHTML = `
        <p><strong>Siswa:</strong> ${escapeHtml(karya.nama)} (${escapeHtml(karya.kelas || "-")})</p>
        <p><strong>Topik:</strong> ${escapeHtml(karya.topik)}</p>
        <p><strong>Tesis:</strong><br>${escapeHtml(karya.tesis)}</p>
        <p><strong>Rangkaian Argumen:</strong><br>${escapeHtml(karya.argumen)}</p>
        <p><strong>Penegasan Ulang:</strong><br>${escapeHtml(karya.penegasan)}</p>
    `;
    document.getElementById("modalNilai").classList.remove("hidden");
}

function tutupModalNilai() {
    document.getElementById("modalNilai").classList.add("hidden");
}

async function simpanPenilaianGuru(e) {
    e.preventDefault();
    const id = document.getElementById("nilaiKaryaId").value;
    const nilai = parseInt(document.getElementById("inputNilai").value, 10);
    const catatan = document.getElementById("inputCatatan").value.trim();

    const { error } = await db
        .from("submissions")
        .update({ nilai, catatan_guru: catatan })
        .eq("id", id);

    if (error) {
        alert("Gagal menyimpan penilaian: " + error.message);
        return;
    }

    tutupModalNilai();
    await renderDashboardGuru();
}

function exportCSV() {
    if (guruSubmissionsCache.length === 0) {
        alert("Belum ada data karya untuk diekspor.");
        return;
    }

    const header = ["Tanggal", "Nama", "Kelas", "Topik", "Jumlah Kata", "Nilai", "Catatan Guru"];
    const rows = guruSubmissionsCache.map(k => [
        `"${formatTanggal(k.created_at)}"`,
        `"${String(k.nama || "").replace(/"/g, '""')}"`,
        `"${String(k.kelas || "-").replace(/"/g, '""')}"`,
        `"${String(k.topik || "").replace(/"/g, '""')}"`,
        k.jumlah_kata || 0,
        k.nilai !== null && k.nilai !== undefined ? k.nilai : "",
        `"${String(k.catatan_guru || "").replace(/"/g, '""')}"`
    ]);

    const csv = [header.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "Rekap-Karya-ARGUMENIA.csv";
    link.click();
    URL.revokeObjectURL(link.href);
}

// ===================================================
// INISIALISASI HALAMAN
// ===================================================
async function initApp() {
    renderKuis();
    initScrollReveal();

    const { data: { session } } = await db.auth.getSession();
    currentUser = session?.user || null;
    if (currentUser) {
        await ambilProfil(currentUser);
    }
    await perbaruiTampilanAkun();

    db.auth.onAuthStateChange(async (_event, sessionState) => {
        currentUser = sessionState?.user || null;
        if (currentUser) {
            await ambilProfil(currentUser);
        } else {
            currentProfile = null;
        }
        await perbaruiTampilanAkun();
    });
}

initApp();
