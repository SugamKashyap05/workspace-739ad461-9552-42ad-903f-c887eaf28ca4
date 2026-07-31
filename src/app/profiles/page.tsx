'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { Save, User, ArrowLeft } from 'lucide-react';

const AVATAR_EMOJIS = ['😀', '😎', '🚀', '🎬', '📺', '🎮', '🎵', '🌟', '🔥', '⭐'];

export default function ProfilesPage() {
  const [profileName, setProfileName] = useState('');
  const [profileAvatar, setProfileAvatar] = useState('');
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchProfile();
  }, []);

  async function fetchProfile() {
    try {
      const res = await fetch('/api/profiles');
      if (!res.ok) throw new Error('Failed to fetch profile');
      const data = await res.json();
      setProfileName(data.profileName ?? '');
      setProfileAvatar(data.profileAvatar ?? '');
      setUserName(data.name ?? '');
      setUserEmail(data.email ?? '');
    } catch (error) {
      console.error('Error fetching profile:', error);
      toast.error('Failed to load profile data');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);

    try {
      const res = await fetch('/api/profiles', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileName: profileName || null,
          profileAvatar: profileAvatar || null,
        }),
      });

      if (!res.ok) throw new Error('Failed to update profile');

      toast.success('Profile updated successfully');
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <p className="text-center text-muted-foreground">Loading profile...</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="mb-6">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/" className="flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Profile Settings
          </CardTitle>
          <CardDescription>
            Customize how your profile appears across the platform.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Display Name */}
            <div className="space-y-2">
              <Label htmlFor="profileName">Profile Display Name</Label>
              <Input
                id="profileName"
                type="text"
                placeholder="Enter a display name..."
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                maxLength={50}
              />
              <p className="text-xs text-muted-foreground">
                This name is shown in the header and is used for personalization. Leave blank to use your account name.
              </p>
            </div>

            {/* Avatar Emoji */}
            <div className="space-y-2">
              <Label>Profile Avatar</Label>
              <div className="flex flex-wrap gap-3 mt-2">
                {AVATAR_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setProfileAvatar(emoji)}
                    className={`text-3xl p-2 rounded-lg border-2 transition-colors ${
                      profileAvatar === emoji
                        ? 'border-primary bg-primary/10 scale-110'
                        : 'border-transparent hover:bg-accent'
                    }`}
                    aria-label={`Select avatar ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              {profileAvatar && (
                <p className="text-xs text-muted-foreground">Selected: {profileAvatar}</p>
              )}
            </div>

            {/* Account Info */}
            <div className="space-y-1 pt-2 border-t">
              <p className="text-sm font-medium">Account Info</p>
              <p className="text-sm text-muted-foreground">Name: {userName || 'Not set'}</p>
              <p className="text-sm text-muted-foreground">Email: {userEmail || 'Not set'}</p>
            </div>

            {/* Submit */}
            <div className="flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => { setProfileName(''); setProfileAvatar(''); }}>
                Reset
              </Button>
              <Button type="submit" disabled={saving} className="flex items-center gap-2">
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Profile'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}