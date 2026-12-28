import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { Toast } from '../components/UI';

// Backend lives at foodmela.online (admin site is static-only —
// same-origin /api/* on Vercel returns 405 for POST).
// Production always calls same-origin /api (vercel.json rewrites it to the backend),
// so a leftover VITE_BACKEND_URL can't send the browser cross-origin into CORS.
const BACKEND_BASE: string = import.meta.env.PROD
  ? ''
  : (import.meta.env.VITE_BACKEND_URL as string | undefined)?.replace(/\/$/, '') ?? '';

// The kitchen every delivery distance is measured from: Birmaharajpur town,
// Odisha 767018. It is NOT 20.8747,84.0734 — Google labels that point
// Krushnapali, 3.96 km away, and using it put the kitchen marker in the wrong
// village and inflated every delivery price. These are only fallbacks for when
// app_settings/fees has no hub yet, but pressing Save writes whatever is in the
// field, so a stale default here would overwrite the correct hub in Firestore.
const DEFAULT_HUB = { lat: 20.8681552, lng: 84.0458176 };

export default function Settings() {
  const { adminName, user } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [eta, setEta] = useState('30 min');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [serverState, setServerState] = useState<{ enabled: boolean; eta: string } | null>(null);
  // Reviewer demo-login card visibility in customer app (default ON).
  const [reviewerOn, setReviewerOn] = useState(true);
  const [reviewerSaving, setReviewerSaving] = useState(false);
  // ── Server-driven fee controls (app_settings/fees) ──
  // App + website read these live; hardcoded values are only fallback.
  const [fees, setFees] = useState({ baseFee: '12', perKm: '2', freeAbove: '249', platformFee: '10', smallOrderFee: '20', smallOrderBelow: '100', lunchSurge: '5', dinnerSurge: '5', nightSurge: '5', maxDeliveryKm: '10', roadFactor: '1.35', hubLat: String(DEFAULT_HUB.lat), hubLng: String(DEFAULT_HUB.lng), requireLocationForPayment: false });
  const [feesSaving, setFeesSaving] = useState(false);

  // ── Product badge controls (app_settings/badges) ──
  const [badgeCfg, setBadgeCfg] = useState({ newBadgeDays: '14' });
  const [badgeSaving, setBadgeSaving] = useState(false);

  // ── Festival Theme (app_settings/festival_theme) ──
  // Customer App home banner + one-time blast. Save → phone par turant live.
  const [fest, setFest] = useState({
    isActive: false,
    festivalName: 'Diwali',
    mediaType: 'lottie' as 'lottie' | 'video',
    lottieUrl: 'https://assets2.lottiefiles.com/packages/lf20_u4yrau.json',
    videoUrl: '',
    greetingTitle: 'Shubh Deepawali ✨',
    greetingSubtitle: 'Celebrate with festive sweets & flat 20% OFF',
    gradientColors: '#7B1E0E,#F21F3D,#FF7900',
    showOneTimeBlast: true,
  });
  const [festSaving, setFestSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Upload MP4 straight to Firebase Storage → videoUrl fills itself in.
  const uploadVideo = (file: File) => {
    if (!file.type.startsWith('video/')) {
      setToast('❌ Sirf video file (MP4) chuno');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setToast('❌ Video 50 MB se chhota hona chahiye');
      return;
    }
    const stamp = Date.now();
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const r = ref(storage, `festival_videos/${stamp}_${safe}`);
    const task = uploadBytesResumable(r, file, { contentType: file.type });
    setUploadPct(0);
    task.on('state_changed',
      (snap) => setUploadPct(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
      () => {
        setUploadPct(null);
        setToast('❌ Upload fail — dobara try karo');
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          setFest((f) => ({ ...f, videoUrl: url, mediaType: 'video' }));
          setToast('✅ Video upload ho gaya — Activate dabao');
        } catch {
          setToast('❌ URL nahi mila — dobara try karo');
        } finally {
          setUploadPct(null);
        }
      },
    );
  };

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'app_settings', 'maintenance'), (snap) => {
      setError('');
      if (snap.exists()) {
        const d = snap.data();
        setEnabled(d.enabled === true);
        setEta(d.eta || '30 min');
      }
    }, (err) => {
      setError(`Firestore read failed: ${err.code} — ${err.message}`);
    });
    return () => unsub();
  }, []);

  // Reviewer demo-login flag — live from Firestore, missing doc = visible.
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'app_settings', 'reviewer_login'), (snap) => {
      if (snap.exists()) setReviewerOn(snap.data().enabled !== false);
      else setReviewerOn(true);
    }, () => setReviewerOn(true));
    return () => unsub();
  }, []);

  const toggleReviewer = async () => {
    setReviewerSaving(true);
    try {
      await setDoc(doc(db, 'app_settings', 'reviewer_login'), {
        enabled: !reviewerOn,
        updatedBy: adminName || 'admin',
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setToast(!reviewerOn ? '🟢 Reviewer login VISIBLE in app' : '🔴 Reviewer login HIDDEN from app');
    } catch (e) {
      setToast(`❌ Save failed — ${e instanceof Error ? e.message : e}`);
    } finally {
      setReviewerSaving(false);
    }
  };

  // Festival theme — live from Firestore app_settings/festival_theme.
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'app_settings', 'festival_theme'), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setFest((f) => ({
          ...f,
          isActive: d.isActive === true,
          festivalName: String(d.festivalName ?? f.festivalName),
          mediaType: d.mediaType === 'video' ? 'video' : 'lottie',
          lottieUrl: String(d.lottieUrl ?? f.lottieUrl),
          videoUrl: String(d.videoUrl ?? f.videoUrl ?? ''),
          greetingTitle: String(d.greetingTitle ?? f.greetingTitle),
          greetingSubtitle: String(d.greetingSubtitle ?? f.greetingSubtitle),
          gradientColors: Array.isArray(d.gradientColors) ? d.gradientColors.join(',') : String(d.gradientColors ?? f.gradientColors),
          showOneTimeBlast: d.showOneTimeBlast !== false,
        }));
      }
    }, () => {});
    return () => unsub();
  }, []);

  const saveFest = async (active?: boolean) => {
    setFestSaving(true);
    try {
      const colors = fest.gradientColors.split(',').map((c) => c.trim()).filter(Boolean);
      await setDoc(doc(db, 'app_settings', 'festival_theme'), {
        isActive: active !== undefined ? active : fest.isActive,
        festivalName: fest.festivalName.trim(),
        mediaType: fest.mediaType,
        lottieUrl: fest.lottieUrl.trim(),
        videoUrl: fest.videoUrl.trim(),
        greetingTitle: fest.greetingTitle.trim(),
        greetingSubtitle: fest.greetingSubtitle.trim(),
        gradientColors: colors,
        showOneTimeBlast: fest.showOneTimeBlast,
        updatedBy: adminName || 'admin',
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setToast(active === false ? '🎉 Festival banner OFF — app se hat gaya' : '🎉 Festival theme saved — app par LIVE ✅');
    } catch (e) {
      setToast(`❌ Save failed — ${e instanceof Error ? e.message : e}`);
    } finally {
      setFestSaving(false);
    }
  };

  // Fee controls — live from Firestore app_settings/fees, missing doc = defaults.
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'app_settings', 'fees'), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setFees({
          baseFee: String(d.baseFee ?? 12),
          perKm: String(d.perKm ?? 2),
          freeAbove: String(d.freeAbove ?? 249),
          platformFee: String(d.platformFee ?? 10),
          smallOrderFee: String(d.smallOrderFee ?? 20),
          smallOrderBelow: String(d.smallOrderBelow ?? 100),
          lunchSurge: String(d.lunchSurge ?? 5),
          dinnerSurge: String(d.dinnerSurge ?? 5),
          nightSurge: String(d.nightSurge ?? 5),
          // Distance-engine controls: the server reads these same keys, so a
          // change here takes effect on the next delivery quote with no deploy.
          maxDeliveryKm: String(d.maxDeliveryKm ?? 10),
          roadFactor: String(d.roadFactor ?? 1.35),
          hubLat: String(d.hubLat ?? DEFAULT_HUB.lat),
          hubLng: String(d.hubLng ?? DEFAULT_HUB.lng),
          requireLocationForPayment: d.requireLocationForPayment === true,
        });
      }
    }, () => {});
    return () => unsub();
  }, []);

  // Product badge settings — live from Firestore app_settings/badges.
  // A missing doc means the app falls back to its own default of 14 days.
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'app_settings', 'badges'), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setBadgeCfg({ newBadgeDays: String(d.newBadgeDays ?? 14) });
      }
    }, () => {});
    return () => unsub();
  }, []);

  // ── App Force-Update Controls (app_settings/version) ──
  const [versionCfg, setVersionCfg] = useState({
    customerMin: '1.0.0',
    customerUrl: 'https://files.catbox.moe/3r8irt.apk',
  });
  const [versionSaving, setVersionSaving] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'app_settings', 'version'), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setVersionCfg({
          customerMin: String(d.customerMin ?? '1.0.0'),
          customerUrl: String(d.customerUrl ?? 'https://files.catbox.moe/3r8irt.apk'),
        });
      }
    }, () => {});
    return () => unsub();
  }, []);

  const saveVersion = async (minVer?: string) => {
    setVersionSaving(true);
    try {
      const targetMin = minVer || versionCfg.customerMin;
      await setDoc(doc(db, 'app_settings', 'version'), {
        customerMin: targetMin,
        customerLatest: targetMin,
        customerUrl: versionCfg.customerUrl.trim(),
        updatedBy: adminName || 'admin',
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setToast(`📲 App Version updated: Min Version ${targetMin} saved!`);
    } catch (e) {
      setToast(`❌ Failed to save version: ${e instanceof Error ? e.message : e}`);
    } finally {
      setVersionSaving(false);
    }
  };

  const saveFees = async () => {
    setFeesSaving(true);
    try {
      const num = (v: string, fb: number) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : fb; };
      await setDoc(doc(db, 'app_settings', 'fees'), {
        baseFee: num(fees.baseFee, 12),
        perKm: num(fees.perKm, 2),
        freeAbove: num(fees.freeAbove, 249),
        platformFee: num(fees.platformFee, 10),
        smallOrderFee: num(fees.smallOrderFee, 20),
        smallOrderBelow: num(fees.smallOrderBelow, 100),
        lunchSurge: num(fees.lunchSurge, 5),
        dinnerSurge: num(fees.dinnerSurge, 5),
        nightSurge: num(fees.nightSurge, 5),
        maxDeliveryKm: num(fees.maxDeliveryKm, 10),
        roadFactor: num(fees.roadFactor, 1.35),
        hubLat: num(fees.hubLat, DEFAULT_HUB.lat),
        hubLng: num(fees.hubLng, DEFAULT_HUB.lng),
        requireLocationForPayment: fees.requireLocationForPayment === true,
        updatedBy: adminName || 'admin',
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setToast('💰 Fee settings saved — app + website update live ✅');
    } catch (e) {
      setToast(`❌ Save failed — ${e instanceof Error ? e.message : e}`);
    } finally {
      setFeesSaving(false);
    }
  };

  const saveBadges = async () => {
    setBadgeSaving(true);
    try {
      const raw = Number(badgeCfg.newBadgeDays);
      const days = Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 14;
      await setDoc(doc(db, 'app_settings', 'badges'), {
        newBadgeDays: days,
        updatedBy: adminName || 'admin',
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setToast('🏷️ Badge settings saved — the app picks them up live ✅');
    } catch (e) {
      setToast(`❌ Save failed — ${e instanceof Error ? e.message : e}`);
    } finally {
      setBadgeSaving(false);
    }
  };

  // Server kill-switch ka live status (Redis flag) — har 5 sec refresh.
  useEffect(() => {
    let alive = true;
    const fetchStatus = async () => {
      try {
        const r = await fetch(`${BACKEND_BASE}/api/maintenance/status`);
        const d = (await r.json().catch(() => null)) as { success?: boolean; enabled?: boolean; eta?: string } | null;
        if (alive && d?.success) setServerState({ enabled: d.enabled === true, eta: d.eta || '' });
      } catch { /* ignore — neeche error dikhega */ }
    };
    fetchStatus();
    const t = setInterval(fetchStatus, 5000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  // Ek button → dono kill-switch: Firestore (website) + Redis via backend (purane apps/API).
  const toggle = async () => {
    setSaving(true);
    setError('');
    try {
      await setDoc(doc(db, 'app_settings', 'maintenance'), {
        enabled: !enabled,
        eta,
        updatedBy: adminName || 'admin',
        updatedAt: serverTimestamp(),
      }, { merge: true });
      // Server-side kill-switch — purane installed apps ke liye.
      try {
        const idToken = await user?.getIdToken();
        if (!idToken) {
          setError('⚠️ Website flag save ho gaya, par server flag ke liye admin login chahiye — dobara login karo.');
        } else {
          const resp = await fetch(`${BACKEND_BASE}/api/admin/maintenance`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
            body: JSON.stringify({ enabled: !enabled, eta }),
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data.success) {
            setError(`⚠️ Website flag save ho gaya, par server flag fail: ${data.error || resp.status}`);
          } else {
            setServerState({ enabled: !enabled, eta });
          }
        }
      } catch (e) {
        setError(`⚠️ Website flag save ho gaya, par server tak nahi pahuncha: ${e instanceof Error ? e.message : e}`);
      }
      setToast(!enabled ? '🔴 Maintenance ON — website + apps + server band' : '🟢 Maintenance OFF — sab normal');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(`❌ Save failed: ${msg}`);
      setToast('❌ Save failed — neeche error dekho');
    } finally {
      setSaving(false);
    }
  };

  const saveEta = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'app_settings', 'maintenance'), {
        eta,
        updatedBy: adminName || 'admin',
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setToast('⏳ ETA update ho gaya');
    } catch {
      setToast('❌ Save failed — dobara try karo');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: '640px' }}>
      <div className="card" style={{ padding: '24px' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: '18px' }}>🛠️ Maintenance Mode</h2>
        <p style={{ margin: '0 0 20px', color: '#888', fontSize: '13px' }}>
          ON karne par foodmela.online par animated maintenance page dikhega. Admin panel khula rahega.
        </p>

        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px', borderRadius: '12px', marginBottom: '16px',
          background: enabled ? '#FEF2F2' : '#F0FDF4',
          border: `1px solid ${enabled ? '#FECACA' : '#BBF7D0'}`,
        }}>
          <div>
            <div style={{ fontWeight: 800, color: enabled ? '#DC2626' : '#16A34A' }}>
              {enabled ? '🔴 Maintenance ON hai' : '🟢 Site normal chal rahi hai'}
            </div>
            <div style={{ fontSize: '12px', color: '#888', marginTop: '4px' }}>
              {enabled ? 'Customers ko maintenance screen dikh raha hai' : 'Customers normal order kar sakte hain'}
            </div>
          </div>
          <button
            onClick={toggle}
            disabled={saving}
            className="btn"
            style={{
              background: enabled ? '#16A34A' : '#DC2626',
              color: '#fff', border: 'none', padding: '12px 20px',
              borderRadius: '10px', fontWeight: 800, cursor: 'pointer',
              opacity: saving ? 0.6 : 1,
            }}
          >
            {saving ? '...' : enabled ? 'OFF karo' : 'ON karo'}
          </button>
        </div>

        {error && (
          <div style={{ padding: '12px 16px', borderRadius: '10px', marginBottom: '16px', background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: '13px', fontWeight: 600 }}>
            {error}
          </div>
        )}

        {serverState && (
          <div style={{ padding: '12px 16px', borderRadius: '10px', marginBottom: '16px', background: serverState.enabled ? '#FEF2F2' : '#F0FDF4', border: `1px solid ${serverState.enabled ? '#FECACA' : '#BBF7D0'}`, fontSize: '13px', fontWeight: 700, color: serverState.enabled ? '#DC2626' : '#16A34A' }}>
            🖥️ Server kill-switch: {serverState.enabled ? `🔴 ON (ETA: ${serverState.eta})` : '🟢 OFF'} — purane apps {serverState.enabled ? 'band hain' : 'chal rahe hain'}
          </div>
        )}

        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px', borderRadius: '12px', marginBottom: '16px',
          background: reviewerOn ? '#FFF7ED' : '#F0FDF4',
          border: `1px solid ${reviewerOn ? '#FDBA74' : '#BBF7D0'}`,
        }}>
          <div>
            <div style={{ fontWeight: 800, color: reviewerOn ? '#EA580C' : '#16A34A' }}>
              {reviewerOn ? '🛡️ Reviewer Demo Login VISIBLE' : '🟢 Reviewer Login HIDDEN'}
            </div>
            <div style={{ fontSize: '12px', color: '#888', marginTop: '4px' }}>
              {reviewerOn ? 'App sign-in par "Google Reviewer Demo Login" card dikh raha hai' : 'Customers ko reviewer card nahi dikhega'}
            </div>
          </div>
          <button
            onClick={toggleReviewer}
            disabled={reviewerSaving}
            className="btn"
            style={{
              background: reviewerOn ? '#16A34A' : '#EA580C',
              color: '#fff', border: 'none', padding: '12px 20px',
              borderRadius: '10px', fontWeight: 800, cursor: 'pointer',
              opacity: reviewerSaving ? 0.6 : 1,
            }}
          >
            {reviewerSaving ? '...' : reviewerOn ? 'HIDE karo' : 'SHOW karo'}
          </button>
        </div>

      {/* ── 🎉 Festival Theme (Customer App home banner, no app update) ── */}
      <div className="card" style={{ padding: '24px', marginTop: '16px', border: '1px solid #E2E8F0', borderRadius: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <h2 style={{ margin: 0, fontSize: '18px' }}>🎉 Festival Theme</h2>
          <span style={{
            padding: '4px 10px', borderRadius: '20px', fontSize: '12px', fontWeight: 800,
            background: fest.isActive ? '#DCFCE7' : '#F1F5F9',
            color: fest.isActive ? '#16A34A' : '#64748B',
          }}>
            {fest.isActive ? `🟢 LIVE: ${fest.festivalName}` : '⚪ OFF'}
          </span>
        </div>
        <p style={{ margin: '0 0 16px', color: '#64748B', fontSize: '13px' }}>
          Save karte hi customer app ke home par animated banner + confetti blast — app update ki zarurat nahi.
        </p>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
          <label style={{ fontSize: '13px', fontWeight: 700, minWidth: '150px' }}>Festival name:</label>
          <input
            type="text"
            value={fest.festivalName}
            onChange={(e) => setFest({ ...fest, festivalName: e.target.value })}
            placeholder="Diwali"
            style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
          {(['lottie', 'video'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setFest({ ...fest, mediaType: m })}
              className="btn"
              style={{
                flex: 1, padding: '10px', borderRadius: '10px', fontWeight: 800, fontSize: '13px',
                cursor: 'pointer', border: 'none',
                background: fest.mediaType === m ? '#7C3AED' : '#F1F5F9',
                color: fest.mediaType === m ? '#fff' : '#64748B',
              }}
            >
              {m === 'lottie' ? '✨ Lottie animation' : '🎬 MP4 video'}
            </button>
          ))}
        </div>

        {fest.mediaType === 'lottie' ? (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
            <label style={{ fontSize: '13px', fontWeight: 700, minWidth: '150px' }}>Animation URL:</label>
            <input
              type="text"
              value={fest.lottieUrl}
              onChange={(e) => setFest({ ...fest, lottieUrl: e.target.value })}
              placeholder="https://...json (lottiefiles.com)"
              style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px' }}
            />
          </div>
        ) : (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="video/mp4,video/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadVideo(f);
                e.target.value = '';
              }}
            />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploadPct !== null}
              className="btn"
              style={{ width: '100%', padding: '14px', borderRadius: '10px', marginBottom: '12px', background: '#7C3AED', color: '#fff', border: 'none', fontWeight: 800, fontSize: '14px', cursor: 'pointer', opacity: uploadPct !== null ? 0.6 : 1 }}
            >
              {uploadPct !== null ? `⏳ Uploading... ${uploadPct}%` : '📤 Upload MP4 video (seedha phone par chalega)'}
            </button>
            {uploadPct !== null && (
              <div style={{ height: '8px', borderRadius: '4px', background: '#F1F5F9', marginBottom: '12px', overflow: 'hidden' }}>
                <div style={{ width: `${uploadPct}%`, height: '100%', background: '#7C3AED', transition: 'width 0.2s' }} />
              </div>
            )}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
              <label style={{ fontSize: '13px', fontWeight: 700, minWidth: '150px' }}>Video URL:</label>
              <input
                type="text"
                value={fest.videoUrl}
                onChange={(e) => setFest({ ...fest, videoUrl: e.target.value })}
                placeholder="Upload karo ya link paste karo"
                style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px' }}
              />
            </div>
            {fest.videoUrl && (
              <video src={fest.videoUrl} controls playsInline preload="metadata" style={{ width: '100%', borderRadius: '12px', marginBottom: '12px', maxHeight: '220px', background: '#000' }} />
            )}
          </>
        )}

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
          <label style={{ fontSize: '13px', fontWeight: 700, minWidth: '150px' }}>Greeting title:</label>
          <input
            type="text"
            value={fest.greetingTitle}
            onChange={(e) => setFest({ ...fest, greetingTitle: e.target.value })}
            placeholder="Shubh Deepawali ✨"
            style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
          <label style={{ fontSize: '13px', fontWeight: 700, minWidth: '150px' }}>Subtitle / offer:</label>
          <input
            type="text"
            value={fest.greetingSubtitle}
            onChange={(e) => setFest({ ...fest, greetingSubtitle: e.target.value })}
            placeholder="Festive sweets & flat 20% OFF"
            style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
          <label style={{ fontSize: '13px', fontWeight: 700, minWidth: '150px' }}>Gradient colors:</label>
          <input
            type="text"
            value={fest.gradientColors}
            onChange={(e) => setFest({ ...fest, gradientColors: e.target.value })}
            placeholder="#7B1E0E,#F21F3D,#FF7900"
            style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px' }}
          />
        </div>

        <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '16px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={fest.showOneTimeBlast}
            onChange={(e) => setFest({ ...fest, showOneTimeBlast: e.target.checked })}
            style={{ width: '18px', height: '18px' }}
          />
          🎊 App-open confetti blast (ek baar per festival)
        </label>

        {/* live gradient preview */}
        <div style={{
          height: '64px', borderRadius: '12px', marginBottom: '16px',
          background: `linear-gradient(135deg, ${(fest.gradientColors.split(',').map((c) => c.trim()).filter(Boolean).join(', ') || '#F21F3D,#FF7900')})`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontWeight: 800, fontSize: '15px',
          textShadow: '0 1px 4px rgba(0,0,0,0.4)',
        }}>
          {fest.greetingTitle || 'Banner preview'}
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={() => saveFest(true)}
            disabled={festSaving}
            className="btn"
            style={{ flex: 1, minWidth: '140px', padding: '12px', borderRadius: '10px', background: '#16A34A', color: '#fff', border: 'none', fontWeight: 800, cursor: 'pointer', opacity: festSaving ? 0.6 : 1 }}
          >
            {festSaving ? 'Saving...' : '🚀 Activate + Show in App'}
          </button>
          <button
            onClick={() => saveFest(false)}
            disabled={festSaving}
            className="btn"
            style={{ flex: 1, minWidth: '140px', padding: '12px', borderRadius: '10px', background: '#64748B', color: '#fff', border: 'none', fontWeight: 800, cursor: 'pointer', opacity: festSaving ? 0.6 : 1 }}
          >
            🔴 Turn Banner OFF
          </button>
        </div>

        <div style={{ marginTop: '12px', padding: '12px 14px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '12px', color: '#475569', lineHeight: 1.5 }}>
          💡 <strong>Animation URL kahan se?</strong> lottiefiles.com par festival search karo → animation kholo → JSON link copy karo → upar paste karo. Khali chhodo to gradient card dikhega.
        </div>
      </div>

      {/* ── 📲 App Force-Update Controls (Instant blocking screen on older apps) ── */}
      <div className="card" style={{ padding: '24px', marginTop: '16px', border: '1px solid #E2E8F0', borderRadius: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <h2 style={{ margin: 0, fontSize: '18px' }}>📲 Customer App Force-Update Control</h2>
          <span style={{
            padding: '4px 10px', borderRadius: '20px', fontSize: '12px', fontWeight: 800,
            background: versionCfg.customerMin >= '2.1.2' ? '#FEE2E2' : versionCfg.customerMin === '2.1.1' ? '#FEF3C7' : '#DCFCE7',
            color: versionCfg.customerMin >= '2.1.2' ? '#DC2626' : versionCfg.customerMin === '2.1.1' ? '#D97706' : '#16A34A',
          }}>
            Active Min: v{versionCfg.customerMin}
          </span>
        </div>
        <p style={{ margin: '0 0 16px', color: '#64748B', fontSize: '13px' }}>
          Realtime live sync: button click karte hi phone par turant blocking Update screen aa jayegi (app band karne ki bhi zarurat nahi).
        </p>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '13px', fontWeight: 700, minWidth: '180px' }}>Minimum Required Version:</label>
          <input
            type="text"
            value={versionCfg.customerMin}
            onChange={(e) => setVersionCfg({ ...versionCfg, customerMin: e.target.value })}
            placeholder="e.g. 2.1.1"
            style={{ width: '120px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontWeight: 700 }}
          />
          <button
            onClick={() => saveVersion()}
            disabled={versionSaving}
            className="btn"
            style={{ padding: '10px 18px', borderRadius: '10px', background: '#2563EB', color: '#fff', border: 'none', fontWeight: 800, cursor: 'pointer' }}
          >
            {versionSaving ? 'Saving...' : '💾 Save Custom Version'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '13px', fontWeight: 700, minWidth: '180px' }}>Update Download Link (APK):</label>
          <input
            type="text"
            value={versionCfg.customerUrl}
            onChange={(e) => setVersionCfg({ ...versionCfg, customerUrl: e.target.value })}
            placeholder="https://files.catbox.moe/..."
            style={{ flex: 1, minWidth: '220px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px' }}
          />
          <button
            onClick={() => saveVersion()}
            disabled={versionSaving}
            className="btn"
            style={{ padding: '10px 14px', borderRadius: '10px', background: '#475569', color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer' }}
          >
            Update URL
          </button>
        </div>

        <div style={{ display: 'flex', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
          <button
            onClick={() => saveVersion('3.0.0')}
            disabled={versionSaving}
            className="btn"
            style={{ padding: '10px 16px', borderRadius: '10px', background: '#DC2626', color: '#fff', border: 'none', fontWeight: 800, fontSize: '13px', cursor: 'pointer' }}
          >
            🚨 Test Force Update (Set v3.0.0 — Phone Par Check Karo)
          </button>
          <button
            onClick={() => saveVersion('2.1.1')}
            disabled={versionSaving}
            className="btn"
            style={{ padding: '10px 16px', borderRadius: '10px', background: '#EA580C', color: '#fff', border: 'none', fontWeight: 800, fontSize: '13px', cursor: 'pointer' }}
          >
            🔒 Block Purane Apps (&lt; v2.1.1)
          </button>
          <button
            onClick={() => saveVersion('1.0.0')}
            disabled={versionSaving}
            className="btn"
            style={{ padding: '10px 16px', borderRadius: '10px', background: '#16A34A', color: '#fff', border: 'none', fontWeight: 800, fontSize: '13px', cursor: 'pointer' }}
          >
            🟢 Normal / Allow All Apps (v1.0.0)
          </button>
        </div>

        <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '12px', color: '#475569', lineHeight: 1.5 }}>
          💡 <strong>Kaise test karein:</strong> Aapke phone me abhi v2.1.1 app installed hai. Jab aap <strong>"🚨 Test Force Update (Set v3.0.0)"</strong> dabayenge, aapke phone par turant live blocking update screen dikhegi. Test karne ke baad <strong>"🔒 Block Purane Apps (v2.1.1)"</strong> ya <strong>"🟢 Normal"</strong> daba dijiye.
        </div>
      </div>

      {/* ── 🏷️ Product Badge Controls (live on the customer app) ── */}
      <div className="card" style={{ padding: '24px', marginTop: '16px' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: '18px' }}>🏷️ Product Badge Controls</h2>
        <p style={{ margin: '0 0 20px', color: '#888', fontSize: '13px' }}>
          The 🆕 NEW badge appears on its own for this many days after an item is added. Set it to 0 to switch the
          automatic NEW badge off entirely — you can still tick NEW per product on the Products page. Which badges
          each product carries is set per item in Products → Edit → More Options.
        </p>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '16px' }}>
          <label style={{ fontSize: '13px', fontWeight: 700, flex: 1 }}>
            🆕 NEW badge duration{' '}
            <span style={{ color: '#999', fontWeight: 400 }}>(days after the item is added)</span>
          </label>
          <input
            type="number"
            min="0"
            value={badgeCfg.newBadgeDays}
            onChange={(e) => setBadgeCfg({ newBadgeDays: e.target.value })}
            style={{ width: '110px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #ddd' }}
          />
        </div>
        <button onClick={saveBadges} disabled={badgeSaving} className="btn" style={{ width: '100%', padding: '12px', borderRadius: '10px', cursor: 'pointer', background: '#16A34A', color: '#fff', border: 'none', fontWeight: 800, opacity: badgeSaving ? 0.6 : 1 }}>
          {badgeSaving ? 'Saving...' : '💾 Save Badge Settings'}
        </button>
      </div>

      {/* ── 💰 Delivery & Fee Controls (server-driven, live on app + website) ── */}
      <div className="card" style={{ padding: '24px', marginTop: '16px' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: '18px' }}>💰 Delivery & Fee Controls</h2>
        <p style={{ margin: '0 0 20px', color: '#888', fontSize: '13px' }}>
          Ye values app + website par LIVE lagti hain — save karte hi. UI same rahega, sirf numbers badlenge.
          {' '}Delivery charge ab server par banta hai (Google road distance × per-km), isliye app aur website
          dono par ek hi number lagega.
        </p>
        {[
          { k: 'baseFee', label: '🛵 Base delivery fee (₹)', hint: '0–3 km tak' },
          { k: 'perKm', label: '📏 Per-km charge (₹/km)', hint: 'har extra km par' },
          { k: 'freeAbove', label: '🎉 FREE delivery above (₹)', hint: 'is order value par delivery free (surge bhi free)' },
          { k: 'platformFee', label: '🏢 Platform fee (₹)', hint: 'har order par' },
          { k: 'smallOrderFee', label: '📦 Small-order fee (₹)', hint: 'chhote order par extra' },
          { k: 'smallOrderBelow', label: '📦 Small-order below (₹)', hint: 'is value se neeche small fee' },
          { k: 'lunchSurge', label: '🍱 Lunch surge (₹)', hint: '12–3:30 PM' },
          { k: 'dinnerSurge', label: '🌙 Dinner surge (₹)', hint: '7–10:30 PM' },
          { k: 'nightSurge', label: '🌌 Late-night surge (₹)', hint: '11 PM–4 AM' },
          { k: 'maxDeliveryKm', label: '📐 Maximum delivery distance (km)', hint: 'is se aage order accept nahi hoga — 0 = koi limit nahi' },
          { k: 'roadFactor', label: '🛣️ Road-distance factor', hint: 'jab Google reachable na ho: seedhi line × ye' },
          { k: 'hubLat', label: '📍 Kitchen latitude', hint: 'delivery distance isi point se naapi jaati hai' },
          { k: 'hubLng', label: '📍 Kitchen longitude', hint: 'delivery distance isi point se naapi jaati hai' },
        ].map((f) => (
          <div key={f.k} style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px' }}>
            <label style={{ fontSize: '13px', fontWeight: 700, flex: 1 }}>{f.label} <span style={{ color: '#999', fontWeight: 400 }}>({f.hint})</span></label>
            <input
              type="number" min="0"
              value={String((fees as unknown as Record<string, string>)[f.k] ?? '')}
              onChange={(e) => setFees({ ...fees, [f.k]: e.target.value })}
              style={{ width: '110px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #ddd' }}
            />
          </div>
        ))}
        <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', margin: '6px 0 16px', padding: '12px 14px', borderRadius: '10px', background: '#FFFBEB', border: '1px solid #FDE68A', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={fees.requireLocationForPayment}
            onChange={(e) => setFees({ ...fees, requireLocationForPayment: e.target.checked })}
            style={{ marginTop: '2px' }}
          />
          <span style={{ fontSize: '12px', color: '#78350F', lineHeight: 1.5 }}>
            <strong>🔒 Location ke bina payment block karo</strong><br />
            ON karne par jis customer ke paas delivery location nahi hai uska payment ruk jayega.
            Purane app versions (jo location bhejte hi nahi) ka checkout band ho jayega — isliye
            <strong> naya app update Play Store par live hone ke BAAD hi ON karein</strong>.
          </span>
        </label>
        <button onClick={saveFees} disabled={feesSaving} className="btn" style={{ width: '100%', padding: '12px', borderRadius: '10px', cursor: 'pointer', background: '#16A34A', color: '#fff', border: 'none', fontWeight: 800, opacity: feesSaving ? 0.6 : 1 }}>
          {feesSaving ? 'Saving...' : '💾 Save Fee Settings'}
        </button>
      </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <label style={{ fontSize: '13px', fontWeight: 700 }}>⏳ Expected time:</label>
          <input
            value={eta}
            onChange={(e) => setEta(e.target.value)}
            placeholder="30 min"
            style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid #ddd' }}
          />
          <button onClick={saveEta} disabled={saving} className="btn" style={{ padding: '10px 16px', borderRadius: '10px', cursor: 'pointer' }}>
            Save
          </button>
        </div>
      </div>
      {toast && <Toast message={toast} onClose={() => setToast('')} />}
    </div>
  );
}
