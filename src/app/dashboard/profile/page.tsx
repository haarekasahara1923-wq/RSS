'use client'
import { useAuth } from '@/contexts/AuthContext'
import { useState, useEffect } from 'react'

/**
 * Resize & compress an uploaded logo image so it stays fast, crisp,
 * and well within API payload & localStorage limits (~20-80 KB).
 */
function compressLogoImage(file: File, maxSize = 360): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error('Failed to read image file'))
        reader.onload = (ev) => {
            const dataUrl = ev.target?.result as string
            const img = new Image()
            img.onerror = () => reject(new Error('Invalid image file'))
            img.onload = () => {
                let { width, height } = img
                if (width > maxSize || height > maxSize) {
                    if (width >= height) {
                        height = Math.round((height * maxSize) / width)
                        width = maxSize
                    } else {
                        width = Math.round((width * maxSize) / height)
                        height = maxSize
                    }
                }
                const canvas = document.createElement('canvas')
                canvas.width = width
                canvas.height = height
                const ctx = canvas.getContext('2d')
                if (!ctx) {
                    resolve(dataUrl)
                    return
                }
                ctx.drawImage(img, 0, 0, width, height)
                // Try PNG first to preserve transparent backgrounds; if still > 180KB, fall back to WebP/JPEG
                let out = canvas.toDataURL('image/png')
                if (out.length > 240_000) {
                    out = canvas.toDataURL('image/webp', 0.85)
                }
                if (out.length > 240_000) {
                    out = canvas.toDataURL('image/jpeg', 0.82)
                }
                resolve(out)
            }
            img.src = dataUrl
        }
        reader.readAsDataURL(file)
    })
}

export default function ProfilePage() {
    const { tenant, user, token } = useAuth()
    const [form, setForm] = useState({
        name: tenant?.name || '',
        phone: tenant?.phone || '',
        email: tenant?.email || '',
        address: tenant?.address || '',
        themeColor: tenant?.themeColor || '#6366f1',
        logo: tenant?.logo || '',
        registrationCode: tenant?.registrationCode || '',
        diseCode: tenant?.diseCode || ''
    })
    const [saved, setSaved] = useState(false)
    const [errorMsg, setErrorMsg] = useState('')
    const [loading, setLoading] = useState(false)
    const [processingLogo, setProcessingLogo] = useState(false)

    // Sync form from tenant context & fetch latest tenant profile from DB
    useEffect(() => {
        if (tenant) {
            setForm(prev => ({
                ...prev,
                name: tenant.name || prev.name,
                phone: tenant.phone || '',
                email: tenant.email || '',
                address: tenant.address || '',
                themeColor: tenant.themeColor || '#6366f1',
                logo: tenant.logo || prev.logo,
                registrationCode: tenant.registrationCode || '',
                diseCode: tenant.diseCode || '',
            }))
        }
    }, [tenant?.id])

    useEffect(() => {
        const authToken = token || localStorage.getItem('scalevo_token') || localStorage.getItem('udba_token')
        if (!authToken) return
        fetch('/api/dashboard/profile', {
            headers: { Authorization: `Bearer ${authToken}` }
        })
            .then(r => r.json())
            .then(d => {
                if (d.success && d.tenant) {
                    const t = d.tenant
                    setForm({
                        name: t.name || '',
                        phone: t.phone || '',
                        email: t.email || '',
                        address: t.address || '',
                        themeColor: t.themeColor || '#6366f1',
                        logo: t.logo || '',
                        registrationCode: t.registrationCode || '',
                        diseCode: t.diseCode || '',
                    })
                    localStorage.setItem('scalevo_tenant', JSON.stringify(t))
                    if (localStorage.getItem('udba_tenant')) {
                        localStorage.setItem('udba_tenant', JSON.stringify(t))
                    }
                }
            })
            .catch(() => {})
    }, [token])

    const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        setErrorMsg('')
        setProcessingLogo(true)
        try {
            const compressed = await compressLogoImage(file, 360)
            setForm(prev => ({ ...prev, logo: compressed }))
        } catch (err: any) {
            setErrorMsg(err?.message || 'Failed to process logo image')
        }
        setProcessingLogo(false)
    }

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault()
        setErrorMsg('')
        setSaved(false)
        setLoading(true)
        try {
            const authToken = token || localStorage.getItem('scalevo_token') || localStorage.getItem('udba_token')
            const res = await fetch('/api/dashboard/profile', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                body: JSON.stringify(form)
            })
            let data: any = {}
            try {
                data = await res.json()
            } catch {
                throw new Error(res.status === 413 ? 'Logo image is too large. Please choose a smaller image.' : `Server error (${res.status})`)
            }
            if (res.ok && data.success) {
                localStorage.setItem('scalevo_tenant', JSON.stringify(data.tenant))
                if (localStorage.getItem('udba_tenant')) {
                    localStorage.setItem('udba_tenant', JSON.stringify(data.tenant))
                }
                setSaved(true)
                setTimeout(() => {
                    window.location.reload()
                }, 600)
            } else {
                setErrorMsg(data.error || `Failed to save profile (${res.status})`)
            }
        } catch (error: any) {
            console.error('Failed to update profile', error)
            setErrorMsg(error?.message || 'Network error while saving profile')
        }
        setLoading(false)
    }

    return (
        <div>
            <div className="page-header">
                <div>
                    <h1 className="page-title">🏢 School Profile</h1>
                    <p className="page-subtitle">Manage your institute details and branding</p>
                </div>
            </div>

            {saved && <div className="toast toast-success" style={{ position: 'relative', marginBottom: '16px', maxWidth: '100%' }}>✓ Profile &amp; Logo updated successfully!</div>}
            {errorMsg && <div className="toast toast-error" style={{ position: 'relative', marginBottom: '16px', maxWidth: '100%', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#f87171', padding: '12px 16px', borderRadius: '10px', fontWeight: '600' }}>⚠️ {errorMsg}</div>}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <div>
                    <div className="card" style={{ marginBottom: '20px' }}>
                        <h3 style={{ fontWeight: '700', marginBottom: '20px', fontSize: '16px', color: 'var(--primary-light)' }}>🏫 Institute Details</h3>
                        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '8px' }}>
                                <div style={{ width: '80px', height: '80px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', border: '1px dashed rgba(255,255,255,0.2)' }}>
                                    {form.logo ? <img src={form.logo} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : 'No Logo'}
                                </div>
                                <div>
                                    <label className="label">School Logo {processingLogo ? '(Optimizing...)' : ''}</label>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                        <input type="file" accept="image/*" onChange={handleLogoChange} style={{ fontSize: '12px', color: 'rgba(255,255,255,0.7)' }} />
                                        {form.logo && (
                                            <button
                                                type="button"
                                                onClick={() => setForm(prev => ({ ...prev, logo: '' }))}
                                                style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                                            >
                                                Remove Logo
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div>
                                <label className="label">School Name</label>
                                <input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                                <div>
                                    <label className="label">School / Registration Code</label>
                                    <input className="input" value={form.registrationCode} onChange={e => setForm({ ...form, registrationCode: e.target.value })} placeholder="e.g. SCL-1234" />
                                </div>
                                <div>
                                    <label className="label">DISE Code</label>
                                    <input className="input" value={form.diseCode} onChange={e => setForm({ ...form, diseCode: e.target.value })} placeholder="e.g. 0912..." />
                                </div>
                            </div>
                            <div>
                                <label className="label">Phone Number</label>
                                <input className="input" type="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                            </div>
                            <div>
                                <label className="label">Email</label>
                                <input className="input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
                            </div>
                            <div>
                                <label className="label">Address</label>
                                <textarea className="input" rows={3} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} style={{ resize: 'none' }} />
                            </div>
                            <div>
                                <label className="label">Brand Color</label>
                                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                                    <input type="color" value={form.themeColor} onChange={e => setForm({ ...form, themeColor: e.target.value })} style={{ width: '48px', height: '40px', border: 'none', borderRadius: '8px', cursor: 'pointer', background: 'none', padding: '2px' }} />
                                    <input className="input" style={{ flex: 1 }} value={form.themeColor} onChange={e => setForm({ ...form, themeColor: e.target.value })} />
                                </div>
                            </div>
                            <button type="submit" className="btn btn-primary" disabled={loading}>
                                {loading ? 'Saving...' : '💾 Save Changes'}
                            </button>
                        </form>
                    </div>
                </div>

                <div>
                    {/* Preview Card */}
                    <div className="card" style={{ marginBottom: '20px', background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(236,72,153,0.05))' }}>
                        <h3 style={{ fontWeight: '700', marginBottom: '16px', fontSize: '15px' }}>👁️ Preview</h3>
                        <div style={{ padding: '20px', background: 'var(--surface)', borderRadius: '12px', border: `2px solid ${form.themeColor}40` }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                                <div style={{ width: '48px', height: '48px', background: form.logo ? 'transparent' : `linear-gradient(135deg, ${form.themeColor}, ${form.themeColor}88)`, borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', overflow: 'hidden' }}>
                                    {form.logo ? <img src={form.logo} alt="School Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : '🎓'}
                                </div>
                                <div>
                                    <div style={{ fontWeight: '800', fontSize: '16px', color: 'white' }}>{form.name || 'Your School Name'}</div>
                                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{form.phone}</div>
                                </div>
                            </div>
                            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>{form.address || 'Your institute address...'}</div>
                        </div>
                    </div>

                    {/* Admin Info */}
                    <div className="card">
                        <h3 style={{ fontWeight: '700', marginBottom: '16px', fontSize: '15px' }}>👤 Admin Account</h3>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px' }}>
                            <div className="avatar" style={{ width: '56px', height: '56px', fontSize: '24px' }}>{user?.name?.charAt(0) || 'A'}</div>
                            <div>
                                <div style={{ fontWeight: '700', fontSize: '16px' }}>{user?.name}</div>
                                <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>{user?.email}</div>
                                <span style={{ padding: '3px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: '700', background: 'rgba(99,102,241,0.15)', color: 'var(--primary-light)', marginTop: '4px', display: 'inline-block' }}>{user?.role?.replace('_', ' ')}</span>
                            </div>
                        </div>

                        {/* Quick Info */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {[
                                { label: 'Tenant ID', value: user?.tenantId?.slice(0, 12) + '...' || '' },
                                { label: 'Internal School ID', value: tenant?.schoolCode || 'N/A' },
                                { label: 'Platform', value: 'RSS ERP v2.0' },
                                { label: 'Region', value: 'India (Asia-South)' },
                            ].map(i => (
                                <div key={i.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--surface-2)', borderRadius: '8px' }}>
                                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{i.label}</span>
                                    <span style={{ fontSize: '12px', fontWeight: '600', fontFamily: 'monospace' }}>{i.value}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
