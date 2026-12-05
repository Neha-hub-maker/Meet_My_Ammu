import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LUNCH_WINDOWS } from './trialLunchMenu';

export type ProfileKind = 'cook' | 'office';
export const PROFILE_PATHS = { cook: '/cook/profile', office: '/office/profile' };
export const PROFILE_TABLES = { cook: 'cook_profiles', office: 'office_profiles' } as const;
export const MAX_PROFILE_COUNT = 2_147_483_647;

export interface ProfileField {
  name: string;
  label: string;
  type?: 'email' | 'tel' | 'number' | 'textarea';
  required?: boolean;
  maxLength?: number;
  min?: number;
}

export const PROFILE_FIELDS: Record<ProfileKind, ProfileField[]> = {
  cook: [
    { name: 'display_name', label: 'Display name', required: true, maxLength: 100 },
    { name: 'contact_phone', label: 'Contact phone', type: 'tel', required: true, maxLength: 32 },
    { name: 'service_area', label: 'Service area', required: true, maxLength: 120 },
    { name: 'whatsapp_number', label: 'WhatsApp number', type: 'tel', maxLength: 32 },
    { name: 'dishes', label: 'Dishes you can prepare', type: 'textarea', maxLength: 500 },
    ...['1200', '1230', '1300'].map((clock, index): ProfileField => ({
      name: `portions_${clock}`, label: `Portions for ${LUNCH_WINDOWS[index]} (Dhaka)`, type: 'number', min: 0,
    })),
  ],
  office: [
    { name: 'organization_name', label: 'Organization name', required: true, maxLength: 120 },
    { name: 'contact_name', label: 'Contact name', required: true, maxLength: 100 },
    { name: 'work_email', label: 'Work email', type: 'email', required: true, maxLength: 254 },
    { name: 'service_area', label: 'Service area', required: true, maxLength: 120 },
    { name: 'contact_phone', label: 'Contact phone', type: 'tel', maxLength: 32 },
    { name: 'usual_headcount', label: 'Usual lunch headcount', type: 'number', min: 1 },
    { name: 'delivery_notes', label: 'General delivery notes', type: 'textarea', maxLength: 500 },
  ],
};

export type ProfileRow = Record<string, string | number | null> & { user_id: string };
type ProfileTable = { Row: ProfileRow; Insert: ProfileRow; Update: Partial<ProfileRow>; Relationships: [] };
type ProfileDatabase = {
  public: {
    Tables: Record<(typeof PROFILE_TABLES)[ProfileKind], ProfileTable>;
    Views: Record<never, never>;
    Functions: Record<never, never>;
  };
};

let client: SupabaseClient<ProfileDatabase> | null | undefined;

export function profileClient() {
  if (client !== undefined) return client;
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  try {
    client = url && key ? createClient<ProfileDatabase>(url, key, { auth: { flowType: 'pkce' } }) : null;
  } catch {
    client = null;
  }
  return client;
}

export function validateProfileField(field: ProfileField, value: string) {
  if (!value) return field.required ? `${field.label} is required.` : undefined;
  if (field.maxLength && value.length > field.maxLength) return `Use at most ${field.maxLength} characters.`;
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address.';
  if (field.type === 'tel' && (!/^[+0-9 ().-]{7,32}$/.test(value) || value.replace(/\D/g, '').length < 7)) {
    return 'Enter a phone number with at least 7 digits.';
  }
  if (field.type === 'number' && (!/^\d+$/.test(value) || Number(value) < (field.min ?? 0) || Number(value) > MAX_PROFILE_COUNT)) {
    return `Enter a whole number from ${field.min ?? 0} to ${MAX_PROFILE_COUNT.toLocaleString('en')}.`;
  }
}
