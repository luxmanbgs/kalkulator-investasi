const $ = id => document.getElementById(id);
const rp = n => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);

// id, label, nilai awal, min, max, step, rupiah?
const FIELDS = [
  ['target','Target dana',500e6,10e6,5e9,10e6,1],
  ['modal','Modal awal',10e6,0,1e9,1e6,1],
  ['setor','Setoran per bulan',1e6,0,50e6,1e5,1],
  ['ret','Return per tahun (%)',8,0,25,0.25],
  ['tahun','Lama investasi (tahun)',10,1,40,1],
  ['naik','Setoran naik tiap tahun (%)',0,0,20,1],
  ['inflasi','Inflasi per tahun (%)',3,0,15,0.5],
  ['pajak','Pajak imbal hasil (%)',0,0,30,1],
];
// Return preset hanya contoh asumsi, silakan ubah
const PRESET = {deposito:[4,20], sbn:[6.5,10], reksadana:[9,0]};

$('inputs').innerHTML = `<div class="field"><label for="preset">Contoh instrumen</label><select id="preset"><option value="">Atur sendiri</option><option value="deposito">Deposito</option><option value="sbn">SBN</option><option value="reksadana">Reksa dana</option></select></div>` +
  FIELDS.map(([id,label,v,min,max,step,isRp]) => `<div class="field" id="f-${id}"><label for="${id}">${label}</label><input type="number" id="${id}" value="${v}" min="${min}" step="any"><input type="range" id="${id}-r" value="${v}" min="${min}" max="${max}" step="${step}" aria-label="${label}">${isRp?`<small id="${id}-t"></small>`:''}</div>`).join('');

let mode = 'forward', data = [], chart;
const val = id => Math.max(0, parseFloat($(id).value) || 0);

function simulate(modal, setor, p) {
  const i = p.ret * (1 - p.pajak/100) / 1200;
  let saldo = modal, pokok = modal, bulanan = setor;
  const out = [];
  for (let t = 1; t <= p.tahun; t++) {
    for (let m = 0; m < 12; m++) { saldo = saldo*(1+i) + bulanan; pokok += bulanan; }
    out.push({t, pokok, hasil: saldo-pokok, saldo, riil: saldo/Math.pow(1+p.inflasi/100, t)});
    bulanan *= 1 + p.naik/100;
  }
  return out;
}

function render() {
  const p = {ret:val('ret'), pajak:Math.min(val('pajak'),100), naik:val('naik'), inflasi:val('inflasi'), tahun:Math.min(Math.max(Math.round(val('tahun')),1),60)};
  const isTarget = mode === 'target';
  let setor = val('setor');
  if (isTarget) {
    const dariModal = simulate(val('modal'),0,p).at(-1).saldo;
    const perRupiah = simulate(0,1,p).at(-1).saldo;
    setor = Math.ceil(Math.max(0, val('target')-dariModal) / perRupiah);
  }
  data = simulate(val('modal'), setor, p);
  const last = data.at(-1);
  $('f-target').hidden = !isTarget;
  $('f-setor').hidden = isTarget;
  FIELDS.filter(f=>f[6]).forEach(([id]) => $(id+'-t').textContent = rp(val(id)));
  $('label').textContent = isTarget ? `Setoran per bulan${p.naik?' di tahun pertama':''} yang dibutuhkan` : `Perkiraan uangmu dalam ${p.tahun} tahun`;
  $('big').textContent = rp(isTarget ? setor : last.saldo);
  $('sub').textContent = (isTarget && !setor ? 'Modal awalmu saja sudah cukup. 🎉 ' : '') + `Total setoran ${rp(last.pokok)}, imbal hasil ${rp(last.hasil)}. Setara ${rp(last.riil)} dengan nilai uang hari ini.`;
  $('rows').innerHTML = data.map(d=>`<tr><td>${d.t}</td><td>${rp(d.pokok)}</td><td>${rp(d.hasil)}</td><td><b>${rp(d.saldo)}</b></td><td>${rp(d.riil)}</td></tr>`).join('');
  if (!window.Chart) return;
  const cfg = {labels:data.map(d=>'Th '+d.t), datasets:[
    {label:'Setoran', data:data.map(d=>d.pokok), backgroundColor:'#6c4cf1', borderRadius:4},
    {label:'Imbal hasil', data:data.map(d=>d.hasil), backgroundColor:'#ff6b57', borderRadius:4}]};
  if (chart) { chart.data = cfg; chart.update(); return; }
  chart = new Chart($('chart'), {type:'bar', data:cfg, options:{maintainAspectRatio:false,
    scales:{x:{stacked:true,grid:{display:false}}, y:{stacked:true,ticks:{callback:v=>new Intl.NumberFormat('id-ID',{notation:'compact'}).format(v)}}},
    plugins:{tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${rp(c.raw)}`}}}}});
}

FIELDS.forEach(([id]) => {
  $(id).addEventListener('input', () => { $(id+'-r').value = $(id).value; render(); });
  $(id+'-r').addEventListener('input', () => { $(id).value = $(id+'-r').value; render(); });
});
$('preset').addEventListener('change', e => {
  const x = PRESET[e.target.value];
  if (!x) return;
  ['ret','pajak'].forEach((id,k) => { $(id).value = $(id+'-r').value = x[k]; });
  render();
});
[['mForward','forward'],['mTarget','target']].forEach(([id,m]) => $(id).onclick = () => {
  mode = m;
  $('mForward').classList.toggle('on', m==='forward');
  $('mTarget').classList.toggle('on', m==='target');
  render();
});
$('csv').onclick = () => {
  const csv = ['Tahun,Total Setoran,Imbal Hasil,Saldo,Nilai Riil', ...data.map(d=>[d.t,d.pokok,d.hasil,d.saldo,d.riil].map(Math.round).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv'}));
  a.download = 'proyeksi-investasi.csv';
  a.click();
};
render();

// Perbandingan beberapa dana
const esc = t => t.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let nomor = 0, abChart;

function addFund(ret = 8) {
  const huruf = nomor < 26 ? String.fromCharCode(65 + nomor) : nomor + 1;
  nomor++;
  const el = document.createElement('div');
  el.className = 'fund';
  el.innerHTML = [['nama','Nama dana','text',`Dana ${huruf}`],['modal','Modal awal','number',10e6],['setor','Setoran per bulan','number',1e6],['ret','Return per tahun (%)','number',ret]]
    .map(([k,label,type,v]) => `<div class="field"><label>${label}<input class="${k}" type="${type}" min="0" step="any" value="${v}"></label></div>`).join('') +
    '<button type="button" class="btn hapus">Hapus</button>';
  el.querySelector('.hapus').onclick = () => { el.remove(); renderAB(); };
  $('abInputs').append(el);
  renderAB();
}

function renderAB() {
  const p = {tahun:Math.min(Math.max(Math.round(val('tahun')),1),60), naik:val('naik'), inflasi:val('inflasi'), pajak:0};
  const funds = [...document.querySelectorAll('.fund')].map(el => {
    const n = k => Math.max(0, parseFloat(el.querySelector('.'+k).value) || 0);
    return {nama:el.querySelector('.nama').value || 'Tanpa nama', seri:simulate(n('modal'), n('setor'), {...p, ret:n('ret')})};
  }).map(f => ({...f, ...f.seri.at(-1)}));
  document.querySelectorAll('.hapus').forEach(b => b.hidden = funds.length === 1);
  $('abInfo').textContent = `Lama investasi ${p.tahun} tahun, setoran naik ${p.naik}% per tahun (ikut pengaturan di atas). Isi return bersih setelah pajak.`;
  const top = [...funds].sort((a,b) => b.saldo - a.saldo)[0];
  $('abOut').innerHTML = funds.map(d => `<p>${esc(d.nama)} (setoran ${rp(d.pokok)}, imbal hasil ${rp(d.hasil)})</p><strong>${rp(d.saldo)}</strong>`).join('') +
    `<p>Total semua dana: <b>${rp(funds.reduce((t,d) => t + d.saldo, 0))}</b></p>` +
    (funds.length > 1 ? `<p>Hasil terbesar: ${esc(top.nama)}</p>` : '');
  drawAB(funds);
}

$('addFund').onclick = () => addFund();
['abInputs','inputs'].forEach(id => $(id).addEventListener('input', renderAB));
$('inputs').addEventListener('change', renderAB);
addFund(6);
addFund(10);

function drawAB(funds) {
  if (!window.Chart || !funds.length) return;
  const warna = ['#6c4cf1','#ff6b57','#0e9f8e','#e0a100','#d63f9b','#2479d8'];
  const data = {labels:funds[0].seri.map(d => 'Th '+d.t), datasets:funds.map((f,i) => ({
    label:f.nama, data:f.seri.map(d => d.saldo), borderColor:warna[i%warna.length], backgroundColor:warna[i%warna.length],
    borderDash:i < warna.length ? [] : [6,4], tension:0.3, pointRadius:3}))};
  if (abChart) { abChart.data = data; abChart.update(); return; }
  abChart = new Chart($('abChart'), {type:'line', data, options:{maintainAspectRatio:false, interaction:{mode:'index',intersect:false},
    scales:{y:{ticks:{callback:v => new Intl.NumberFormat('id-ID',{notation:'compact'}).format(v)}}},
    plugins:{tooltip:{callbacks:{label:c => `${c.dataset.label}: ${rp(c.raw)}`}}}}});
}
