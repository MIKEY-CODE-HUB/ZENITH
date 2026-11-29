'use client';

import { useState, useRef, type FormEvent, type ChangeEvent } from 'react';
import { Camera, UserRound, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

async function preparePhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Choose a JPEG, PNG or WebP photo up to 5 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not prepare this photo.');
    const side = Math.min(image.width, image.height);
    context.fillStyle = '#e5dfd5';
    context.fillRect(0, 0, 256, 256);
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
    const photo = canvas.toDataURL('image/jpeg', 0.82);
    if (photo.length > 87_000) throw new Error('Choose a smaller or simpler photo.');
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ProfileEditor({ username: initialUsername, avatarUrl: initialAvatar, onSaved, onClose }: {
  username: string;
  avatarUrl?: string | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const { refreshUser } = useAuth();
  const [username, setUsername] = useState(initialUsername);
  const [avatar, setAvatar] = useState(initialAvatar ?? null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPreparing(true);
    setError('');
    try { setAvatar(await preparePhoto(file)); setPhotoChanged(true); }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not read your photo.'); }
    finally { setPreparing(false); event.target.value = ''; }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.updateProfile({ username, ...(photoChanged ? { avatarUrl: avatar } : {}) });
      await refreshUser();
      onSaved();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save your profile.');
    } finally { setSaving(false); }
  }

  return (
    <form onSubmit={save} aria-label="Edit profile" className="rounded-2xl border border-white/10 cozy-glass bg-[#151518] p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Edit profile</h2>
        <button type="button" disabled={saving} aria-label="Cancel profile editing" onClick={onClose} className="rounded-lg p-2 hover:bg-white/10 focus-visible:outline focus-visible:outline-2"><X size={18} /></button>
      </div>
      <fieldset disabled={saving || preparing} className="flex flex-wrap items-center gap-4 disabled:opacity-60">
        <legend className="sr-only">Profile photo</legend>
        <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-2xl bg-zinc-800">
          {avatar ? <img src={avatar} alt="Profile photo preview" className="h-full w-full object-cover" /> : <UserRound aria-hidden size={28} />}
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm hover:bg-white/10"><Camera size={16} aria-hidden />Choose photo</button>
            {avatar && <button type="button" className="text-sm underline" onClick={() => { setAvatar(null); setPhotoChanged(true); }}>Remove photo</button>}
          </div>
          <p id="photo-help" className="text-xs text-zinc-400">JPEG, PNG or WebP · Up to 5 MB · Cropped to a square</p>
          <input ref={fileInput} aria-label="Choose profile photo" aria-describedby="photo-help" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={event => void choosePhoto(event)} />
        </div>
      </fieldset>
      <div className="max-w-md space-y-2">
        <label htmlFor="profile-username" className="block text-sm font-medium">Username</label>
        <input id="profile-username" autoFocus autoComplete="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" value={username} disabled={saving}
          onChange={event => setUsername(event.target.value)} aria-describedby="username-help"
          className="w-full rounded-lg border border-white/20 bg-black/20 px-3 py-2.5 text-sm focus:border-emerald-300 focus:outline-none" />
        <p id="username-help" className="text-xs text-zinc-400">3–24 letters, numbers or underscores. Used for password login.</p>
      </div>
      {preparing && <p role="status" className="text-sm">Preparing your photo…</p>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      <div className="flex gap-3">
        <button disabled={saving || preparing} className="rounded-lg bg-emerald-200 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50">{saving ? 'Saving…' : 'Save profile'}</button>
        <button disabled={saving} type="button" onClick={onClose} className="rounded-lg px-4 py-2.5 text-sm hover:bg-white/5">Cancel</button>
      </div>
    </form>
  );
}
