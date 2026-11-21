export type Gender = 'male' | 'female' | 'other';

export interface Profile {
  id: number;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  role: 'admin' | 'staff' | 'customer';
  created_at: string;
  date_of_birth: string | null;
  gender: Gender | null;
  address: string | null;
  ward: string | null;
  district: string | null;
  city: string | null;
  total_orders: number;
  total_spent: number;
}

export interface UpdateProfilePayload {
  full_name?: string;
  phone?: string;
  date_of_birth?: string | null;
  gender?: Gender | null;
  address?: string;
  ward?: string;
  district?: string;
  city?: string;
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}
