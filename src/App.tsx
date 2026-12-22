import { useMemo, useRef, useState } from 'react';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
import { Wifi, ShieldCheck, UploadCloud, CalendarDays, CheckCircle2, Clock3, AlertCircle, ArrowRight, FileImage, X, Copy, Download, ReceiptText, Search, ChevronDown, LoaderCircle } from 'lucide-react';

type PayStatus = 'pending' | 'verified' | 'rejected';
type Receipt = { id: string; receipt_code: string; kavling_number: string; amount: number; receipt_file_name: string; receipt_drive_url: string; status: PayStatus; created_at: string; transfer_date: string; months: string[] };
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const driveUrl = import.meta.env.VITE_DRIVE_UPLOAD_URL as string | undefined;
const community = (import.meta.env.VITE_COMMUNITY_NAME as string | undefined) || 'Sempu Mulia Residence';
const supabase: SupabaseClient | null = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const currency = (n: number) => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
const monthLabel = (m: string) => { const [y,mm]=m.split('-').map(Number); return MONTHS[mm-1]+' '+y; };
const toMonth = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`;
const makeCode = () => 'INET-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2,7).toUpperCase();
const fileToBase64 = (file: File) => new Promise<string>((resolve,reject) => { const reader = new FileReader(); reader.onload=()=>resolve(String(reader.result).split(',')[1]); reader.onerror=()=>reject(new Error('File tidak dapat dibaca')); reader.readAsDataURL(file); });
const safeError = (e: unknown) => e instanceof Error ? e.message : 'Terjadi kesalahan. Silakan coba lagi.';

export default function App() {
  const now = new Date();
  const [kavling,setKavling] = useState('');
  const [amount,setAmount] = useState('150000');
  const [payer,setPayer] = useState('');
  const [transferDate,setTransferDate] = useState(new Date().toISOString().slice(0,10));
  const [history,setHistory] = useState<Receipt[]>([]);
  const [selected,setSelected] = useState<string[]>([toMonth(now)]);
  const [file,setFile] = useState<File|null>(null);
  const [drag,setDrag] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [receipt,setReceipt] = useState<Receipt|null>(null);
  const [qr,setQr] = useState('');
  const [lookup,setLookup] = useState('');
  const [lookupResult,setLookupResult] = useState<Receipt|null>(null);
  const [lookupBusy,setLookupBusy] = useState(false);
  const [lookupError,setLookupError] = useState('');
  const [showLookup,setShowLookup] = useState(false);
  const [monthOffset,setMonthOffset] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const configMissing = !supabase || !driveUrl;

  const monthChoices = useMemo(() => Array.from({length:12},(_,i)=> {
    const d = new Date(now.getFullYear(), now.getMonth()+monthOffset+i-5, 1);
    return toMonth(d);
  }),[now.getFullYear(),now.getMonth(),monthOffset]);
  const total = Number(amount || 0);

  const chooseFile = (f?: File) => {
    setError('');
    if (!f) return;
    const allowed = ['image/jpeg','image/png','image/webp','application/pdf'];
    if (!allowed.includes(f.type)) { setError('Format file harus JPG, PNG, WEBP, atau PDF.'); return; }
    if (f.size > 5*1024*1024) { setError('Ukuran file maksimal 5 MB.'); return; }
    setFile(f);
  };
  const toggleMonth = (m:string) => setSelected(old => old.includes(m) ? old.filter(x=>x!==m) : [...old,m].sort());

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault(); setError('');
    if (!supabase) return setError('Supabase belum dikonfigurasi. Isi environment variables terlebih dahulu.');
    if (!driveUrl) return setError('URL Google Drive uploader belum dikonfigurasi.');
    if (!/^([A-Za-z0-9][A-Za-z0-9 ./_-]{0,19})$/.test(kavling.trim())) return setError('Nomor kavling wajib diisi dengan format yang benar.');
    if (!selected.length) return setError('Pilih minimal satu bulan pembayaran.');
    if (!transferDate) return setError('Tanggal transfer wajib diisi.');
    if (!file) return setError('Unggah bukti transfer terlebih dahulu.');
    if (!Number.isFinite(Number(amount)) || Number(amount)<=0) return setError('Nominal pembayaran tidak valid.');
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      const code = makeCode();
      const fileBase64 = await fileToBase64(file);
      const response = await fetch(driveUrl, { method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify({base64:fileBase64,fileName:file.name,mimeType:file.type,month:selected[0],transferDate,kavling:kavling.trim(),receiptCode:code}) });
      if (!response.ok) throw new Error('Gagal menghubungi Google Drive.');
      const uploaded = await response.json() as {ok:boolean;fileId?:string;fileName?:string;webViewLink?:string;error?:string};
      if (!uploaded.ok || !uploaded.webViewLink) throw new Error(uploaded.error || 'Upload ke Google Drive gagal.');
      const {error:dbError} = await supabase.from('payments').insert({
        id, receipt_code:code, kavling_number:kavling.trim(), amount:Number(amount), transfer_date:transferDate,
        payer_name:payer.trim() || null, receipt_file_name:uploaded.fileName || file.name,
        receipt_drive_url:uploaded.webViewLink, drive_file_id:uploaded.fileId || null, status:'pending'
      });
      if (dbError) throw dbError;
      const monthRows = selected.map(m=>({payment_id:id,billing_month:m}));
      const {error:monthError} = await supabase.from('payment_months').insert(monthRows);
      if (monthError) throw monthError;
      const record:Receipt = {id,receipt_code:code,kavling_number:kavling.trim(),amount:Number(amount),receipt_file_name:uploaded.fileName||file.name,receipt_drive_url:uploaded.webViewLink,status:'pending',created_at:new Date().toISOString(),transfer_date:transferDate,months:selected};
      const qrData = await QRCode.toDataURL(window.location.origin + '/?receipt=' + encodeURIComponent(code),{width:320,margin:2,color:{dark:'#10213c',light:'#ffffff'}});
      setReceipt(record); setQr(qrData); setHistory(old=>[record,...old]); setSelected([]); setFile(null); setKavling(''); setPayer('');
      window.history.replaceState({},'', '/?receipt='+encodeURIComponent(code));
    } catch(e) { setError(safeError(e)); }
    finally { setBusy(false); }
  };

  const findReceipt = async (term:string) => {
    if (!supabase) return setLookupError('Supabase belum dikonfigurasi.');
    setLookupBusy(true); setLookupError(''); setLookupResult(null); setHistory([]);
    try {
      const value=term.trim();
      const isCode=value.toUpperCase().startsWith('INET-');
      if (isCode) {
        const {data,error:queryError}=await supabase.from('payments').select('id,receipt_code,kavling_number,amount,receipt_file_name,receipt_drive_url,status,created_at,transfer_date,payment_months(billing_month)').eq('receipt_code',value).maybeSingle();
        if(queryError) throw queryError;
        if(!data) throw new Error('Kode receipt tidak ditemukan.');
        const item={...data,months:(data.payment_months||[]).map((x:{billing_month:string})=>x.billing_month.slice(0,7)).sort()};
        setLookupResult(item);
        const {data:rows,error:historyError}=await supabase.from('payments').select('id,receipt_code,kavling_number,amount,receipt_file_name,receipt_drive_url,status,created_at,transfer_date,payment_months(billing_month)').eq('kavling_number',data.kavling_number).order('transfer_date',{ascending:false}).limit(30);
        if(historyError) throw historyError;
        setHistory((rows||[]).map((row:any)=>({...row,months:(row.payment_months||[]).map((x:{billing_month:string})=>x.billing_month.slice(0,7)).sort()})));
      } else {
        const {data:rows,error:historyError}=await supabase.from('payments').select('id,receipt_code,kavling_number,amount,receipt_file_name,receipt_drive_url,status,created_at,transfer_date,payment_months(billing_month)').eq('kavling_number',value).order('transfer_date',{ascending:false}).limit(30);
        if(historyError) throw historyError;
        if(!rows?.length) throw new Error('Belum ada riwayat pembayaran untuk nomor kavling tersebut.');
        const mapped=rows.map((row:any)=>({...row,months:(row.payment_months||[]).map((x:{billing_month:string})=>x.billing_month.slice(0,7)).sort()}));
        setHistory(mapped); setLookupResult(mapped[0]);
      }
    } catch(e) { setLookupError(safeError(e)); }
    finally { setLookupBusy(false); }
  };
  const statusText = (s:PayStatus) => s==='verified'?'Terverifikasi':s==='rejected'?'Ditolak':'Menunggu verifikasi';
  const downloadQR = () => { if(!qr)return; const a=document.createElement('a'); a.href=qr; a.download=`bukti-iuran-${receipt?.receipt_code}.png`; a.click(); };
  const copyCode = async () => { if(receipt) await navigator.clipboard.writeText(receipt.receipt_code); };

  return <div className="app-shell">
    <header className="topbar"><a href="/" className="brand"><span className="brand-mark"><Wifi size={21}/></span><span>IURAN<span className="brand-light">NET</span><small>RESIDENT PORTAL</small></span></a><div className="top-actions"><span className="secure"><ShieldCheck size={15}/> Portal resmi warga</span><button className="text-button" onClick={()=>setShowLookup(v=>!v)}><Search size={16}/> Cek bukti</button></div></header>
    <main>
      <section className="hero"><div className="hero-copy"><div className="eyebrow"><span className="pulse"></span> LAYANAN PEMBAYARAN DIGITAL</div><h1>Internet lancar,<br/><em>urusan beres.</em></h1><p>Bayar iuran internet bulanan tanpa repot. Pilih bulan, unggah bukti transfer, dan simpan QR receipt sebagai tanda pengajuan pembayaran.</p><div className="hero-points"><span><CheckCircle2 size={16}/> Proses praktis</span><span><CheckCircle2 size={16}/> Bukti digital</span><span><CheckCircle2 size={16}/> Arsip per bulan</span></div></div><div className="hero-art"><div className="orbit orbit-one"></div><div className="orbit orbit-two"></div><div className="signal-card"><div className="signal-icon"><Wifi size={42}/></div><div className="signal-lines"><i></i><i></i><i></i></div><div className="signal-caption">CONNECTED <span>●</span></div></div><div className="floating-chip chip-a"><span className="chip-dot"></span> 24/7 CONNECTED</div><div className="floating-chip chip-b"><ShieldCheck size={16}/> SECURE RECEIPT</div></div></section>

      {showLookup && <section className="lookup-panel"><div><span className="eyebrow">LACAK TRANSAKSI</span><h2>Cek status pembayaran</h2><p>Masukkan nomor kavling untuk melihat riwayat, atau kode receipt untuk satu transaksi.</p></div><form className="lookup-form" onSubmit={e=>{e.preventDefault();void findReceipt(lookup);}}><input value={lookup} onChange={e=>setLookup(e.target.value)} placeholder="Nomor kavling atau kode INET-..." required/><button className="primary-btn" disabled={lookupBusy}>{lookupBusy?<LoaderCircle className="spin"/>:<Search size={17}/>} Cari bukti</button></form>{lookupError&&<p className="error-text">{lookupError}</p>}{lookupResult&&<><ReceiptDetails data={lookupResult} statusText={statusText}/><div className="history-list"><div className="history-heading"><strong>Riwayat pembayaran kavling {lookupResult.kavling_number}</strong><span>{history.length} transaksi terakhir</span></div>{history.map(item=><div className="history-row" key={item.id}><div><b>{item.receipt_code}</b><small>{item.months.map(monthLabel).join(', ')} · Transfer {new Date(item.transfer_date+'T00:00:00').toLocaleDateString('id-ID')}</small></div><div className="history-amount"><b>{currency(item.amount)}</b><span className={'status-pill '+item.status}>{statusText(item.status)}</span></div></div>)}</div></>}</section>}

      <section className="content-grid"><div className="form-column"><div className="section-heading"><div><span className="eyebrow">FORM PEMBAYARAN</span><h2>Kirim bukti pembayaran</h2><p>Lengkapi informasi berikut untuk membuat bukti digital.</p></div><span className="step-pill">01 <span>/ 03</span></span></div>
        <form className="payment-card" onSubmit={submit}>
          <div className="field-group"><label htmlFor="kavling">Nomor kavling <b>*</b></label><div className="input-wrap"><span className="input-prefix">#</span><input id="kavling" value={kavling} onChange={e=>setKavling(e.target.value)} placeholder="Contoh: A-12" maxLength={20} required/></div><small>Masukkan nomor kavling sesuai data hunian.</small></div>
          <div className="field-group"><label htmlFor="transferDate">Tanggal transfer <b>*</b></label><input id="transferDate" type="date" value={transferDate} onChange={e=>setTransferDate(e.target.value)} max={new Date().toISOString().slice(0,10)} required/></div>
          <div className="field-group"><div className="label-row"><label>Bulan yang dibayar <b>*</b></label><button type="button" className="month-nav" onClick={()=>setMonthOffset(x=>x+12)}>Tahun berikutnya <ArrowRight size={13}/></button></div><div className="month-grid">{monthChoices.map(m=><button type="button" key={m} className={selected.includes(m)?'month-tile selected':'month-tile'} onClick={()=>toggleMonth(m)}><span>{monthLabel(m).split(' ')[0].slice(0,3)}</span><strong>{monthLabel(m).split(' ')[1]}</strong>{selected.includes(m)&&<CheckCircle2 size={14} className="month-check"/>}</button>)}</div><div className="selected-count"><CalendarDays size={14}/>{selected.length ? selected.length+' bulan dipilih' : 'Belum ada bulan dipilih'}<button type="button" onClick={()=>setSelected([toMonth(now)])}>Pilih bulan ini</button></div></div>
          <div className="field-row"><div className="field-group"><label htmlFor="amount">Jumlah pembayaran (Rp) <b>*</b></label><div className="input-wrap"><span className="input-prefix">Rp</span><input id="amount" inputMode="numeric" value={amount} onChange={e=>setAmount(e.target.value.replace(/[^0-9]/g,''))} required/></div></div><div className="field-group"><label htmlFor="payer">Nama pembayar</label><input id="payer" value={payer} onChange={e=>setPayer(e.target.value)} placeholder="Nama (opsional)"/></div></div>
          <div className="total-box"><div><span>Total pembayaran</span><small>Nominal total sesuai nota transfer</small></div><strong>{currency(total)}</strong></div>
          <div className="field-group"><div className="label-row"><label>Bukti transfer <b>*</b></label><span className="file-limit">MAX 5 MB</span></div><div className={'upload-zone '+(drag?'dragging':'')+(file?' has-file':'')} onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);chooseFile(e.dataTransfer.files[0]);}} onClick={()=>fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fileRef.current?.click();}}}><input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>chooseFile(e.target.files?.[0])}/>{file?<><div className="file-icon"><FileImage size={22}/></div><div className="file-info"><strong>{file.name}</strong><span>{(file.size/1024/1024).toFixed(2)} MB · Siap diunggah</span></div><button type="button" className="remove-file" onClick={e=>{e.stopPropagation();setFile(null);}}><X size={16}/></button></>:<><div className="upload-icon"><UploadCloud size={24}/></div><strong>Tarik file ke sini atau <span>pilih file</span></strong><small>JPG, PNG, WEBP atau PDF</small></>}</div></div>
          {error&&<div className="form-alert"><AlertCircle size={17}/>{error}</div>}
          {configMissing&&<div className="config-alert"><AlertCircle size={17}/> Aplikasi belum terhubung ke Supabase dan Google Drive. Lengkapi environment variables sebelum menerima pembayaran.</div>}
          <button className="submit-btn" disabled={busy||configMissing||!selected.length||!file}>{busy?<><LoaderCircle className="spin"/> Mengirim bukti...</>:<>Kirim bukti pembayaran <ArrowRight size={18}/></>}</button>
          <p className="fine-print"><ShieldCheck size={14}/> Data dan nota digunakan untuk administrasi iuran warga.</p>
        </form>
      </div>
      <aside className="side-column"><div className="info-card"><div className="info-icon"><ReceiptText size={21}/></div><h3>Bagaimana prosesnya?</h3><div className="timeline"><div className="timeline-item"><span>1</span><div><strong>Isi data pembayaran</strong><p>Masukkan nomor kavling dan pilih bulan yang ingin dibayar.</p></div></div><div className="timeline-item"><span>2</span><div><strong>Unggah bukti transfer</strong><p>Nota disimpan dalam arsip Google Drive berdasarkan bulan.</p></div></div><div className="timeline-item"><span>3</span><div><strong>Simpan QR receipt</strong><p>QR berisi kode unik untuk melihat status pengajuan pembayaran.</p></div></div></div></div><div className="notice-card"><div className="notice-head"><Clock3 size={17}/> <strong>Informasi penting</strong></div><p>Setelah mengirim bukti, status transaksi adalah <b>Menunggu verifikasi</b>. Admin akan mencocokkan nota dengan mutasi rekening sebelum pembayaran dinyatakan sah.</p><div className="notice-foot"><ShieldCheck size={15}/> QR receipt bukan konfirmasi dana telah diterima.</div></div><div className="help-card"><span>PERLU BANTUAN?</span><strong>Hubungi pengelola internet</strong><p>Sertakan nomor kavling dan kode receipt saat meminta bantuan.</p></div></aside></section>
    </main>
    <footer><a href="/" className="brand footer-brand"><span className="brand-mark"><Wifi size={18}/></span><span>IURAN<span className="brand-light">NET</span></span></a><span>© {now.getFullYear()} {community}. Portal pembayaran iuran internet.</span><span className="footer-secure"><ShieldCheck size={14}/> SECURE RESIDENT PORTAL</span></footer>

    {receipt&&<div className="modal-backdrop" role="presentation"><div className="receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title"><button className="modal-close" onClick={()=>setReceipt(null)} aria-label="Tutup"><X size={19}/></button><div className="success-icon"><CheckCircle2 size={30}/></div><span className="eyebrow">PENGAJUAN BERHASIL</span><h2 id="receipt-title">Bukti pembayaran dibuat</h2><p className="modal-desc">Simpan QR berikut untuk mengecek status pembayaran Anda.</p><div className="qr-frame"><img src={qr} alt="QR code receipt pembayaran"/><span>SCAN UNTUK CEK STATUS</span></div><div className="receipt-code"><small>KODE RECEIPT</small><strong>{receipt.receipt_code}</strong><button onClick={()=>void copyCode()}><Copy size={14}/> Salin</button></div><div className="receipt-summary"><div><span>Nomor kavling</span><b>{receipt.kavling_number}</b></div><div><span>Tanggal transfer</span><b>{new Date(receipt.transfer_date+'T00:00:00').toLocaleDateString('id-ID')}</b></div><div><span>Bulan pembayaran</span><b>{receipt.months.map(monthLabel).join(', ')}</b></div><div><span>Total</span><b>{currency(receipt.amount)}</b></div><div><span>Status</span><b className="pending-status"><Clock3 size={13}/> Menunggu verifikasi</b></div></div><button className="submit-btn" onClick={downloadQR}><Download size={17}/> Unduh QR receipt</button><p className="fine-print center">Simpan gambar ini. Bukti transfer akan diverifikasi oleh pengelola.</p></div></div>}
  </div>;
}

function ReceiptDetails({data,statusText}:{data:Receipt;statusText:(s:PayStatus)=>string}) {
  return <div className="lookup-result"><div className="lookup-result-head"><div><small>KODE RECEIPT</small><strong>{data.receipt_code}</strong></div><span className={'status-pill '+data.status}>{statusText(data.status)}</span></div><div className="lookup-detail-grid"><div><small>Kavling</small><b>{data.kavling_number}</b></div><div><small>Total</small><b>{currency(data.amount)}</b></div><div className="full"><small>Bulan</small><b>{data.months.map(monthLabel).join(', ')}</b></div><div className="full"><small>Tanggal pengajuan</small><b>{new Date(data.created_at).toLocaleString('id-ID')}</b></div></div></div>;
}
